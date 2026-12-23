# GitAtlas

**An interactive visual Git learning platform** (`neolia-monu/interactive-way-of-git-learnings`) built with a calm, editorial minimal color grading so complex commit graphs, rebase operations, and multi-developer workflows stay immediately legible.

## Learning Modes

- **Overview (`/`)** — Live stacked-PR commit graph preview, 4-zone mental model, track navigation with local progress counts.
- **Guided Labs (`/learn`)** — 17 hands-on labs weighted toward Advanced & Google/Big Tech workflows:
  - *Foundations (3)* — Four zones, branch pointers, `commit --amend`
  - *Day-to-Day Engineering (4)* — Stash context switching, merge conflict anatomy, `revert` vs `reset`, remote sync with `rebase` & `--force-with-lease`
  - *Advanced Git Mastery (5)* — Interactive rebase squash, `rebase --onto`, `cherry-pick` backports, `reflog` rescue, `bisect` bug hunt
  - *Big Tech & Google-Scale (5)* — Trunk-based dev, stacked diffs/CLs, merge queue semantic conflicts, parallel `worktree`s, release-train fix-forward
- **Multi-Developer Story Mode (`/story`)** — 5 animated 2–3 engineer collaboration chapters (Maya, Leo, Priya + Remote CI gate) with interactive terminal checkpoints.
- **Branching Strategies Comparator (`/strategies`)** — Side-by-side interactive swimlane simulator, trade-off matrix, and decision guide covering Trunk-Based Development, GitHub Flow, Release Trains, and GitFlow.
- **Open Playground (`/playground`)** — Resettable sandbox with 6 presets (`clean`, `diverged-remote`, `bisect-mystery`, `stacked-prs`, `conflict-arena`, `release-train`), teammate push simulator, and interactive rebase planner.

## Architecture

```
src/
├── engine/              # Pure, immutable in-browser Git DAG engine & layout
├── components/          # Minimal UI primitives, SVG CommitGraph, FourZonesBoard, GitTerminal, Rebase modal
├── data/
│   ├── lessons/         # 17 golden-path-verified labs across 4 tracks
│   ├── stories/         # 5 multi-developer collaboration chapters
│   └── strategies/      # 4 branching strategy simulations & decision guide
├── features/
│   ├── overview/        # Editorial Overview dashboard
│   ├── learn/           # Guided Labs workspace
│   ├── playground/      # Free-form Git sandbox
│   ├── story/           # Animated split-pane Story Mode
│   └── strategies/      # Side-by-side Strategies comparator
└── lib/progress.ts      # Safe localStorage persistence for completed labs & stories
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

## Tech Stack

- Vite + React 19 + TypeScript (strict)
- Tailwind CSS v4 (`@tailwindcss/vite`)
- `lucide-react`
- Vitest + React Testing Library + `user-event` + `jsdom`
- pnpm + GitHub Actions CI + Vercel SPA routing

## Versioning & Releases

GitAtlas follows [Semantic Versioning](https://semver.org/) and documents changes in [CHANGELOG.md](./CHANGELOG.md).
