import { CheckCircle2, Flag, RotateCcw, X } from 'lucide-react';
import { Badge, Button, Card } from '../../components';
import { describePuzzleGoal } from '../../lib/snapshot';
import type { PuzzleSharePayload } from '../../lib/snapshot';

export type PuzzleBannerProps = {
  puzzle: PuzzleSharePayload;
  solved: boolean;
  onReset: () => void;
  onExit: () => void;
};

export function PuzzleBanner({ puzzle, solved, onReset, onExit }: PuzzleBannerProps) {
  return (
    <Card tone={solved ? 'main' : 'cobalt'} padding="md" className="space-y-2.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={solved ? 'main' : 'cobalt'}>
              {solved ? (
                <>
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Solved
                </>
              ) : (
                <>
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  In Progress
                </>
              )}
            </Badge>
            <h2 className="text-sm font-semibold text-ink">{puzzle.title}</h2>
          </div>
          <p className="text-xs leading-relaxed text-slate">{puzzle.objective}</p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button variant="secondary" size="sm" onClick={onReset}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset Puzzle
          </Button>
          <Button variant="ghost" size="sm" onClick={onExit}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Puzzle
          </Button>
        </div>
      </div>

      <p className="rounded-lg border border-line bg-stone/50 px-3 py-1.5 text-xs text-slate">
        <span className="font-semibold text-ink">Goal:</span> {describePuzzleGoal(puzzle.goal)}
      </p>
    </Card>
  );
}
