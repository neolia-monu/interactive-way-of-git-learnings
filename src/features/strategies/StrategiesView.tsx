import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Columns2,
  Compass,
  GitBranchPlus,
  RotateCcw,
  Tag,
} from 'lucide-react';
import {
  DECISION_QUIZ_QUESTIONS,
  STRATEGY_LIST,
  getStrategyById,
  recommendStrategy,
  simulateStrategyAction,
} from '../../data/strategies';
import type {
  QuizAnswers,
  StrategyAction,
  StrategyId,
  StrategySimulationState,
} from '../../data/strategies';
import { SwimlaneDiagram } from './SwimlaneDiagram';

function createInitialSimulations(): Record<StrategyId, StrategySimulationState> {
  return {
    'trunk-based': getStrategyById('trunk-based').createInitialState(),
    'github-flow': getStrategyById('github-flow').createInitialState(),
    'release-trains': getStrategyById('release-trains').createInitialState(),
    gitflow: getStrategyById('gitflow').createInitialState(),
  };
}

const MATRIX_ROWS: Array<{
  label: string;
  accessor: (id: StrategyId) => string;
}> = [
  { label: 'Branch Lifetime', accessor: (id) => getStrategyById(id).comparison.branchLifetime },
  { label: 'Merge Cadence', accessor: (id) => getStrategyById(id).comparison.mergeCadence },
  { label: 'Release Mechanism', accessor: (id) => getStrategyById(id).comparison.releaseMechanism },
  { label: 'Hotfix Rule', accessor: (id) => getStrategyById(id).comparison.hotfixRule },
  { label: 'Used By', accessor: (id) => getStrategyById(id).comparison.usedBy },
  { label: 'Best For', accessor: (id) => getStrategyById(id).comparison.bestFor },
  { label: 'Watch Out For', accessor: (id) => getStrategyById(id).comparison.watchOutFor },
];

