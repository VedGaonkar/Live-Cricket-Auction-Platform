export function formatPoints(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '0';
  return new Intl.NumberFormat('en-IN').format(Math.trunc(value));
}

export function getBudgetHealth(remaining: number, starting: number): {
  level: 'green' | 'amber' | 'red';
  label: string;
  barClass: string;
  textClass: string;
  badgeClass: string;
  percentRemaining: number;
} {
  const safeStart = starting > 0 ? starting : 8000;
  const pct = Math.max(0, Math.min(100, Math.round((remaining / safeStart) * 100)));

  if (pct > 50) {
    return {
      level: 'green',
      label: 'Healthy Budget',
      barClass: 'bg-emerald-500',
      textClass: 'text-emerald-400',
      badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      percentRemaining: pct,
    };
  }
  if (pct >= 20) {
    return {
      level: 'amber',
      label: 'Moderate Budget',
      barClass: 'bg-amber-400',
      textClass: 'text-amber-300',
      badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      percentRemaining: pct,
    };
  }
  return {
    level: 'red',
    label: 'Low Budget',
    barClass: 'bg-rose-500',
    textClass: 'text-rose-400',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    percentRemaining: pct,
  };
}
