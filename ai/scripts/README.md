# Agent scripts

These scripts back the Claude Code hooks and a few agent tools.
The installers link this folder to `~/.claude/scripts`.
The hooks are wired in [`../../claude/settings.json`](../../claude/settings.json).

Hook commands run through Git Bash on Windows and `sh` on Linux, so they are written as `node "$HOME/..."`.
One `settings.json` works on both platforms and on machines with different usernames.
Every hook passes input it cannot parse untouched.

Run the tests from the repo root with `npm test`.

## skills-sync.mjs

A `SessionStart` hook that links shared and plugin skills into `~/.agents/skills` for pi and Codex.
A plugin update or a new skill reaches them on the next Claude session.
`--quiet` keeps stdout empty, so it adds nothing to the session context.
`--dry-run` prints what it would change and changes nothing.
The installers also run it.

## prose-guard.mjs

A `PreToolUse` hook on the Bash and PowerShell tools.
It denies `gh pr|issue create|edit|comment|review` and `git commit` when the command holds an emoji or an em dash.
It also checks a file the command passes with `--body-file`, `-F`, `--file` or `--description`.
The deny reason lists each line, so the agent rewrites it and runs the command again.
Any other command passes untouched.

## poll-guard.mjs

A `PreToolUse` hook on the Bash and PowerShell tools.
It denies a foreground `until`, `while` or `for` loop that sleeps 5 seconds or more, and any foreground sleep of 30 seconds or more.
The deny reason tells the agent to run the command with `run_in_background: true`, or to use the Monitor tool.
The session stays free, and the agent is woken when the wait ends.
Backgrounded commands, short retry loops and heredoc bodies pass untouched.

## pkill-guard.mjs

A `PreToolUse` hook on the Bash and PowerShell tools.
It denies `pkill -f` or `pgrep -f | kill` when the pattern also matches the command line of the shell that runs it.
That shell would kill itself, and nothing after it would run.
A pattern written as `'[p]attern'` cannot match its own shell, so it passes.

## verify-gate.mjs

A `Stop` hook that will not let a turn end while a repo's verify command fails.
It is off until you opt a repo in from inside it:

```
node ~/.claude/scripts/verify-gate.mjs --set "just check"
node ~/.claude/scripts/verify-gate.mjs --unset
node ~/.claude/scripts/verify-gate.mjs --list
```

Commands live in `~/.claude/verify-gate.json`, keyed by the repo's real top-level path, so a cloned repo cannot supply its own command.
The command runs only when the working tree differs from the last tree that passed.
After three blocked stops in one session it lets the turn end and tells the agent to report `BLOCKED`.

## gh-attach.mjs

Attaches a file, such as a proof video, to a GitHub pull request or issue through the browser:

```
node ~/.claude/scripts/gh-attach.mjs <pr or issue url> <file>
```

GitHub has no API for comment attachments, so the script uploads the file through the comment box in headless Chromium.
It uses a copy of the signed-in `~/.config/chromium` profile, so it runs on Linux.
It prints the `user-attachments` URL, which the agent then puts in a comment or description.

## transcript-prompts.mjs

Collects the prompts you typed into Claude Code, Codex, pi and Grok transcripts, so you can review how you work with agents:

```
node ~/.claude/scripts/transcript-prompts.mjs --out ~/transcript-prompts
```

It reads the default transcript folders under your home dir, or only the folders you pass with `--root <tool>=<dir>`.
It skips subagent transcripts, injected context, interrupt notices and duplicate prompts.
It writes one Markdown file per month and an `index.json` with counts per tool, month and project.
