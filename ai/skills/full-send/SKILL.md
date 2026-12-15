---
name: full-send
description: Take a change to a merged PR with no human in the loop, gated on proof for every change, a cross-vendor review and every review-bot finding answered. Use when the user says "full send".
---

# Full Send

Complete the task end-to-end unattended, from current state to a merged PR.
Only assume this autonomy when the user explicitly says "full send".

## Permissions granted

- Merge the PR once the merge gate passes.
- Force-push this task's branch with `--force-with-lease` after a rebase.
- Run whatever direct proof or tests the change needs without asking first
  (including browser, simulator/device, app, or dev-server checks). This
  overrides ask-first test rules, not repo rules on *how* to test or what
  permanent CI tests to keep.

## Steps

1. **Finish the change:** Create a branch if on the default branch. Make the
   smallest change that solves the goal.
2. **Prove it:** See "Proof". Delete temporary repro tests unless they clear
   the repo's testing bar.
3. **Get feedback:** Use `sol-loop`. Then run the
   `thermo-nuclear-code-quality-review` skill once if the diff changes more
   than ~400 lines, pushes a file past 1,000 lines, or adds a new module,
   abstraction or state machine. Use one reviewer through `delegate_task` on a
   different vendor than the builder, not a panel. Apply only findings that
   remove complexity, and dismiss the rest with a written reason.
4. **Open the PR** with `file-pr`: rebase onto the latest default branch and
   open a real PR (not a draft) with a short problem/fix summary, a Verification note
   (`Tests kept: none` is fine), and your model/harness blurb. Attach
   screenshots when they help and you have a way to upload them.
5. **Babysit to green:** Once the PR is filed, use `babysit-pr`
   (`watch_pull_request` in T3 Code) to stay active through CI and review bots.
   Prove any fixes before pushing.
6. **Merge:** When the merge gate passes, merge via the repo's normal method
   (never `--admin`). If a merge queue or auto-merge is used, wait until GitHub
   shows the PR as merged.
7. **Report:** Share the PR link, merge commit, proof, and decisions made.

Run a local check that ends in about 10 minutes in the foreground, with a long
timeout. Never end your turn to wait on your own background job: the wake-up
can fail to start a new turn, and the thread then sits idle. Only a longer run,
such as a full e2e suite, goes to the background, and you then wait on it in the
same turn. If the session restarts, run the job again. Do not trust its partial
log.

When a background job writes its exit code into a log, keep the real code:
`cmd > log 2>&1; s=$?; echo "exit $s" >> log; exit $s`. The plain
`echo "exit $?" >> log` makes the task always report exit 0.

## Proof

Use the most direct proof the change allows, observed yourself in this session:

- Reproduce the original failure, apply the fix, then watch the same
  reproduction pass.
- Run the checks that the repo's CI runs. If the base branch has no PR CI, run
  only the tests and probes that cover the files you touched, and leave the
  full gate to one run on the integrated branch. Run a check again only when
  the tree changed in a path that check reads.
- For UI and runtime behavior, run the app and look at the change.
- When the change depends on a setting hosted in a dashboard, read the
  production value of that setting.

## Merge gate

All true on the latest commit:

- Proof covers every change in the diff.
- Required checks are green and review bots finished (each finding fixed or
  dismissed with a reason; ignore bot "needs human review" stamps if confident).
- No human review still requests changes.
- Branch is up to date with the default branch and mergeable (`BEHIND` or
  `DIRTY` means rebase and re-verify).
- Each failure that also happens on base is accounted for. If it is already in
  the quarantine or in an open issue, link that; do not run base again to prove
  it. Only a new failure needs one base run on an idle machine, a filed issue,
  and a quarantine entry if the repo has one. A mention is not enough.

## Asking the user

If blocked (cannot prove the change, merge gate cannot pass, ambiguous goal,
obsolete PR, or out-of-scope action like prod/data deletion), stop watching the
PR and use the harness question tool with the PR link, blocker, and options
(recommendation first). Decide everything else yourself and list those calls in
the final report.

When a step needs the user to sign in on a web page, open the page for them and
ask in one line.