export function StrategiesView() {
  const [activeId, setActiveId] = useState<StrategyId>('trunk-based');
  const [compareMode, setCompareMode] = useState(false);
  const [leftId, setLeftId] = useState<StrategyId>('trunk-based');
  const [rightId, setRightId] = useState<StrategyId>('release-trains');
  const [simulations, setSimulations] = useState<Record<StrategyId, StrategySimulationState>>(
    createInitialSimulations,
  );
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswers>({
    deployCadence: 'continuous',
    teamSize: 'mid',
    multiVersionSupport: 'single',
  });

  const activeStrategy = getStrategyById(activeId);
  const recommendation = recommendStrategy(quizAnswers);
  const recommendedStrategy = getStrategyById(recommendation.strategyId);
  const runnerUpStrategy = getStrategyById(recommendation.runnerUpId);

  const runAction = (action: StrategyAction) => {
    setSimulations((prev) => {
      if (compareMode) {
        const nextLeft = simulateStrategyAction(prev[leftId], action);
        const nextRight =
          rightId === leftId ? nextLeft : simulateStrategyAction(prev[rightId], action);
        return {
          ...prev,
          [leftId]: nextLeft,
          [rightId]: nextRight,
        };
      }

      return {
        ...prev,
        [activeId]: simulateStrategyAction(prev[activeId], action),
      };
    });
  };

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 text-ink sm:px-6">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-line pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-git-main">
            Visual Branching Lab
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            Branching Strategies
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate">
            Simulate real production events — features, P0 hotfixes, and release cuts — across the
            four branching models used by startups, SaaS teams, and Big Tech.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCompareMode((prev) => !prev)}
          aria-pressed={compareMode}
          className={`inline-flex shrink-0 items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
            compareMode
              ? 'border-git-main bg-git-main-soft text-git-main'
              : 'border-line bg-surface text-ink hover:bg-stone'
          }`}
        >
          <Columns2 className="h-4 w-4" aria-hidden="true" />
          {compareMode ? 'Exit Compare Mode' : 'Compare Side-by-Side'}
        </button>
      </header>

      {/* Strategy selector tabs (single mode) OR side-by-side selectors */}
      <section className="space-y-4">
        {!compareMode ? (
          <div
            role="tablist"
            aria-label="Branching strategies"
            className="flex flex-wrap gap-2"
          >
            {STRATEGY_LIST.map((strategy) => {
              const selected = strategy.id === activeId;
              return (
                <button
                  key={strategy.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveId(strategy.id)}
                  className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-slate hover:bg-stone hover:text-ink'
                  }`}
                >
                  {strategy.shortName}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-line bg-stone p-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-slate">
              Left strategy
              <select
                aria-label="Left strategy"
                value={leftId}
                onChange={(e) => setLeftId(e.target.value as StrategyId)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink"
              >
                {STRATEGY_LIST.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-slate">
              Right strategy
              <select
                aria-label="Right strategy"
                value={rightId}
                onChange={(e) => setRightId(e.target.value as StrategyId)}
                className="rounded-lg border border-line bg-surface px-3 py-2 text-sm font-medium text-ink"
              >
                {STRATEGY_LIST.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Simulation controls bar */}
        <div
          role="toolbar"
          aria-label="Strategy simulation controls"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-canvas px-4 py-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runAction('ship_feature')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-git-cobalt/30 bg-git-cobalt-soft px-3 py-1.5 text-sm font-medium text-git-cobalt hover:bg-git-cobalt/15 transition-colors cursor-pointer"
            >
              <GitBranchPlus className="h-4 w-4" aria-hidden="true" />
              Ship Feature
            </button>
            <button
              type="button"
              onClick={() => runAction('hotfix')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-git-danger/30 bg-git-danger-soft px-3 py-1.5 text-sm font-medium text-git-danger hover:bg-git-danger/15 transition-colors cursor-pointer"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              P0 Production Hotfix
            </button>
            <button
              type="button"
              onClick={() => runAction('cut_release')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-git-plum/30 bg-git-plum-soft px-3 py-1.5 text-sm font-medium text-git-plum hover:bg-git-plum/15 transition-colors cursor-pointer"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
              Cut Release
            </button>
          </div>

          <button
            type="button"
            onClick={() => runAction('reset')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-slate hover:bg-stone hover:text-ink transition-colors cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        {/* Live Swimlane Visualizer(s) */}
        {!compareMode ? (
          <div className="space-y-4">
            <SwimlaneDiagram strategy={activeStrategy} state={simulations[activeId]} />

            {/* Authentic rules, pros/cons, and Big-Tech context */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface p-5 lg:col-span-2">
                <h2 className="text-base font-semibold text-ink">
                  {activeStrategy.name} — How It Works
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate">
                  {activeStrategy.summary}
                </p>

                <ul className="mt-4 space-y-2">
                  {activeStrategy.rules.map((rule) => (
                    <li key={rule} className="flex items-start gap-2 text-sm text-ink">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-git-main"
                        aria-hidden="true"
                      />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 rounded-lg border border-line bg-stone px-4 py-3 text-xs leading-relaxed text-slate">
                  <span className="font-semibold text-ink">Industry context: </span>
                  {activeStrategy.bigTechNote}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-line bg-surface p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-git-main">
                    Strengths
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate">
                    {activeStrategy.pros.map((pro) => (
                      <li key={pro}>• {pro}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-line bg-surface p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-git-danger">
                    Watch Out For
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-slate">
                    {activeStrategy.cons.map((con) => (
                      <li key={con}>• {con}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <SwimlaneDiagram
              strategy={getStrategyById(leftId)}
              state={simulations[leftId]}
              compact
            />
            <SwimlaneDiagram
              strategy={getStrategyById(rightId)}
              state={simulations[rightId]}
              compact
            />
          </div>
        )}
      </section>

      {/* Comparison Matrix Table */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="h-4 w-4 text-slate" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-ink">Comparison Matrix</h2>
        </div>

        <div className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table
            aria-label="Strategy comparison matrix"
            className="w-full min-w-[720px] border-collapse text-left text-sm"
          >
            <thead>
              <tr className="border-b border-line bg-canvas">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted">
                  Dimension
                </th>
                {STRATEGY_LIST.map((strategy) => (
                  <th
                    key={strategy.id}
                    className={`px-4 py-3 text-xs font-semibold text-ink ${
                      !compareMode && strategy.id === activeId ? 'bg-git-main-soft/60' : ''
                    }`}
                  >
                    {strategy.shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {MATRIX_ROWS.map((row) => (
                <tr key={row.label} className="align-top">
                  <th
                    scope="row"
                    className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-slate"
                  >
                    {row.label}
                  </th>
                  {STRATEGY_LIST.map((strategy) => (
                    <td
                      key={strategy.id}
                      className={`px-4 py-3 text-xs leading-relaxed text-ink ${
                        !compareMode && strategy.id === activeId ? 'bg-git-main-soft/40' : ''
                      }`}
                    >
                      {row.accessor(strategy.id)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Decision Guide Quiz */}
      <section
        role="region"
        aria-label="Which Strategy Fits Your Team?"
        className="rounded-xl border border-line bg-surface p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
          <div className="flex items-start gap-2.5">
            <Compass className="mt-0.5 h-5 w-5 text-git-main" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-ink">
                Which Strategy Fits Your Team?
              </h2>
              <p className="mt-0.5 text-sm text-slate">
                Answer 3 quick questions about how you ship to get a pragmatic recommendation.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {DECISION_QUIZ_QUESTIONS.map((question, qIndex) => (
              <fieldset key={question.id} className="space-y-2">
                <legend className="text-sm font-semibold text-ink">
                  {qIndex + 1}. {question.prompt}
                </legend>
                <p className="text-xs text-muted">{question.description}</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {question.options.map((option) => {
                    const selected = quizAnswers[question.id] === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() =>
                          setQuizAnswers((prev) => ({
                            ...prev,
                            [question.id]: option.value,
                          }))
                        }
                        className={`rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-git-main bg-git-main-soft text-ink'
                            : 'border-line bg-canvas text-slate hover:border-muted/50 hover:text-ink'
                        }`}
                      >
                        <div className="text-xs font-semibold">{option.label}</div>
                        <div className="mt-0.5 text-[11px] text-muted">{option.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div
            data-testid="quiz-recommendation"
            className="flex flex-col justify-between rounded-xl border border-git-main/25 bg-canvas p-5"
          >
            <div>
              <span className="inline-block rounded-full border border-git-main/30 bg-git-main-soft px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-git-main">
                {recommendation.confidence}
              </span>
              <h3 className="mt-3 text-xl font-semibold text-ink">
                {recommendedStrategy.name}
              </h3>
              <p className="mt-1 text-xs font-medium text-git-main">
                {recommendedStrategy.tagline}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate">
                {recommendation.reason}
              </p>
              <div className="mt-4 rounded-lg border border-line bg-surface p-3 text-xs text-slate">
                <span className="font-semibold text-ink">Key trade-off: </span>
                {recommendation.tradeOff}
              </div>
              <p className="mt-3 text-xs text-muted">
                Runner-up:{' '}
                <span className="font-medium text-slate">{runnerUpStrategy.name}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setCompareMode(false);
                setActiveId(recommendedStrategy.id);
              }}
              className="mt-5 w-full rounded-lg bg-ink px-4 py-2 text-sm font-medium text-surface hover:bg-ink/90 transition-colors cursor-pointer"
            >
              Simulate {recommendedStrategy.shortName}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
