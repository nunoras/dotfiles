import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./transcript-prompts.mjs", import.meta.url));
const jsonl = (...entries) => entries.map((entry) => JSON.stringify(entry)).join("\n");

function fakeHome(t, files) {
  const home = mkdtempSync(join(tmpdir(), "transcript-prompts-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(home, path)), { recursive: true });
    writeFileSync(join(home, path), body);
  }
  return home;
}

function run(home, ...args) {
  const out = join(home, "report");
  const result = spawnSync("node", [script, "--home", home, "--out", out, ...args], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const read = (name) => readFileSync(join(out, name), "utf8");
  return { files: readdirSync(out).sort(), read, index: JSON.parse(read("index.json")) };
}

const claudeSession = jsonl(
  { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-02T10:00:00Z", message: { role: "user", content: "Add a retry to the upload step" } },
  { type: "assistant", cwd: "/home/me/shop", message: { role: "assistant", content: [{ type: "text", text: "Done, the user asked for it" }] } },
  { type: "user", isMeta: true, timestamp: "2026-11-02T10:01:00Z", message: { role: "user", content: "Meta prompt that is not typed" } },
  { type: "user", isSidechain: true, timestamp: "2026-11-02T10:02:00Z", message: { role: "user", content: "Subagent prompt is not typed" } },
  { type: "user", timestamp: "2026-11-02T10:03:00Z", message: { role: "user", content: [{ type: "tool_result", content: "tool output text here" }] } },
);

const codexSession = jsonl(
  { timestamp: "2026-11-03T09:00:00Z", type: "session_meta", payload: { id: "s1", cwd: "C:\\Users\\me\\GitHub\\api" } },
  { timestamp: "2026-11-03T09:00:01Z", type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "<environment_context>cwd</environment_context>" }] } },
  { timestamp: "2026-11-03T09:00:02Z", type: "response_item", payload: { type: "message", role: "user", content: [{ type: "input_text", text: "Explain the rate limiter please" }] } },
  { timestamp: "2026-11-03T09:00:03Z", type: "response_item", payload: { type: "message", role: "assistant", content: [{ type: "output_text", text: "It is a token bucket for the user" }] } },
);

const piSession = jsonl(
  { type: "session", id: "p1", cwd: "/home/me/notes", timestamp: "2026-12-01T08:00:00Z" },
  { type: "message", timestamp: "2026-12-01T08:00:01Z", message: { role: "user", content: [{ type: "text", text: "Summarise yesterday's notes <system-reminder>hidden</system-reminder>" }] } },
);

const grokHistory = jsonl(
  { type: "user", ts: "2026-12-05T12:00:00Z", content: "Draft a changelog for the release" },
);

test("collects typed prompts from all four transcript formats into monthly files", (t) => {
  const home = fakeHome(t, {
    ".claude/projects/-home-me-shop/a.jsonl": claudeSession,
    ".codex/sessions/2026/11/03/rollout.jsonl": codexSession,
    ".pi/agent/sessions/notes/p1.jsonl": piSession,
    ".grok/sessions/g1/chat_history.jsonl": grokHistory,
  });
  const { files, read, index } = run(home);

  assert.deepEqual(files, ["2026-11.md", "2026-12.md", "index.json"]);
  assert.equal(
    read("2026-11.md"),
    "### 2026-11-02 · claude · shop\nAdd a retry to the upload step\n\n### 2026-11-03 · codex · api\nExplain the rate limiter please\n",
  );
  assert.equal(
    read("2026-12.md"),
    "### 2026-12-01 · pi · notes\nSummarise yesterday's notes\n\n### 2026-12-05 · grok · g1\nDraft a changelog for the release\n",
  );
  assert.deepEqual(index.stats, { claude: 1, codex: 1, pi: 1, grok: 1 });
  assert.deepEqual(index.months, { "2026-11": 2, "2026-12": 2 });
});

test("drops noise, duplicates, subagent transcripts and non-history grok files", (t) => {
  const home = fakeHome(t, {
    ".claude/projects/-home-me-shop/a.jsonl": jsonl(
      { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-02T10:00:00Z", message: { content: "Caveat: the messages below were generated" } },
      { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-02T10:00:00Z", message: { content: "[Request interrupted by user]" } },
      { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-02T10:00:00Z", message: { content: "too short" } },
      { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-02T10:00:00Z", message: { content: "Ship the pricing page today" } },
    ),
    ".claude/projects/-home-me-shop/b.jsonl": jsonl(
      { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-04T10:00:00Z", message: { content: "Ship the pricing page today" } },
    ),
    ".claude/projects/-home-me-shop/a/subagents/agent.jsonl": jsonl(
      { type: "user", cwd: "/home/me/shop", timestamp: "2026-11-02T10:00:00Z", message: { content: "Prompt written by a parent agent" } },
    ),
    ".grok/sessions/g1/events.jsonl": jsonl({ type: "user", ts: "2026-11-05T00:00:00Z", content: "Event that is not a typed prompt" }),
  });
  const { read, index } = run(home);

  assert.equal(read("2026-11.md"), "### 2026-11-02 · claude · shop\nShip the pricing page today\n");
  assert.deepEqual(index.stats, { claude: 1 });
});

test("truncates long prompts and reads only the roots given with --root", (t) => {
  const long = `Plan ${"x".repeat(3000)}`;
  const home = fakeHome(t, {
    "custom/pi/s.jsonl": jsonl({ type: "message", timestamp: "2026-10-01T00:00:00Z", message: { role: "user", content: long } }),
    ".claude/projects/-home-me-shop/a.jsonl": claudeSession,
  });
  const { files, read, index } = run(home, "--root", `pi=${join(home, "custom", "pi")}`);

  assert.deepEqual(files, ["2026-10.md", "index.json"]);
  assert.match(read("2026-10.md"), new RegExp(`^### 2026-10-01 · pi · s\\.jsonl\\nPlan x{2495} …\\[truncated ${long.length} chars\\]\\n$`));
  assert.deepEqual(index.projects, [["s.jsonl", 1]]);
});

test("rejects a --root with an unknown tool", (t) => {
  const home = fakeHome(t, {});
  const result = spawnSync("node", [script, "--home", home, "--root", "cursor=/tmp"], { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--root takes <claude\|codex\|pi\|grok>=<dir>/);
});
