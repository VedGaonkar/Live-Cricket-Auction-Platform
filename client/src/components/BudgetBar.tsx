import { formatPoints, getBudgetHealth } from '../lib/format';

interface Props {
  remaining: number;
  starting: number;
  spent: number;
  compact?: boolean;
}

export function BudgetBar({ remaining, starting, spent, compact = false }: Props) {
  const health = getBudgetHealth(remaining, starting);

  return (
    <div className="w-full">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className={`font-semibold ${health.textClass}`}>
          {health.percentRemaining}% Remaining
        </span>
        {!compact && (
          <span className="text-slate-400 tabular-nums">
            Spent {formatPoints(spent)} / {formatPoints(starting)}
          </span>
        )}
      </div>
      <div className="h-2.5 w-full overflow-hidden bg-slate-800/90 border border-slate-700/60">
        <div
          className={`h-full transition-all duration-500 ${health.barClass}`}
          style={{ width: `${health.percentRemaining}%` }}
        />
      </div>
    </div>
  );
}
