import { Link } from 'react-router-dom';
import { MonitorPlay, ShieldCheck, Trophy, Users } from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { formatPoints } from '../lib/format';

export function HomePage() {
  const { snapshot, connected } = useAuctionSync();

  return (
    <div className="broadcast-grid-bg min-h-screen text-[#F8F6F0] flex flex-col justify-between">
      <div className="h-1 w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent" />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-6 py-12 space-y-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-block border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.28em] text-[#F3D578]">
              Live Broadcast Auction Suite
            </div>
            <h1 className="font-broadcast text-4xl md:text-6xl font-bold uppercase tracking-wide">
              {snapshot?.settings.name ?? 'Premier Local Cricket League 2026'}
            </h1>
            <p className="text-sm uppercase tracking-[0.22em] text-slate-400">
              {snapshot?.settings.subtitle ?? 'Official Live Player Auction'}
            </p>
          </div>
          <ConnectionBadge connected={connected} />
        </div>

        {snapshot && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border border-[#D4AF37]/25 bg-[#0D131D]/90 p-5">
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Registered Players
              </div>
              <div className="font-broadcast text-3xl font-bold tabular-nums">
                {snapshot.stats.totalPlayers}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Sold</div>
              <div className="font-broadcast text-3xl font-bold tabular-nums text-emerald-400">
                {snapshot.stats.soldCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">Remaining</div>
              <div className="font-broadcast text-3xl font-bold tabular-nums text-[#F3D578]">
                {snapshot.stats.eligibleInRoundCount}
              </div>
            </div>
            <div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400">
                Total Auction Spend
              </div>
              <div className="font-broadcast text-3xl font-bold tabular-nums">
                {formatPoints(snapshot.stats.totalAuctionAmount)}
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Link
            to="/display"
            className="group border border-[#D4AF37]/30 bg-[#0D131D] p-7 transition-all hover:border-[#D4AF37] gold-shimmer-border space-y-4"
          >
            <div className="flex h-12 w-12 items-center justify-center border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F3D578]">
              <MonitorPlay className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-[#D4AF37]">/display</div>
              <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide group-hover:text-[#F3D578]">
                Public Projector Display
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                16:9 widescreen broadcast screen with animated RNG, player reveals, and SOLD/UNSOLD graphics.
              </p>
            </div>
          </Link>

          <Link
            to="/teams"
            className="group border border-slate-800 bg-[#0D131D] p-7 transition-all hover:border-[#D4AF37] gold-shimmer-border space-y-4"
          >
            <div className="flex h-12 w-12 items-center justify-center border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-emerald-400">/teams</div>
              <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide group-hover:text-[#F3D578]">
                Live Team Dashboard
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Real-time 6-team purse tracking, squad rosters, budget comparison, and printable reports.
              </p>
            </div>
          </Link>

          <Link
            to="/admin"
            className="group border border-slate-800 bg-[#0D131D] p-7 transition-all hover:border-[#D4AF37] gold-shimmer-border space-y-4"
          >
            <div className="flex h-12 w-12 items-center justify-center border border-sky-500/40 bg-sky-500/10 text-sky-400">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs font-mono uppercase tracking-wider text-sky-400">/admin</div>
              <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide group-hover:text-[#F3D578]">
                Admin Auction Controller
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Secured control room for live bidding, player RNG, team management, imports, and backups.
              </p>
            </div>
          </Link>
        </div>
      </main>

      <footer className="border-t border-slate-900 px-6 py-4 text-center text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <Trophy className="h-3.5 w-3.5 text-[#D4AF37]" />
          Local Network Ready • Real-Time WebSocket Synchronization • Persistent SQLite Storage
        </span>
      </footer>
    </div>
  );
}
