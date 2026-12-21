# dotfiles

The config I use to run coding agents: one rules file for Claude Code, Codex and Pi, skills that carry the rules out, hooks that block repeated mistakes, and a review gate across model vendors.

[![test](https://github.com/nunoras/dotfiles/actions/workflows/test.yml/badge.svg)](https://github.com/nunoras/dotfiles/actions/workflows/test.yml)

## What this shows

- **One rules file for every agent tool.**
  Claude Code, Codex and Pi all read [`ai/AGENTS.md`](ai/AGENTS.md).
  The installers link it into each tool's config folder, so a rule changes in one place and every tool gets it.
- **Decisions stay with me, execution goes to agents.**
  I make product and design calls in the session.
  Then each settled piece becomes a ticket with acceptance criteria and tests, and one agent thread builds it ([workflow rules](ai/AGENTS.md#routing-work), [`orchestrate`](ai/skills/orchestrate/SKILL.md)).
- **Proof before merge, and a reviewer from a different vendor.**
  [`full-send`](ai/skills/full-send/SKILL.md) merges a PR only when the agent's own proof covers every change, CI is green, and every review-bot finding is fixed or answered.
  Claude builds and GPT Sol reviews read-only in capped rounds through [`sol-loop`](ai/skills/sol-loop/SKILL.md).
  These delivery skills are my fork of Theo Browne's [tstack](https://github.com/t3dotgg/tstack), extended with my own rules.
- **Corrections become rules, then hooks.**
  When I correct an agent, the fix goes into a rule.
  A correction that keeps coming back becomes a hook that blocks the mistake before the command runs ([`ai/scripts`](ai/scripts/README.md)).
  [`transcript-prompts.mjs`](ai/scripts/transcript-prompts.mjs) pulls my own prompts out of agent transcripts so I can find the corrections that recur.
- **Evals with blind judges before shipping.**
  The rules say a judge or scorer is never the agent that built the work ([`ai/AGENTS.md`](ai/AGENTS.md#verification)).
  [`cook`](ai/skills/cook/SKILL.md) scores long visual builds with zero-context critics against a numeric bar, and [`council`](ai/skills/council/SKILL.md) gets scored reviews from three vendors.
- **Cost and model routing.**
  Each role gets its own model and effort level ([`claude/pstack-models.md`](claude/pstack-models.md)).
  Paid credits and metered services are off by default and granted per task ([`ai/AGENTS.md`](ai/AGENTS.md#scope)).
- **Agents beyond engineering.**
  Agents also run an unattended e-commerce pipeline and draft marketing copy and support replies.
  Anything customer-facing or public waits for my approval ([case studies](docs/case-studies.md#agents-outside-the-codebase)).

## The delivery loop

```mermaid
flowchart TD
    D["Decision with me"] --> T["Ticket with acceptance criteria and tests"]
    T --> TH["One agent thread per ticket"]
    TH --> B["full-send build"]
    B --> P["Proof (tests, repro, screenshot)"]
    P --> S["Sol review loop (different vendor)"]
    S -->|"changes"| B
    S -->|"approve"| R["Review bots and CI"]
    R -->|"findings"| B
    R -->|"green"| M["Merge"]
    M --> C["I correct a repeated mistake"]
    C --> RU["Rule in ai/AGENTS.md"]
    RU --> H["Hook or test that blocks it"]
    RU -.-> T
    H -.-> B
```

## Results from real use

These come from an analysis of 3,863 of my own prompts, June to December 2026, taken from Claude Code, Codex, Pi and Grok transcripts.
Details are in [docs/case-studies.md](docs/case-studies.md).

- I built and retired five orchestrators in four months, each dropped when it stopped scaling, before moving delivery to T3 Code threads.
- An image-cleanup algorithm improved over 117 attempts, scored by a 2-judge screen and then a 15-judge LLM panel by median.
  The panel first had to score the unguarded baseline clearly lower.
- A pre-registered, blinded ablation cut the agent instructions in a production repo from about 1.2 MB in 121 files to about 117 KB in 21 files.
- A change that cut token cost per item by 44.5% failed the blind quality bar, so it did not ship as is.
- Agents moved hosting from Vercel to Cloudflare Workers in five tickets, with no live-setting changes and no production writes until I gave an explicit go.
- A remote MCP server lets users reach FellowStitch, a cross-stitch pattern app, from ChatGPT and Claude, the AI tools they already use.

## Bringing this to a team

This is the order I would follow in a company, from cheapest to most involved.

1. Put one rules file in the repo and point every agent tool at it.
2. Add a merge gate that needs agent proof for every change and a review by a model from a different vendor than the builder.
3. Turn review comments that recur into lints, hooks and CI checks, not longer prompts.
4. Move scoped work to agent threads driven by tickets, while people keep product and design decisions.
5. Build evals with blind judges for any AI feature before it ships, and keep negative results.
6. Set per-role models, spend caps and paid usage that is off by default.
7. Extend to work outside engineering, with human approval on anything customer-facing.

## Repo layout

```
dotfiles/
├── ai/
│   ├── AGENTS.md        rules read by Claude Code, Codex and Pi
│   ├── skills/          shared skills (full-send, sol-loop, council, orchestrate, sketch, ...)
│   └── scripts/         hooks, skill sync and transcript tools, with tests
├── claude/              Claude Code settings, status line, model sheet
├── pi/                  Pi settings, extensions and Pi-only skills
├── shell/               PowerShell profile and prompt theme
├── terminal/            Windows Terminal appearance
├── docs/                case studies and setup
├── install.ps1          Windows links
├── install.sh           Linux links
└── bootstrap.ps1        Windows software install, then install.ps1
```

## Setup

Clone the repo and run `bootstrap.ps1` on Windows or `install.sh` on Linux.
[docs/setup.md](docs/setup.md) has the steps, the file map, private skills, skill sync and the status line.
`npm test` runs the Node tests, and the `test` workflow also checks the syntax of both installers.

## License

MIT, see [LICENSE](LICENSE).
Folders with their own LICENSE file, such as [`ai/skills/cook`](ai/skills/cook) and [`ai/skills/humanizer`](ai/skills/humanizer), keep that license.
The skills forked from [tstack](https://github.com/t3dotgg/tstack) keep its MIT notice in [`ai/skills/LICENSE-tstack`](ai/skills/LICENSE-tstack).
The skills copied from [mattpocock/skills](https://github.com/mattpocock/skills) keep its MIT notice in [`ai/skills/LICENSE-mattpocock`](ai/skills/LICENSE-mattpocock).
