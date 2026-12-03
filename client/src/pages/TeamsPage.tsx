import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  BarChart3,
  History,
  LayoutGrid,
  Printer,
  Shield,
  Users,
} from 'lucide-react';
import { BudgetBar } from '../components/BudgetBar';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { PlayerAvatar } from '../components/PlayerAvatar';
import { PrintSquadModal } from '../components/PrintSquadModal';
import { TeamBadge } from '../components/TeamBadge';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { formatPoints, getBudgetHealth } from '../lib/format';
import type { TeamRecord } from '../types';

type TeamsViewMode = 'overview' | 'squad' | 'comparison' | 'history';

export function TeamsPage() {
  const { snapshot, connected } = useAuctionSync();
  const [viewMode, setViewMode] = useState<TeamsViewMode>('overview');
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [printTeam, setPrintTeam] = useState<TeamRecord | null>(null);

  if (!snapshot) {
    return (
      <div className="broadcast-grid-bg flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D4AF37] border-t-transparent" />
      </div>
    );
  }

  const { settings, teams, transactions, stats } = snapshot;
  const activeTeam =
    teams.find((t) => t.id === selectedTeamId) ?? teams[0] ?? null;

  const openTeamDetail = (teamId: number) => {
    setSelectedTeamId(teamId);
    setViewMode('squad');
  };

  const salesHistory = transactions.filter((tr) => tr.type === 'SALE' || tr.type === 'CORRECTION');

  return (
    <div className="broadcast-grid-bg min-h-screen text-[#F8F6F0]">
      <div className="h-1 w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-75" />

      {/* Header */}
      <header className="border-b border-[#D4AF37]/20 bg-[#0A0E16]/95 px-6 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link
              to="/"
              className="border border-slate-700/80 bg-[#111824] p-2 text-slate-300 hover:border-[#D4AF37]/50 hover:text-[#F3D578]"
              title="Back to Portal"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-[0.28em] text-[#D4AF37]">
                {settings.name}
              </div>
              <h1 className="font-broadcast text-2xl md:text-3xl font-bold uppercase tracking-wider">
                Live Franchise Dashboard & Squads
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden md:flex items-center gap-5 border-r border-slate-800 pr-4 text-xs">
              <div>
                <span className="text-slate-400">Sold: </span>
                <span className="font-bold text-emerald-400 tabular-nums">
                  {stats.soldCount}/{stats.totalPlayers}
                </span>
              </div>
              <div>
                <span className="text-slate-400">Total Purse Spent: </span>
                <span className="font-bold text-[#F3D578] tabular-nums">
                  {formatPoints(stats.totalAuctionAmount)} / {formatPoints(stats.totalInitialBudget)}
                </span>
              </div>
            </div>
            <ConnectionBadge connected={connected} />
          </div>
        </div>

        {/* View Mode Tabs */}
        <div className="mx-auto mt-4 flex max-w-7xl flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode('overview')}
            className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
              viewMode === 'overview'
                ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                : 'border-slate-700/80 bg-[#101622] text-slate-300 hover:border-[#D4AF37]/50'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            All Teams Overview
          </button>
          <button
            type="button"
            onClick={() => {
              if (!selectedTeamId && teams[0]) setSelectedTeamId(teams[0].id);
              setViewMode('squad');
            }}
            className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
              viewMode === 'squad'
                ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                : 'border-slate-700/80 bg-[#101622] text-slate-300 hover:border-[#D4AF37]/50'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Individual Team Squad
          </button>
          <button
            type="button"
            onClick={() => setViewMode('comparison')}
            className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
              viewMode === 'comparison'
                ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                : 'border-slate-700/80 bg-[#101622] text-slate-300 hover:border-[#D4AF37]/50'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Budget Comparison
          </button>
          <button
            type="button"
            onClick={() => setViewMode('history')}
            className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer ${
              viewMode === 'history'
                ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                : 'border-slate-700/80 bg-[#101622] text-slate-300 hover:border-[#D4AF37]/50'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Player Purchase History
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {/* VIEW 1: ALL TEAMS OVERVIEW (3x2 grid on large screens) */}
        {viewMode === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {teams.map((team) => {
              const health = getBudgetHealth(team.remainingBudget, team.startingBudget);

              return (
                <div
                  key={team.id}
                  onClick={() => openTeamDetail(team.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') openTeamDetail(team.id);
                  }}
                  className="group flex flex-col justify-between border border-slate-800 bg-[#0D131D]/95 p-5 transition-all hover:border-[#D4AF37]/60 cursor-pointer gold-shimmer-border"
                >
                  <div>
                    {/* Top strip with team accent bar */}
                    <div
                      className="mb-4 h-1 w-full"
                      style={{ backgroundColor: team.color }}
                    />

                    <div className="mb-3 flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                        {team.shortCode} • Slot #{team.slotNumber}
                      </span>
                      <span
                        className={`shrink-0 border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${health.badgeClass}`}
                      >
                        {health.label}
                      </span>
                    </div>

                    <div className="flex items-start gap-3.5 min-w-0">
                      <TeamBadge team={team} size="md" />
                      <div className="min-w-0 flex-1">
                        <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide leading-tight group-hover:text-[#F3D578] transition-colors">
                          {team.name}
                        </h2>
                        <p className="mt-0.5 text-xs text-slate-400">
                          Owner: <span className="text-slate-200">{team.ownerName}</span>
                          {team.coOwnerName ? ` • Co: ${team.coOwnerName}` : ''}
                        </p>
                      </div>
                    </div>

                    {/* Budget numbers */}
                    <div className="mt-5 grid grid-cols-3 gap-2 border-y border-slate-800/90 py-3 text-center">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Starting
                        </div>
                        <div className="font-broadcast text-lg font-bold tabular-nums text-slate-200">
                          {formatPoints(team.startingBudget)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Spent
                        </div>
                        <div className="font-broadcast text-lg font-bold tabular-nums text-amber-300">
                          {formatPoints(team.amountSpent)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">
                          Remaining
                        </div>
                        <div className={`font-broadcast text-lg font-bold tabular-nums ${health.textClass}`}>
                          {formatPoints(team.remainingBudget)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4">
                      <BudgetBar
                        remaining={team.remainingBudget}
                        starting={team.startingBudget}
                        spent={team.amountSpent}
                        compact
                      />
                    </div>

                    {/* Purchased Players Mini-Roster */}
                    <div className="mt-5">
                      <div className="mb-2 flex items-center justify-between text-xs uppercase tracking-wider">
                        <span className="font-semibold text-slate-300">
                          Squad ({team.players.length} Purchased)
                        </span>
                        <span className="text-[11px] text-[#D4AF37] group-hover:underline">
                          Inspect Squad →
                        </span>
                      </div>
                      {team.players.length === 0 ? (
                        <div className="border border-dashed border-slate-800 py-4 text-center text-xs text-slate-500">
                          No players acquired yet
                        </div>
                      ) : (
                        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                          {team.players.map((p) => (
                            <div
                              key={p.id}
                              className="flex items-center justify-between gap-2 bg-[#121926]/80 px-2.5 py-1.5 text-xs border border-slate-800/60"
                            >
                              <div className="min-w-0">
                                <span className="font-medium text-slate-100">{p.name}</span>{' '}
                                <span className="text-[11px] text-slate-400">• {p.role}</span>
                              </div>
                              <span className="shrink-0 font-broadcast text-sm font-bold tabular-nums text-[#F3D578]">
                                {formatPoints(p.soldPrice)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* VIEW 2: INDIVIDUAL TEAM SQUAD */}
        {viewMode === 'squad' && activeTeam && (
          <div className="space-y-6">
            {/* Franchise Selector Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {teams.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTeamId(t.id)}
                  className={`flex items-center gap-2.5 border p-2.5 text-left cursor-pointer transition-colors ${
                    t.id === activeTeam.id
                      ? 'border-[#D4AF37] bg-[#161E2C]'
                      : 'border-slate-800 bg-[#0D131D] hover:border-slate-600'
                  }`}
                >
                  <TeamBadge team={t} size="sm" />
                  <div className="min-w-0">
                    <div className="truncate font-broadcast text-sm font-bold uppercase">
                      {t.name}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {t.players.length}P • {formatPoints(t.remainingBudget)}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Selected Team Header */}
            <div className="border border-[#D4AF37]/30 bg-[#0D131D] p-6 gold-shimmer-border">
              <div className="flex flex-wrap items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <TeamBadge team={activeTeam} size="lg" />
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="font-broadcast text-3xl md:text-4xl font-bold uppercase tracking-wide">
                        {activeTeam.name}
                      </h2>
                      <span
                        className="border px-2 py-0.5 text-xs font-bold uppercase"
                        style={{
                          borderColor: `${activeTeam.color}66`,
                          color: activeTeam.color,
                        }}
                      >
                        {activeTeam.shortCode}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 mt-0.5">
                      Owner: <span className="font-semibold text-white">{activeTeam.ownerName}</span>
                      {activeTeam.coOwnerName
                        ? ` • Co-owner: ${activeTeam.coOwnerName}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <div className="text-right">
                    <div className="text-[11px] uppercase tracking-wider text-slate-400">
                      Remaining Purse
                    </div>
                    <div className="font-broadcast text-3xl font-bold tabular-nums text-emerald-400">
                      {formatPoints(activeTeam.remainingBudget)} PTS
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintTeam(activeTeam)}
                    className="inline-flex items-center gap-2 border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-[#F3D578] hover:bg-[#D4AF37] hover:text-black cursor-pointer"
                  >
                    <Printer className="h-4 w-4" />
                    Printable Report
                  </button>
                </div>
              </div>

              <div className="mt-5">
                <BudgetBar
                  remaining={activeTeam.remainingBudget}
                  starting={activeTeam.startingBudget}
                  spent={activeTeam.amountSpent}
                />
              </div>
            </div>

            {/* Detailed Squad Cards */}
            {activeTeam.players.length === 0 ? (
              <div className="border border-slate-800 bg-[#0D131D] p-12 text-center text-slate-400">
                <Shield className="mx-auto mb-3 h-10 w-10 text-slate-600" />
                <p className="font-broadcast text-xl uppercase tracking-wider">
                  No Players Purchased Yet
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {activeTeam.players.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-4 border border-slate-800 bg-[#0D131D] p-4"
                  >
                    <PlayerAvatar photoUrl={p.photoUrl} name={p.name} size="lg" />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-[#D4AF37]">
                          #{p.serialNumber} • {p.formNumber}
                        </span>
                        <span className="font-broadcast text-xl font-bold tabular-nums text-[#F3D578]">
                          {formatPoints(p.soldPrice)} pts
                        </span>
                      </div>
                      <h3 className="truncate font-broadcast text-2xl font-bold uppercase">
                        {p.name}
                      </h3>
                      <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                        {p.role}
                      </div>
                      <div className="text-xs text-slate-400">
                        Fitness: <span className="text-slate-200">{p.fitness}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW 3: BUDGET COMPARISON */}
        {viewMode === 'comparison' && (
          <div className="space-y-6">
            <div className="border border-[#D4AF37]/25 bg-[#0D131D] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wider">
                    Franchise Purse Comparison
                  </h2>
                  <p className="text-xs text-slate-400">
                    Total Combined Purse: {formatPoints(stats.totalInitialBudget)} pts • Spent:{' '}
                    {formatPoints(stats.totalAuctionAmount)} pts • Available:{' '}
                    {formatPoints(stats.totalRemainingBudget)} pts
                  </p>
                </div>
              </div>

              <div className="space-y-5">
                {teams.map((team) => {
                  const health = getBudgetHealth(team.remainingBudget, team.startingBudget);
                  const spentPct = Math.round(
                    (team.amountSpent / Math.max(1, team.startingBudget)) * 100
                  );
                  return (
                    <div key={team.id} className="space-y-2 border-b border-slate-800/70 pb-4 last:border-none">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <TeamBadge team={team} size="sm" />
                          <div>
                            <div className="font-broadcast text-xl font-bold uppercase">
                              {team.name}
                            </div>
                            <div className="text-xs text-slate-400">
                              {team.players.length} players • {spentPct}% purse utilized
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-6 text-right">
                          <div>
                            <div className="text-[10px] uppercase text-slate-400">Spent</div>
                            <div className="font-broadcast text-xl font-bold tabular-nums text-amber-300">
                              {formatPoints(team.amountSpent)}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] uppercase text-slate-400">Remaining</div>
                            <div className={`font-broadcast text-xl font-bold tabular-nums ${health.textClass}`}>
                              {formatPoints(team.remainingBudget)}
                            </div>
                          </div>
                        </div>
                      </div>
                      <BudgetBar
                        remaining={team.remainingBudget}
                        starting={team.startingBudget}
                        spent={team.amountSpent}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* VIEW 4: PLAYER PURCHASE HISTORY */}
        {viewMode === 'history' && (
          <div className="border border-[#D4AF37]/25 bg-[#0D131D] p-6">
            <h2 className="mb-4 font-broadcast text-2xl font-bold uppercase tracking-wider">
              Live Player Purchase History
            </h2>
            {salesHistory.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-400">
                No completed player purchases yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
                      <th className="py-3 pr-4">Sr#</th>
                      <th className="py-3 pr-4">Player</th>
                      <th className="py-3 pr-4">Role</th>
                      <th className="py-3 pr-4">Team</th>
                      <th className="py-3 pr-4">Type</th>
                      <th className="py-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {salesHistory.map((tr) => (
                      <tr
                        key={tr.id}
                        className={`border-b border-slate-800/70 ${
                          tr.isUndone ? 'opacity-45 line-through' : ''
                        }`}
                      >
                        <td className="py-3 pr-4 font-mono text-xs text-[#D4AF37]">
                          #{tr.player.serialNumber}
                        </td>
                        <td className="py-3 pr-4 font-semibold">{tr.player.name}</td>
                        <td className="py-3 pr-4 text-slate-300">{tr.player.role}</td>
                        <td className="py-3 pr-4">
                          {tr.team ? (
                            <div className="flex items-center gap-2">
                              <TeamBadge team={tr.team} size="xs" />
                              <span>{tr.team.name}</span>
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs uppercase">
                          <span className="border border-slate-700 px-2 py-0.5 text-[10px]">
                            {tr.type}
                          </span>
                        </td>
                        <td className="py-3 text-right font-broadcast text-lg font-bold tabular-nums text-[#F3D578]">
                          {formatPoints(tr.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {printTeam && (
        <PrintSquadModal
          team={printTeam}
          settings={settings}
          onClose={() => setPrintTeam(null)}
        />
      )}
    </div>
  );
}
