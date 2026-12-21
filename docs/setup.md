# Setup

Windows is my main platform and Linux is supported.
Windows machines run native Windows tools, with no WSL.
The installers link repo files into each tool's config folder instead of copying them, so an edit in the repo reaches every tool at once.

## Set up a Windows machine

```powershell
git clone https://github.com/nunoras/dotfiles "$HOME\Documents\GitHub\dotfiles"
cd "$HOME\Documents\GitHub\dotfiles"
.\bootstrap.ps1
```

[`bootstrap.ps1`](../bootstrap.ps1) installs the software and then runs [`install.ps1`](../install.ps1) to link the configs and apply the look.
It installs pwsh, Windows Terminal, Oh My Posh, zoxide, fzf, git, gh, Node, Zed, the Nerd Font and the PowerShell modules.
It also installs the Claude Code CLI with npm, and Pi with its official installer.

- The first run of `install.ps1` enables Developer Mode, which needs one UAC prompt.
  After that, the symlinks need no admin rights, on this run and on every later run.
- Both scripts are safe to run again.
  `bootstrap.ps1` skips items that are already installed, and a failure on one item does not stop the rest.
- To install software only, run `.\bootstrap.ps1 -SkipInstall`.
- To link the configs without touching apps, run `.\install.ps1` on its own.
- Before it links a file, the installer moves any existing config aside as `<name>.bak-<timestamp>`, so nothing on the machine is lost.

## Set up a Linux machine

```bash
git clone https://github.com/nunoras/dotfiles ~/dotfiles
cd ~/dotfiles
./install.sh --dry-run
./install.sh
```

[`install.sh`](../install.sh) links the Claude Code, Codex and Pi configs, removes links into the repo whose target is gone, and runs the skill sync.
It does not install software.
It warns about a missing `git`, `node`, `claude`, `pi` or `codex`.
The status line, the hooks and the skill sync need `node`.
Existing files move aside as `<name>.bak-<timestamp>`, the same as on Windows.

## What maps where

| Repo file | Linked to | Read by |
|---|---|---|
| `ai/AGENTS.md` | `~/.claude/CLAUDE.md` | Claude Code |
| `ai/AGENTS.md` | `~/.codex/AGENTS.md` | Codex |
| `ai/AGENTS.md` | `~/.pi/agent/AGENTS.md` | Pi |
| `ai/skills/` | `~/.claude/skills/` | Claude Code |
| `ai/agents/` | `~/.claude/agents/` | Claude Code |
| `ai/scripts/` | `~/.claude/scripts/` | Claude Code hooks, PowerShell profile |
| `claude/settings.json` | `~/.claude/settings.json` | Claude Code |
| `claude/statusline.mjs` | `~/.claude/statusline.mjs` | Claude Code |
| `claude/pstack-models.md` | `~/.claude/pstack-models.md` | Claude Code (pstack model sheet) |
| `pi/settings.json` | `~/.pi/agent/settings.json` | Pi |
| `pi/extensions/` | `~/.pi/agent/extensions/` | Pi |
| `pi/skills/` | `~/.pi/agent/skills/` | Pi |
| `ai/skills/*` and Claude plugin skills | `~/.agents/skills/*` (one link per skill) | Pi, Codex |
| `shell/Microsoft.PowerShell_profile.ps1` | `~\Documents\PowerShell\Microsoft.PowerShell_profile.ps1` | PowerShell 7 (Windows only) |
| `shell/theme.omp.json` | `~\Documents\PowerShell\theme.omp.json` | Oh My Posh (Windows only) |
| `terminal/*.json` | merged into Windows Terminal `settings.json` | Windows Terminal (Windows only) |

Windows Terminal rewrites its `settings.json` in place, so `install.ps1` merges the appearance into it instead of linking it.
[`terminal/README.md`](../terminal/README.md) has the details.

## Every agent tool gets every skill

Shared skills live in [`ai/skills`](../ai/skills).
Claude Code reads them through `~/.claude/skills` and gets pstack as a plugin.
[`ai/scripts/skills-sync.mjs`](../ai/scripts/skills-sync.mjs) links the shared skills and the skills of every enabled Claude plugin into `~/.agents/skills`, which Pi and Codex both scan.

