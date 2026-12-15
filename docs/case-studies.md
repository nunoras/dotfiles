# Case studies

These come from an analysis of 3,863 of my own prompts, June to December 2026, taken from about 13 GB of Claude Code, Codex, Pi and Grok transcripts.
[`ai/scripts/transcript-prompts.mjs`](../ai/scripts/transcript-prompts.mjs) did the extraction.
The private repos behind this work are not linked.

## Orchestration that I kept replacing

**Problem.**
I wanted many agents working at once on one project, and I needed to see what each one was doing.
My requirement in August was "this stuff should loop, it should be observable."

**What I built.**
Five orchestrators in four months: Pi workflows, a terminal pane system, `orca-dispatch`, `dispatch` (systemd workers on a home Linux server) and `agni`.
Delivery now runs as T3 Code threads, started by the [`orchestrate`](../ai/skills/orchestrate/SKILL.md) skill and the workflow in [`ai/AGENTS.md`](../ai/AGENTS.md#big-work-goes-to-t3-code-threads).

**Guardrails.**
Decisions happen with me first.
Then each ticket gets acceptance criteria and tests, and one thread builds it, or one thread builds a chain of dependent tickets in order.
Threads merge into an integration branch and report back to the parent thread.
Up to five child threads run in parallel.

**Result.**
I dropped each orchestrator when it stopped scaling.
The rules and the ticket format moved from one to the next.

**What I learned.**
Keep the rules and the ticket format in a repo that every tool reads, and treat the orchestrator as replaceable.

## A review gate across model vendors

**Problem.**
I did not want the model that built a change to be the model that approves it.

**What I built.**
Every PR goes through [`sol-loop`](../ai/skills/sol-loop/SKILL.md), where Claude builds and GPT Sol reviews read-only.
The brief always has the same fields: repo, base, intent, out of scope, and checks already run.
Findings use a blocker, should and nit scale, carry stable ids, and end in `VERDICT: APPROVE` or `VERDICT: CHANGES`.
After that, one maintainability pass reports only findings whose fix removes complexity.

**Guardrails.**
Rounds are capped, and a ledger tracks each finding id and its outcome.
The builder answers each finding with a fix or with evidence for disagreeing, which keeps the loop from growing the scope.

**Result.**
Hundreds of these reviews ran from November to December 2026.
[`full-send`](../ai/skills/full-send/SKILL.md) makes the gate part of every merge.

**What I learned.**
Stable finding ids let each later round check only the open findings and the changed code, which keeps rounds short.

## Hill-climbing an algorithm against an LLM judge panel

**Problem.**
An image-cleanup algorithm had no simple metric, and an agent that tunes against a weak judge learns to game it.

**What I built.**
A loop that ran 117 attempts.
Each attempt passed a 2-judge screen first, then a 15-judge LLM panel scored it by the median, on a fixed sample.

**Guardrails.**
Before the climb, the panel had to score the unguarded baseline clearly lower.
Each attempt has an entry in a decision log.
The rule was "never lower the bar."

**Result.**
I picked the winner myself.

**What I learned.**
Prove the instrument can tell bad from good before you trust any score it gives.

## Cutting agent instructions with a blinded ablation

**Problem.**
The agent-facing instructions in a production repo had grown to about 1.2 MB in 121 files.

**What I built.**
A pre-registered ablation.
I wrote the prune rule before the run.
A separate judge model graded blinded diffs, and recurring failures became tests or lints instead of more prose.

**Guardrails.**
When a run crashed, I logged it as a deviation from the plan.
I did not hide it or rerun it quietly.

**Result.**
The instructions went down to about 117 KB in 21 files.

**What I learned.**
Write the prune rule before the run, so the result cannot drift toward the answer you hoped for.
Turning a recurring failure into a test or lint is now a rule in [`ai/AGENTS.md`](../ai/AGENTS.md#verification).

## Keeping negative results negative

**Problem.**
I wanted to cut token cost per item without losing quality.

**What I built.**
A cost experiment, scored against a blind quality bar.

**Guardrails.**
The quality bar was the ship rule, not the cost saving.

**Result.**
The cheaper version cut token cost per item by 44.5% but failed the quality bar, so it did not ship as is.
I reframed it as a cheap filter plus a second pipeline that catches its misses.
A separate experiment on colour words ran on a held-out half of the data, came back negative, and was dropped.

**What I learned.**
Set the quality bar before you see the cost number.

## A hosting migration run by agents

**Problem.**
Hosting had to move from Vercel to Cloudflare Workers with no change to production before the cutover.

**What I built.**
Five tickets, delivered in order into an integration branch by agent threads.

**Guardrails.**
The child threads could not change any live setting.
They read secrets only by absolute path and never copied them into a repo, commit, PR or log.
Each thread stopped before any production write.

**Result.**
Hosting moved to Cloudflare Workers.
The cutover waited for my explicit go.

**What I learned.**
Agents can run a production migration when the guardrails are in the ticket and the irreversible step stays with a person.

## Agents outside the codebase

**Problem.**
Users already work in ChatGPT and Claude, and the business side has steps that repeat.

**What I built.**
- A remote MCP server, so ChatGPT and Claude users can use FellowStitch, a cross-stitch pattern app, from the AI tools they already use.
  It has OAuth 2.1, personal access tokens and an `llms.txt`.
  Row-level security in the database stops a token from going around the MCP layer.
- An admin MCP server with a confirmation step at each stage, and a `pm` CLI that covers every admin-panel action, so agents can run the business side.
- An unattended e-commerce pipeline.
  It takes trend signals, generates concepts with an IP screen, makes artwork and mockups, and writes listing copy under strict rules.
  A vision QA gate checks every product photo for the same design, a filled frame, and clarity at thumbnail size.
- Drafts for marketing copy, customer support, research and recruiting.

**Guardrails.**
Nothing in the pipeline is published until I approve it in a dashboard.
I log the first machine output and the final edited version, measure each change, and turn routine edits into automation.
A replay scoreboard on real data and a written ship rule decide when an automation is good enough.

**Result.**
Users can reach FellowStitch from ChatGPT and Claude, and agents can do every admin-panel action through the `pm` CLI.
The pipeline runs overnight, and I approve its output before anything goes public.

**What I learned.**
Bring the product to the AI tools people already use instead of building a new one.
