import { Wifi, WifiOff } from 'lucide-react';

interface Props {
  connected: boolean;
  subtle?: boolean;
}

export function ConnectionBadge({ connected, subtle = false }: Props) {
  if (subtle && connected) {
    return (
      <div
        title="Live Real-Time Sync Connected"
        className="inline-flex items-center gap-1.5 rounded-sm border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-emerald-300"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        LIVE SYNC
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2 rounded-sm border px-3 py-1 text-xs font-semibold uppercase tracking-wider ${
        connected
          ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
          : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
      }`}
    >
      {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
      <span>{connected ? 'Connected' : 'Syncing...'}</span>
    </div>
  );
}
