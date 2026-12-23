# Changelog

All notable changes to GitAtlas will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.2.0] - 2026-12-23

### Added
- **Issue #17 (PR #28)** — Interactive Git Command Cheat Sheet (32 commands) & `Ctrl+K`/`Cmd+K` Command Palette with fuzzy search across commands, labs, stories, strategies, and routes.
- **Issue #18 (PR #25)** — Git Internals X-Ray Mode (`buildGitObjectDatabase` + `GitXRayPanel`) visualizing content-addressed blobs, trees, commits, `.git/HEAD` refs, deduplication reuse counts, and dangling reflog objects.
- **Issue #19 (PR #26)** — Timed Production Incident Fire-Drills (4 P0/P1 on-call scenarios with SLA timer, automated checks, and post-incident debrief runbooks).
- **Issue #20 (PR #24)** — Big Tech Monorepo Scaling Track (42 GB monorepo simulator, partial/shallow clone, sparse checkout, submodules, signed commits, delta bars, and Piper/CitC comparison matrix).
- **Issue #21 (PR #27)** — Shareable Playground DAG Snapshots & Custom Team Puzzle Builder (`?snapshot=` URL-encoded state, 5 goal rule types, Copy Link, and `PuzzleBanner`).
- **Integration (PR #29)** — Wired `/drills` & `/monorepo` routes, `⌘K` palette trigger, X-Ray toggles in Guided Labs & Playground, Overview Advanced Toolkit showcase, and clean 2-row 390px mobile header (407/407 tests passing across 31 files).

## [1.1.0] - 2026-12-23

### Added
- **Issue #15 (PR #23)** — Calm warm-graphite Engineer Dark Mode with `@custom-variant dark`, OS `prefers-color-scheme` detection, zero-flash inline `<head>` bootstrap script, persistent `localStorage` `ThemeToggle`, and CSS-token-aware SVGs across `CommitGraph`, `SwimlaneDiagram`, `StrategiesView`, and `GitTerminal`.
- **Issue #16 (PR #22)** — `InlineCodeText` component rendering backtick-delimited inline command chips across `LearnView` and `StoryModeView`, semantic `<h1>` heading on Story Mode, and dark-safe Story card polish.
- Created `v1.2.0` backlog issues (`#17`–`#21`).

### Verified
- 304/304 passing tests across 20 files; Dual-Theme Browser Visual QA passed across all 5 desktop routes and 390px mobile (`whiteBgs: 0`, `backticksInMain: 0`, zero console errors or overflow).

## [1.0.0] - 2026-12-23

### Added
- **Issue #7** — Full GitAtlas application shell and History API URL routing across all 5 views (`/` Overview, `/learn` Guided Labs, `/story` Story Mode, `/strategies` Branching Strategies, `/playground` Open Playground) with keyboard-accessible navigation, skip link, and `popstate` support.
- **Issue #7** — Editorial `OverviewPage` dashboard with live interactive `CommitGraph` preview, 4-Zone flow strip, 4 curriculum track cards deep-linking into `/learn`, and feature showcase cards.
- **Issue #7** — Safe `localStorage` persistence (`src/lib/progress.ts`) for completed labs and stories with graceful handling of restricted or corrupted storage.
- **Issue #7** — Complete test suite at 282 passing tests across 17 files, verified across desktop and 390px mobile viewports.

### Fixed
- **Issue #7** — `CommitGraph` bottom-lane ref/HEAD/tag pill placement prevents overlap with lane above; updated hero preview to clean 4-commit `feat/ui` graph and responsive 2x2 mobile 4-zone strip without dangling arrows.

## [0.3.0] - 2026-12-23

### Added
- **Issue #5** — 5 animated Multi-Developer Story Mode chapters (2–3 engineers with Maya/Leo/Priya + Remote/CI gate) with interactive checkpoints and split-pane `StoryModeView`.
- **Issue #6** — Industry Branching Strategies interactive visual comparator (`Trunk-Based Development`, `GitHub Flow`, `Release Trains`, `GitFlow`) with swimlane diagrams, trade-offs matrix, and team decision guide (`StrategiesView`).

## [0.2.0] - 2026-12-23

### Added
- **Issue #3** — Minimal editorial learning UI system (`src/components/ui/Primitives.tsx`), animated SVG Commit DAG (`CommitGraph`), 4-Zone mental model board (`FourZonesBoard`), interactive Git terminal (`GitTerminal` with Console/Reflog/Worktrees/Stash tabs and inline conflict resolution), and `InteractiveRebaseModal`.
- **Issue #4** — 17 guided interactive Git labs across Foundations (3), Day-to-Day Engineering (4), Advanced Git Mastery (5), and Big Tech & Google-Scale Workflows (5), plus `LearnView` and self-contained Open `PlaygroundView`.

## [0.1.0] - 2026-12-23

### Added
- **Issue #1** — Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 project scaffold (`package.json`, `tsconfig.json`, `vite.config.ts`, `vercel.json`).
- **Issue #1** — Vitest + React Testing Library + `jsdom` + `@testing-library/jest-dom` TDD test harness.
- **Issue #1** — Minimal editorial learning palette CSS tokens in `src/index.css` and `Inter` + `JetBrains Mono` typography.
- **Issue #1** — GitHub Actions CI workflow running `pnpm install --frozen-lockfile`, `typecheck`, `test`, and `build` on `main`.
- **Issue #2** — Deterministic, immutable in-browser Git DAG engine (`src/engine/*`) modeling all 4 zones, branching, merges/conflicts, `rebase --onto`, interactive rebase, `cherry-pick`, `reflog`, `bisect`, `worktree`, remote sync presets, and semantic SVG DAG layout (179 passing tests).
