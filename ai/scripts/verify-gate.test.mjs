import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./verify-gate.mjs", import.meta.url));
const failing = `node -e "console.log('check output');process.exit(3)"`;
const passing = `node -e "process.exit(0)"`;

function sandbox(t) {
  const base = mkdtempSync(join(tmpdir(), "verify-gate-"));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const home = join(base, "home");
  const repo = join(base, "repo");
  mkdirSync(join(home, ".claude"), { recursive: true });
  mkdirSync(repo);
  assert.equal(spawnSync("git", ["init", "-q"], { cwd: repo }).status, 0);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const configure = (...args) => spawnSync("node", [script, ...args], { cwd: repo, env, encoding: "utf8" });
  const stop = (sessionId = "s1") =>
    spawnSync("node", [script], { input: JSON.stringify({ session_id: sessionId, cwd: repo, hook_event_name: "Stop" }), env, encoding: "utf8" });
  return { repo, configure, stop };
}

test("lets the turn end in a repo that has no verify command", (t) => {
  const { stop } = sandbox(t);
  const run = stop();
  assert.equal(run.status, 0);
  assert.equal(run.stdout, "");
});

test("blocks the turn with the command output while the verify command fails", (t) => {
  const { configure, stop } = sandbox(t);
  assert.equal(configure("--set", failing).status, 0);
  const run = stop();
  assert.equal(run.status, 2);
  assert.match(run.stderr, /failed \(exit 3\) on the current working tree, attempt 1 of 3/);
  assert.match(run.stderr, /check output/);
});

test("skips the command while the tree matches the last tree that passed", (t) => {
  const { repo, configure, stop } = sandbox(t);
  configure("--set", passing);
  assert.equal(stop().status, 0);
  configure("--set", failing);
  assert.equal(stop().status, 0);
  writeFileSync(join(repo, "changed.txt"), "new work");
  assert.equal(stop().status, 2);
});

test("after three blocked stops it lets the turn end and asks for BLOCKED", (t) => {
  const { configure, stop } = sandbox(t);
  configure("--set", failing);
  for (let attempt = 1; attempt <= 3; attempt++) assert.equal(stop().status, 2);
  const fourth = stop();
  assert.equal(fourth.status, 0);
  assert.match(JSON.parse(fourth.stdout).systemMessage, /still fails \(exit 3\) after 3 attempts\. Report the turn as BLOCKED/);
  assert.equal(stop("another-session").status, 2);
});

test("--unset turns the gate off and --list shows the configured repos", (t) => {
  const { configure, stop } = sandbox(t);
  configure("--set", failing);
  assert.deepEqual(Object.values(JSON.parse(configure("--list").stdout)), [failing]);
  assert.equal(configure("--unset").status, 0);
  assert.deepEqual(JSON.parse(configure("--list").stdout), {});
  assert.equal(stop().status, 0);
});

test("rejects unknown arguments with usage", (t) => {
  const { configure } = sandbox(t);
  const run = configure("--bogus");
  assert.equal(run.status, 1);
  assert.match(run.stderr, /usage: verify-gate\.mjs/);
});
