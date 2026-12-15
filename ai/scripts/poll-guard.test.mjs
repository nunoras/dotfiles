import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./poll-guard.mjs", import.meta.url));

function hook(stdin) {
  const run = spawnSync("node", [script], { input: stdin, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout === "" ? null : JSON.parse(run.stdout).hookSpecificOutput;
}

const decide = (command, extra = {}) => hook(JSON.stringify({ tool_name: "Bash", tool_input: { command, ...extra } }));

test("denies foreground poll loops that sleep 5 seconds or more", () => {
  for (const command of [
    "until curl -sf localhost:3000; do sleep 5; done",
    "while ! test -f out.log; do sleep 10; done && cat out.log",
    "for i in $(seq 60); do gh run view 1 && break; sleep 20; done",
    "while ($true) { if (Test-Path out.log) { break }; Start-Sleep -Seconds 15 }",
  ]) {
    const decision = decide(command);
    assert.equal(decision?.permissionDecision, "deny", command);
    assert.equal(decision.hookEventName, "PreToolUse");
    assert.match(decision.permissionDecisionReason, /^Blocked a foreground poll loop\. .*run_in_background: true/);
  }
});

test("denies a single foreground sleep of 30 seconds or more", () => {
  assert.match(decide("npm start & sleep 45; curl localhost").permissionDecisionReason, /^Blocked a foreground sleep of 45s\./);
  assert.match(decide("Start-Sleep -Seconds 30").permissionDecisionReason, /^Blocked a foreground sleep of 30s\./);
});

test("allows short waits, backgrounded commands, heredoc bodies and input it cannot parse", () => {
  assert.equal(decide("sleep 29"), null);
  assert.equal(decide("for i in 1 2 3; do curl -sf localhost && break; sleep 2; done"), null);
  assert.equal(decide("until curl -sf localhost; do sleep 5; done", { run_in_background: true }), null);
  assert.equal(decide("cat > wait.sh <<'EOF'\nwhile true; do sleep 60; done\nEOF\nchmod +x wait.sh"), null);
  assert.equal(hook("not json"), null);
  assert.equal(hook(JSON.stringify({ tool_input: {} })), null);
});
