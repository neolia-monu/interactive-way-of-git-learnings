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
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8 text-[#18181B] sm:px-6">
      {/* Header */}
      <header className="flex flex-col gap-4 border-b border-[#E4E4E7] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="font-mono text-xs font-medium uppercase tracking-widest text-[#2D6A4F]">
            Visual Branching Lab
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#18181B]">
            Branching Strategies
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52525B]">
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
              ? 'border-[#2D6A4F] bg-[#ECFDF5] text-[#2D6A4F]'
              : 'border-[#E4E4E7] bg-white text-[#18181B] hover:bg-[#F3F1EC]'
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
                      ? 'border-[#18181B] bg-[#18181B] text-white'
                      : 'border-[#E4E4E7] bg-white text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#18181B]'
                  }`}
                >
                  {strategy.shortName}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E4E4E7] bg-[#F3F1EC] p-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs font-medium text-[#52525B]">
              Left strategy
              <select
                aria-label="Left strategy"
                value={leftId}
                onChange={(e) => setLeftId(e.target.value as StrategyId)}
                className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-sm font-medium text-[#18181B]"
              >
                {STRATEGY_LIST.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-medium text-[#52525B]">
              Right strategy
              <select
                aria-label="Right strategy"
                value={rightId}
                onChange={(e) => setRightId(e.target.value as StrategyId)}
                className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-sm font-medium text-[#18181B]"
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
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E4E4E7] bg-[#FAF9F6] px-4 py-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runAction('ship_feature')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/30 bg-[#EFF6FF] px-3 py-1.5 text-sm font-medium text-[#2563EB] hover:bg-[#DBEAFE] transition-colors cursor-pointer"
            >
              <GitBranchPlus className="h-4 w-4" aria-hidden="true" />
              Ship Feature
            </button>
            <button
              type="button"
              onClick={() => runAction('hotfix')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C2410C]/30 bg-[#FEF2F2] px-3 py-1.5 text-sm font-medium text-[#C2410C] hover:bg-[#FEE2E2] transition-colors cursor-pointer"
            >
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              P0 Production Hotfix
            </button>
            <button
              type="button"
              onClick={() => runAction('cut_release')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#7C3AED]/30 bg-[#F5F3FF] px-3 py-1.5 text-sm font-medium text-[#7C3AED] hover:bg-[#EDE9FE] transition-colors cursor-pointer"
            >
              <Tag className="h-4 w-4" aria-hidden="true" />
              Cut Release
            </button>
          </div>

          <button
            type="button"
            onClick={() => runAction('reset')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-sm font-medium text-[#52525B] hover:bg-[#F3F1EC] hover:text-[#18181B] transition-colors cursor-pointer"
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
              <div className="rounded-xl border border-[#E4E4E7] bg-white p-5 lg:col-span-2">
                <h2 className="text-base font-semibold text-[#18181B]">
                  {activeStrategy.name} — How It Works
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#52525B]">
                  {activeStrategy.summary}
                </p>

                <ul className="mt-4 space-y-2">
                  {activeStrategy.rules.map((rule) => (
                    <li key={rule} className="flex items-start gap-2 text-sm text-[#18181B]">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#2D6A4F]"
                        aria-hidden="true"
                      />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 rounded-lg border border-[#E4E4E7] bg-[#F3F1EC] px-4 py-3 text-xs leading-relaxed text-[#52525B]">
                  <span className="font-semibold text-[#18181B]">Industry context: </span>
                  {activeStrategy.bigTechNote}
                </div>
              </div>

              <div className="space-y-4">
                <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2D6A4F]">
                    Strengths
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#52525B]">
                    {activeStrategy.pros.map((pro) => (
                      <li key={pro}>• {pro}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#E4E4E7] bg-white p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#C2410C]">
                    Watch Out For
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm text-[#52525B]">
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
          <ArrowRightLeft className="h-4 w-4 text-[#52525B]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#18181B]">Comparison Matrix</h2>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#E4E4E7] bg-white">
          <table
            aria-label="Strategy comparison matrix"
            className="w-full min-w-[720px] border-collapse text-left text-sm"
          >
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAF9F6]">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#71717A]">
                  Dimension
                </th>
                {STRATEGY_LIST.map((strategy) => (
                  <th
                    key={strategy.id}
                    className={`px-4 py-3 text-xs font-semibold text-[#18181B] ${
                      !compareMode && strategy.id === activeId ? 'bg-[#ECFDF5]/60' : ''
                    }`}
                  >
                    {strategy.shortName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E4E7]">
              {MATRIX_ROWS.map((row) => (
                <tr key={row.label} className="align-top">
                  <th
                    scope="row"
                    className="whitespace-nowrap px-4 py-3 text-xs font-semibold text-[#52525B]"
                  >
                    {row.label}
                  </th>
                  {STRATEGY_LIST.map((strategy) => (
                    <td
                      key={strategy.id}
                      className={`px-4 py-3 text-xs leading-relaxed text-[#18181B] ${
                        !compareMode && strategy.id === activeId ? 'bg-[#ECFDF5]/40' : ''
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
        className="rounded-xl border border-[#E4E4E7] bg-white p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E4E4E7] pb-4">
          <div className="flex items-start gap-2.5">
            <Compass className="mt-0.5 h-5 w-5 text-[#2D6A4F]" aria-hidden="true" />
            <div>
              <h2 className="text-lg font-semibold text-[#18181B]">
                Which Strategy Fits Your Team?
              </h2>
              <p className="mt-0.5 text-sm text-[#52525B]">
                Answer 3 quick questions about how you ship to get a pragmatic recommendation.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-5 lg:col-span-2">
            {DECISION_QUIZ_QUESTIONS.map((question, qIndex) => (
              <fieldset key={question.id} className="space-y-2">
                <legend className="text-sm font-semibold text-[#18181B]">
                  {qIndex + 1}. {question.prompt}
                </legend>
                <p className="text-xs text-[#71717A]">{question.description}</p>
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
                            ? 'border-[#2D6A4F] bg-[#ECFDF5] text-[#18181B]'
                            : 'border-[#E4E4E7] bg-[#FAF9F6] text-[#52525B] hover:border-[#71717A]/50 hover:text-[#18181B]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{option.label}</div>
                        <div className="mt-0.5 text-[11px] text-[#71717A]">{option.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div
            data-testid="quiz-recommendation"
            className="flex flex-col justify-between rounded-xl border border-[#2D6A4F]/25 bg-[#FAF9F6] p-5"
          >
            <div>
              <span className="inline-block rounded-full border border-[#2D6A4F]/30 bg-[#ECFDF5] px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#2D6A4F]">
                {recommendation.confidence}
              </span>
              <h3 className="mt-3 text-xl font-semibold text-[#18181B]">
                {recommendedStrategy.name}
              </h3>
              <p className="mt-1 text-xs font-medium text-[#2D6A4F]">
                {recommendedStrategy.tagline}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
                {recommendation.reason}
              </p>
              <div className="mt-4 rounded-lg border border-[#E4E4E7] bg-white p-3 text-xs text-[#52525B]">
                <span className="font-semibold text-[#18181B]">Key trade-off: </span>
                {recommendation.tradeOff}
              </div>
              <p className="mt-3 text-xs text-[#71717A]">
                Runner-up:{' '}
                <span className="font-medium text-[#52525B]">{runnerUpStrategy.name}</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setCompareMode(false);
                setActiveId(recommendedStrategy.id);
              }}
              className="mt-5 w-full rounded-lg bg-[#18181B] px-4 py-2 text-sm font-medium text-white hover:bg-[#27272A] transition-colors cursor-pointer"
            >
              Simulate {recommendedStrategy.shortName}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
