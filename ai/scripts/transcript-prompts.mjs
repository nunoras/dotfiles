#!/usr/bin/env node
import { createReadStream, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const TOOLS = ["claude", "codex", "pi", "grok"];
const MIN_PROMPT_LENGTH = 12;
const MAX_PROMPT_LENGTH = 2500;
const DEDUPE_KEY_LENGTH = 400;
const NOISE_PREFIXES = [
  "<",
  "Caveat:",
  "[Request interrupted",
  "Base directory for this skill",
  "This session is being continued",
  "Reply with the single word",
];
const SYSTEM_REMINDER = /<system-reminder>[\s\S]*?<\/system-reminder>/g;
const CWD_FIELD = /"cwd":"((?:[^"\\]|\\.)*)"/;

export function defaultSources(home) {
  return [
    { tool: "claude", root: join(home, ".claude", "projects") },
    { tool: "claude", root: join(home, ".claude-cliproxy", "projects") },
    { tool: "codex", root: join(home, ".codex-cliproxy", "sessions") },
    { tool: "codex", root: join(home, ".codex", "sessions") },
    { tool: "pi", root: join(home, ".pi", "agent", "sessions") },
    { tool: "grok", root: join(home, ".grok", "sessions") },
  ];
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((part) => part && (part.type === "text" || part.type === "input_text"))
    .map((part) => part.text)
    .join("\n");
}

export function userPrompt(entry, tool) {
  if (tool === "claude") {
    if (entry.type !== "user" || entry.isSidechain || entry.isMeta || entry.isCompactSummary) return null;
    return { text: textOf(entry.message?.content), ts: entry.timestamp, cwd: entry.cwd };
  }
  if (tool === "codex") {
    const payload = entry.payload;
    if (entry.type !== "response_item" || payload?.type !== "message" || payload.role !== "user") return null;
    return { text: textOf(payload.content), ts: entry.timestamp };
  }
  if (tool === "pi") {
    if (entry.type !== "message" || entry.message?.role !== "user") return null;
    return { text: textOf(entry.message.content), ts: entry.timestamp };
  }
  if (tool === "grok") {
    if (entry.type !== "user") return null;
    return { text: textOf(entry.content), ts: entry.ts || entry.timestamp };
  }
  return null;
}

export function cleanPrompt(text) {
  const cleaned = text.replace(SYSTEM_REMINDER, "").trim();
  if (cleaned.length < MIN_PROMPT_LENGTH) return null;
  if (NOISE_PREFIXES.some((prefix) => cleaned.startsWith(prefix))) return null;
  return cleaned;
}

export async function* promptsFromLines(lines, tool) {
  let cwd;
  for await (const line of lines) {
    if (!cwd) {
      const match = line.match(CWD_FIELD);
      if (match) cwd = JSON.parse(`"${match[1]}"`);
    }
    if (!line.includes('"user"')) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const prompt = userPrompt(entry, tool);
    if (!prompt) continue;
    const text = cleanPrompt(prompt.text);
    if (text) yield { text, ts: String(prompt.ts ?? "").slice(0, 10), cwd: prompt.cwd || cwd };
  }
}

function lastPathSegment(path) {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

function projectFrom(file, root, cwd) {
  if (cwd) return lastPathSegment(cwd);
  const firstDir = relative(root, file).split(sep)[0];
  return decodeURIComponent(firstDir).split(/[\\/-]/).filter(Boolean).pop() || firstDir;
}

function* transcriptFiles(dir) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "subagents") yield* transcriptFiles(path);
    } else if (entry.name.endsWith(".jsonl")) yield path;
  }
}

function readsFile(tool, file) {
  return tool !== "grok" || file.endsWith("chat_history.jsonl");
}

function truncate(text) {
  if (text.length <= MAX_PROMPT_LENGTH) return text;
  return `${text.slice(0, MAX_PROMPT_LENGTH)} …[truncated ${text.length} chars]`;
}

export async function collectPrompts(sources) {
  const seen = new Set();
  const rows = [];
  const stats = {};
  for (const { tool, root } of sources) {
    for (const file of transcriptFiles(root)) {
      if (!readsFile(tool, file)) continue;
      const lines = createInterface({ input: createReadStream(file), crlfDelay: Infinity });
      for await (const prompt of promptsFromLines(lines, tool)) {
        const key = prompt.text.slice(0, DEDUPE_KEY_LENGTH);
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({ ts: prompt.ts, tool, project: projectFrom(file, root, prompt.cwd), text: truncate(prompt.text) });
        stats[tool] = (stats[tool] ?? 0) + 1;
      }
    }
  }
  rows.sort((a, b) => a.ts.localeCompare(b.ts));
  return { rows, stats };
}

function countBy(rows, keyOf) {
  const counts = {};
  for (const row of rows) counts[keyOf(row)] = (counts[keyOf(row)] ?? 0) + 1;
  return counts;
}

const monthOf = (row) => row.ts.slice(0, 7) || "unknown";

export function writeReport(outDir, { rows, stats }) {
  mkdirSync(outDir, { recursive: true });
  const byMonth = Object.groupBy(rows, monthOf);
  for (const [month, monthRows] of Object.entries(byMonth)) {
    const body = monthRows.map((row) => `### ${row.ts} · ${row.tool} · ${row.project}\n${row.text}\n`).join("\n");
    writeFileSync(join(outDir, `${month}.md`), body);
  }
  const index = {
    stats,
    months: countBy(rows, monthOf),
    projects: Object.entries(countBy(rows, (row) => row.project)).sort((a, b) => b[1] - a[1]),
  };
  writeFileSync(join(outDir, "index.json"), JSON.stringify(index, null, 1));
}

function parseSource(value) {
  const at = value.indexOf("=");
  const tool = value.slice(0, at);
  if (at < 1 || !TOOLS.includes(tool)) throw new Error(`--root takes <${TOOLS.join("|")}>=<dir>, got ${value}`);
  return { tool, root: value.slice(at + 1) };
}

const USAGE = `usage: transcript-prompts.mjs [--out <dir>] [--home <dir>] [--root <tool>=<dir> ...]

Collects the prompts you typed into Claude Code, Codex, pi and Grok transcripts.
Writes one Markdown file per month and an index.json to --out.

  --out   output dir (default: <home>/transcript-prompts)
  --home  home dir for the default roots (default: your home dir)
  --root  a transcript root, repeatable, replaces the default roots
          tools: ${TOOLS.join(", ")}`;

async function main() {
  const { values } = parseArgs({
    options: {
      out: { type: "string" },
      home: { type: "string", default: homedir() },
      root: { type: "string", multiple: true },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return;
  }
  const sources = values.root ? values.root.map(parseSource) : defaultSources(values.home);
  const outDir = values.out ?? join(values.home, "transcript-prompts");
  const report = await collectPrompts(sources);
  writeReport(outDir, report);
  console.log(JSON.stringify({ out: outDir, prompts: report.stats }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((error) => {
    console.error(`transcript-prompts: ${error.message}`);
    process.exit(1);
  });
}
