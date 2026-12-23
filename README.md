# GitAtlas

**An interactive visual Git learning platform** (`neolia-monu/interactive-way-of-git-learnings`) built with a calm, editorial minimal color grading (Warm Alabaster light mode + warm-graphite Engineer Dark Mode) so complex commit graphs, rebase operations, and multi-developer workflows stay immediately legible.

## Learning Modes & Routes

- **Overview (`/`)** — Live `feat/ui` commit graph preview, 4-zone mental model, track navigation with local progress counts, and showcase of all learning modes.
- **Guided Labs (`/learn`)** — 17 hands-on labs weighted toward Advanced & Google/Big Tech workflows, plus toggleable **Git Internals X-Ray Mode** and quick jump to Monorepo Scaling:
  - *Foundations (3)* — Four zones, branch pointers, `commit --amend`
  - *Day-to-Day Engineering (4)* — Stash context switching, merge conflict anatomy, `revert` vs `reset`, remote sync with `rebase` & `--force-with-lease`
  - *Advanced Git Mastery (5)* — Interactive rebase squash, `rebase --onto`, `cherry-pick` backports, `reflog` rescue, `bisect` bug hunt
  - *Big Tech & Google-Scale (5)* — Trunk-based dev, stacked diffs/CLs, merge queue semantic conflicts, parallel `worktree`s, release-train fix-forward
- **Incident Fire-Drills (`/drills`)** — 4 timed production recovery drills (`revert`, secret cleanup, `bisect`, fix-forward release hotfix) with SLA timer and post-incident debrief.
- **Monorepo Scaling (`/monorepo`)** — Interactive simulator covering partial/shallow clones, sparse-checkout cone mode, submodule pin recovery, signed commits, and Git vs Piper comparisons.
- **Multi-Developer Story Mode (`/story`)** — 5 animated 2–3 engineer collaboration chapters (Maya, Leo, Priya + Remote CI gate) with interactive terminal checkpoints.
- **Branching Strategies Comparator (`/strategies`)** — Side-by-side interactive swimlane simulator, trade-off matrix, and decision guide covering Trunk-Based Development, GitHub Flow, Release Trains, and GitFlow.
- **Open Playground (`/playground`)** — Resettable sandbox with 6 presets, teammate push simulator, interactive rebase planner, **Git Internals X-Ray Mode**, and **Shareable DAG Snapshots & Team Puzzle Builder** (`?snapshot=...`).
- **Command Cheat Sheet Palette (`Ctrl+K` / `Cmd+K`)** — Keyboard-driven fuzzy lookup across Git commands, labs, stories, strategies, and quick route jumps with `"Try in Playground"` support.

## Architecture

```
src/
├── engine/              # Pure, immutable Git DAG engine, layout & X-Ray object database
├── components/          # Minimal UI primitives, SVG CommitGraph, FourZonesBoard, GitTerminal, Rebase modal, X-Ray panel, ThemeToggle, InlineCodeText
├── data/
│   ├── commands/        # Quick-reference Git command catalog & fuzzy search
│   ├── drills/          # 4 timed production incident fire-drills
│   ├── lessons/         # 17 golden-path-verified labs across 4 tracks
│   ├── monorepo/        # Monorepo scaling simulator & 4 interactive labs
│   ├── stories/         # 5 multi-developer collaboration chapters
│   └── strategies/      # 4 branching strategy simulations & decision guide
├── features/
│   ├── overview/        # Editorial Overview dashboard
│   ├── learn/           # Guided Labs workspace
│   ├── drills/          # Incident Fire-Drills workspace
│   ├── monorepo/        # Big Tech Monorepo Scaling workspace
│   ├── palette/         # Ctrl+K / Cmd+K Command Palette
│   ├── playground/      # Free-form Git sandbox + Share/Puzzle modal & banner
│   ├── story/           # Animated split-pane Story Mode
│   └── strategies/      # Side-by-side Strategies comparator
└── lib/
    ├── progress.ts      # Safe localStorage persistence for completed labs, stories, drills & monorepo
    ├── snapshot.ts      # Safe URL-encoded DAG snapshot & puzzle codec
    └── theme.ts         # OS-aware dark/light theme persistence
```

## Development

```bash
pnpm install
pnpm dev
```

### Verification

```bash
pnpm typecheck
pnpm test
pnpm build
```

## Versioning & Releases

GitAtlas follows [Semantic Versioning](https://semver.org/) and documents changes in [CHANGELOG.md](./CHANGELOG.md).
