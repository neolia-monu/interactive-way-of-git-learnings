# Changelog

All notable changes to GitAtlas will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-23

### Added
- **Issue #1** — Vite + React 19 + TypeScript (strict) + Tailwind CSS v4 project scaffold (`package.json`, `tsconfig.json`, `vite.config.ts`, `vercel.json`).
- **Issue #1** — Vitest + React Testing Library + `jsdom` + `@testing-library/jest-dom` TDD test harness.
- **Issue #1** — Minimal editorial learning palette CSS tokens in `src/index.css` and `Inter` + `JetBrains Mono` typography.
- **Issue #1** — GitHub Actions CI workflow running `pnpm install --frozen-lockfile`, `typecheck`, `test`, and `build` on `main`.
- **Issue #2** — Deterministic, immutable in-browser Git DAG engine (`src/engine/*`) modeling all 4 zones, branching, merges/conflicts, `rebase --onto`, interactive rebase, `cherry-pick`, `reflog`, `bisect`, `worktree`, remote sync presets, and semantic SVG DAG layout (179 passing tests).