- It runs from both installers and from a Claude `SessionStart` hook, so plugin updates and new skills show up on the next Claude session.
- It changes only links it made, and it tracks them in `~/.agents/skills/.dotfiles-skills-sync.json`.
  It leaves alone skills that other tools install there, such as `npx skills add`.
- When two skills have the same name, the first one wins.
  Personal skills come first, then plugins in `enabledPlugins` order.
- Plugin skills get the plugin name as a folder prefix, for example `pstack-poteto-mode`.

`grilling` and `wayfinder` are unchanged copies from [mattpocock/skills](https://github.com/mattpocock/skills) at commit `6634aff`.
`wayfinder` calls `domain-modeling`, `research` and `prototype`, and needs `setup-matt-pocock-skills` once per repo, so those are copied too.
Claude Code lists the first three by name only, through `skillOverrides` in `claude/settings.json`.
To update them, copy the same folders again from a newer commit and change the commit here.

The hooks and the other scripts in `ai/scripts` are described in [`ai/scripts/README.md`](../ai/scripts/README.md).

## Private skills

Skills that are personal, or that are someone else's work, live in a separate private repo, `dotfiles-private`, cloned next to this one.
The installers link each folder in its `skills/` into `ai/skills/` and add it to `.git/info/exclude`, so it never shows up in this repo.
To use another path, set `DOTFILES_PRIVATE`.

[`pi/skills`](../pi/skills) holds the few skills that work only inside Pi, because they read Pi's sessions or use Pi's browser tools.
`ai/skills/synced/` is where Claude Code puts skills synced from claude.ai, and git ignores it.

## Run the tests

```bash
npm test
```

`npm test` runs the Node tests for the scripts.
The [`test` workflow](../.github/workflows/test.yml) runs the same tests, `bash -n install.sh`, and a PowerShell parse check in CI.

## The Claude status line

The Claude Code status line is [`claude/statusline.mjs`](../claude/statusline.mjs).

```
Opus 5 (1M context)  ████|██░░░░░░░░░░░░░░░░  31%  xhigh          main  (+21,-7)
5-hour: 12% (r: 3h 40m) | weekly: 40% (r: 1d 2h 46m)
```

The `|` on the context bar is at 20%, the point where I start a new chat.
The fill is green below it and amber above it, and the tick turns red once the fill passes it.

Hook and status-line commands in `claude/settings.json` have the form `node "$HOME/..."`.
Claude Code runs them through Git Bash on Windows and `sh` on Linux.
Node is already present for Claude Code and Pi, so one settings file works on both platforms and on machines with different usernames.
Right alignment reads `COLUMNS`, which Claude Code sets for the status line command.

## Voice and formatting

The Voice section of [`ai/AGENTS.md`](../ai/AGENTS.md#voice) sets how agents write to me: plain terms, few words, no mannered prose, and when to use lists, tables and headers.
Claude Code puts `CLAUDE.md` into the user turn, which is where Anthropic's Fable 5.1 guide says the instruction against mannered prose works best.
Longer prose, such as docs, READMEs and PR descriptions, follows the `unslop` skill.

## The native Windows terminal stack

This stack replaces WSL and oh-my-zsh.

| WSL and oh-my-zsh | Native Windows |
|---|---|
| Ubuntu terminal | Windows Terminal |
| zsh | PowerShell 7 (`pwsh`) |
| oh-my-zsh and Powerlevel10k | Oh My Posh |
| zsh-autosuggestions | PSReadLine predictive IntelliSense |
| fzf Ctrl-R | PSFzf and fzf |
| `z` or autojump | zoxide |
| `apt` | Scoop or winget |

`bootstrap.ps1` installs everything in the right column except Scoop.
To install the main tools by hand, run:

```powershell
winget install Microsoft.PowerShell Microsoft.WindowsTerminal JanDeDobbeleer.OhMyPosh ajeetdsouza.zoxide junegunn.fzf
Install-Module PSFzf, Terminal-Icons -Scope CurrentUser
oh-my-posh font install CascadiaCode
```

`CascadiaCode` installs CaskaydiaCove Nerd Font, which the profile and the terminal expect.
The wiring lives in [`shell/Microsoft.PowerShell_profile.ps1`](../shell/Microsoft.PowerShell_profile.ps1).
