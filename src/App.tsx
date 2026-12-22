import { GitBranch } from 'lucide-react';

export default function App() {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-git-main-soft text-git-main">
              <GitBranch className="h-4 w-4" aria-hidden="true" />
            </span>
            <h1 className="text-base font-semibold tracking-tight text-ink">
              GitAtlas
            </h1>
          </div>
          <span className="rounded-full border border-line bg-stone px-2.5 py-0.5 font-mono text-xs text-slate">
            v0.0.1
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16">
        <section className="max-w-2xl space-y-4">
          <p className="font-mono text-xs uppercase tracking-wider text-git-main">
            Visual Git Lab
          </p>
          <p className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
            Understand Git by watching every commit move.
          </p>
          <p className="text-base leading-relaxed text-slate">
            Scaffold ready. The in-browser Git DAG engine, interactive SVG
            graph, 4-Zone board, guided curriculum, multi-developer Story Mode,
            and Branching Strategies comparator are next.
          </p>
        </section>
      </main>
    </div>
  );
}
