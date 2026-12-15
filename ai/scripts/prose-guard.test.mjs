import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./prose-guard.mjs", import.meta.url));

function hook(stdin) {
  const run = spawnSync("node", [script], { input: stdin, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout === "" ? null : JSON.parse(run.stdout).hookSpecificOutput;
}

const bash = (command, cwd) => hook(JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd }));

test("denies publishing commands whose text holds an em dash or an emoji", () => {
  for (const command of [
    'gh pr create --title "Fix" --body "Faster — and safer"',
    'gh issue comment 12 --body "Shipped \u{1F680}"',
    'git commit -m "Add retries — finally"',
    'gh pr review 3 --comment --body "Nice ✅"',
  ]) {
    const decision = bash(command);
    assert.equal(decision?.permissionDecision, "deny", command);
    assert.equal(decision.hookEventName, "PreToolUse");
    assert.match(decision.permissionDecisionReason, /^Published text must not contain emojis or em dashes/);
  }
});

test("names each offending line in the deny reason", () => {
  const reason = bash('git commit -m "Title \u{1F389}"').permissionDecisionReason;
  assert.match(reason, /command:1: emoji \u{1F389}: git commit -m "Title \u{1F389}"/u);
});

test("checks the file a publishing command passes with --body-file", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "prose-guard-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, "body.md"), "Summary\nIt works — mostly\n");
  writeFileSync(join(dir, "clean.md"), "Summary\nIt works, mostly.\n");

  const reason = bash("gh pr create --title Fix --body-file body.md", dir)?.permissionDecisionReason;
  assert.match(reason, /body\.md:2: em dash: It works — mostly/);
  assert.equal(bash("gh pr create --title Fix --body-file clean.md", dir), null);
});

test("allows clean text, other commands and input it cannot parse", () => {
  assert.equal(bash('gh pr create --title "Fix the upload retry" --body "Plain words, © 2026."'), null);
  assert.equal(bash('echo "Faster — and safer \u{1F680}"'), null);
  assert.equal(bash("gh pr view 12"), null);
  assert.equal(hook("not json"), null);
  assert.equal(hook(JSON.stringify({ tool_input: {} })), null);
});
