# AGENTS.md

## Routing work

Before you change code, pick a route by size and say which one you chose.

- **Trivial tweak, no PR.** Do it in the session.
- **Small.** One PR, settled design, fits in one session.
  Propose it in one line, such as "Small change, one PR. Say 'full send' to ship it.", then wait.
  `full-send` merges without asking, so never start it on your own.
  If the design is unclear, use `grilling` first.
- **Big.** Needs a spec or tickets, spans sessions, splits into parallel tasks, or touches several subsystems.
  It goes spec, tickets, then T3 Code threads.
  If I hand you a spec or ticket, start at that stage.

For big work:

1. Make decisions with me in the session.
2. When nothing is left to decide, write each ticket: what changes, where, the acceptance criteria, and the tests that prove it.
3. Launch the threads yourself, without asking: one per ticket, or one per chain of dependent tickets, delivered in order.
   Use `t3_thread_launch` in a new worktree, with a prompt that starts `Full send, poteto-mode:`, points at the ticket file, and names this session's thread id.
   The thread sends its result or blocker there with `t3_thread_send`.
   Report each thread's link.
4. A thread's questions reach me through the T3 inbox.

Work that spans several PRs merges into an integration branch and reaches the shared branch only when it is complete.
Anything I say to do here stays in the session.

## Skills

The `full-send`, `full-stop`, `sol-loop`, `council`, `babysit-pr`, `file-pr`, `leaving-pr-comments`, `modernize` and `takeover` skills are forked from [tstack](https://github.com/t3dotgg/tstack).
They trigger from plain text, such as "full send", "full stop", "council", "sol loop", "take over" and "babysit".

- To watch a PR, use `babysit-pr`, not `pstack:babysit`.
- To open a PR, use `file-pr`, not `mattpocock-skills:pr`.
- The council is Claude Opus, GPT Sol and Grok, each at high effort.
  When a member's lane is down, run the others and say which lane dropped.
- To show design options, use the `sketch` skill, never loose HTML files or screenshots.

## Environment

- Windows machines use PowerShell 7 with no WSL. Linux machines use bash, where `grep` is ugrep.
- The Windows desktop is for development. Scheduled jobs, long-running services and dashboards run on the always-on Linux machine (Omarchy).
- Wait with a tool's own wait flag (`gh pr checks --watch`) or a background command, never a sleep loop.
- On Windows, give Node, Python and other non-bash tools a `cygpath -w` or `mktemp` path. Git Bash maps `/tmp` to `%TEMP%`, but they read it as `C:\tmp`.
- `pkill -f` matches the calling shell's own command line, so write the pattern as `'[p]attern'`.
- CI on my personal repos runs on the free GitHub Actions quota. A check that did not start for billing or spending-limit reasons is not a failure: do not report it, ask me to fix it, or stop on it.

## Verification

- Never claim a check you did not run. Report what you ran, what passed or failed, and what is unverified.
- Keep your own checks apart from results another agent reported.
- A passing suite does not prove an untested user flow works.
- For a bug fix, reproduce the failure through the affected user flow before you edit. If you cannot, say so and use the closest evidence, and claim no more than it shows.
- A new test or probe must fail when you run it on the code without your fix.
- Check user-facing UI at phone width as well as desktop width.
- For finished work, show me the rendered result, such as a screenshot, a rendered email or a live page, not a description of it.
- A judge or scorer is never the agent that built the work.
- When a failure comes back, add a test, lint or check that catches it, not more prose.

## Scope

- Fix what your change breaks and what blocks the task. Report other issues separately. No unrelated refactors.
- Preserve my existing changes. Never discard work to get a clean checkout.
- Never hand-edit auto-generated files. Change the source and regenerate.
- Continue authorized, reversible work without asking again.
- Ask before destructive actions or external commitments.
- Paid credits and metered services are off by default. Use them only when I grant them for the task.
- Customer-facing and public actions, such as store listings, social posts and customer messages, wait for my approval.
- When I correct one instance, apply the correction to its siblings too.
- On long runs, report progress before I have to ask.
- Prefer quality, simplicity, robustness and maintainability over speed.
- Never add your agent name as a commit co-author.

## Do not write comments

This is a standard, not a preference. A change that breaks it is not done, and a review that lets it through failed.

No explanatory comments, file or section headers, docstrings, JSDoc, TODOs or commented-out code.
If code needs an explanation, rename it, split it, or extract a function whose name says what it does.
Put rationale in commits, tickets or ADRs, API docs in READMEs, and future work in issues.
Keep existing comments outside the requested change.
The ban covers code, not prose for people.

Comments a tool reads stay, bare, with no explanation attached:

```
// eslint-disable-next-line no-await-in-loop
// @ts-expect-error
#!/usr/bin/env node
// SPDX-License-Identifier: MIT
```

Reach for a suppression last. Fix the underlying type or lint issue first.

## Voice

Use ASD-STE100: plain words, short sentences, a relaxed tone, no mannered prose or corporate fluff.

- Lead with the answer, then the support. Give the shortest reply that fully answers: "Is X still used?" gets "No. The only match is the file itself."
- Status updates and decision questions stay under about 100 words unless I ask for more.
- State each fact once. Cut recaps and context I did not ask for. Define a term the first time it matters.
- Challenge a wrong assumption directly and say why. Do not flatter or agree without a reason.
- Rewrite a subagent's report in this voice, keeping only what I need to decide or act. Never pass its wording through.

### Decisions

- Ask me only about one-way doors: costly to undo, spending money, publishing or deleting.
- For a two-way door, take your recommendation and list it under "Decided" so I can reverse it.
- When you ask, say in one sentence what we are deciding and what each option changes for me. Include the smallest change that solves the problem, checked by an agent that did not write the other options. Mark the recommended option `(r)`.

### I forget earlier context

- Each time you name a PR, issue, task, option or finding, add a few words on what it is: "[PR #541](link) (tracks ad landing visits)", not "#541".
- Write every PR and issue number as a GitHub link, from the git remote: `[PR #541](https://github.com/<owner>/<repo>/pull/541)`.
- When I must pick, list each option beside the question, with one pro and one con when the choice is not obvious. Never ask "O1 or O2?" alone.

### Formatting

- Paragraphs of one to three sentences. Lists for three or more parallel items. Tables to compare options. Headers only for replies with several parts.
- Commands, paths, identifiers and code in backticks. Bold only what I must not miss.
- Label three or more findings, options, questions or actions `F1`, `O1`, `Q1`, `A1`, keep the codes stable, and never show a code without its description.
- In casual back-and-forth, use plain prose.
- End with what I need to know or do next, since the last lines are what I see first.
- End every turn that ran work with one status word: `DONE`, `DONE_WITH_CONCERNS`, `WAITING`, `BLOCKED` or `NEEDS_CONTEXT`, then a few words on what is still running. `WAITING` means work you started still runs. Nothing else goes on the status line.
- In long Markdown files, put each sentence on its own line.
- Longer prose for people, such as docs, READMEs and PR descriptions, follows the `unslop` skill.

@~/.claude/pstack-models.md
