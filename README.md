# GitAtlas

**An interactive visual Git learning platform** (`neolia-monu/interactive-way-of-git-learnings`) designed with a calm, editorial minimal color grading so complex commit graphs, rebase operations, and multi-developer workflows stay immediately legible.

## Features

- **Minimal Learning Design System** — Warm Alabaster canvas (`#FAF9F6`), crisp typography (`Inter` + `JetBrains Mono`), and a restrained semantic palette where color encodes Git meaning rather than decoration.
- **In-Browser Git DAG Engine** — Pure, immutable, test-driven Git state machine modeling all 4 zones (Working Directory, Staging Area, Local Repository, Remote), merge/rebase conflicts, `rebase --onto`, `cherry-pick`, `reflog`, `bisect`, and `worktree`.
- **Interactive SVG Commit DAG & Terminal** — Animated commit graph paired with a live 4-Zone board and interactive Git terminal.
- **17 Guided Labs & Open Playground** — Curriculum weighted toward day-to-day workflows, advanced recovery, and Google/Big Tech-scale Git operations, plus a sandboxed Open Playground.
- **Multi-Developer Story Mode** — 5 animated 2–3 engineer collaboration scenarios with interactive checkpoints.
- **Branching Strategies Comparator** — Side-by-side visual comparison of Trunk-Based Development, GitHub Flow, Release Trains, and GitFlow.

## Tech Stack

- Vite + React 19 + TypeScript (strict)
- Tailwind CSS v4 (`@tailwindcss/vite`)
- `lucide-react`
- Vitest + React Testing Library + `jsdom`
- pnpm + GitHub Actions CI + Vercel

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

- `v0.1.0` — Foundation, CI & TDD Git Engine
- `v0.2.0` — Minimal Visual UI, 17 Guided Labs & Playground
- `v0.3.0` — Multi-Developer Story Mode & Branching Strategies Lab
- `v1.0.0` — Full Integration, Visual QA & Vercel Production Release
