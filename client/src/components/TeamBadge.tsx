import type { TeamSummary } from '../types';

interface Props {
  team: TeamSummary;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}

export function TeamBadge({ team, size = 'md' }: Props) {
  const dims =
    size === 'xs'
      ? 'h-6 w-6 text-[10px]'
      : size === 'sm'
      ? 'h-8 w-8 text-xs'
      : size === 'lg'
      ? 'h-16 w-16 text-xl'
      : 'h-11 w-11 text-sm';

  if (team.logoUrl) {
    return (
      <div
        className={`shrink-0 overflow-hidden border bg-[#0E131C] ${dims}`}
        style={{ borderColor: `${team.color}66` }}
      >
        <img src={team.logoUrl} alt={team.name} className="h-full w-full object-contain p-0.5" />
      </div>
    );
  }

  return (
    <div
      className={`shrink-0 flex items-center justify-center font-broadcast font-bold tracking-wider border ${dims}`}
      style={{
        backgroundColor: `${team.color}22`,
        borderColor: `${team.color}88`,
        color: team.color,
      }}
    >
      {team.shortCode}
    </div>
  );
}
