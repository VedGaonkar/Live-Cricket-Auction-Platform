import { Printer, X } from 'lucide-react';
import { formatPoints } from '../lib/format';
import type { TeamRecord, TournamentSettings } from '../types';
import { PlayerAvatar } from './PlayerAvatar';
import { TeamBadge } from './TeamBadge';

interface Props {
  team: TeamRecord;
  settings: TournamentSettings;
  onClose: () => void;
}

export function PrintSquadModal({ team, settings, onClose }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 overflow-y-auto">
      <div className="relative w-full max-w-4xl border border-[#D4AF37]/30 bg-[#0D121B] text-[#F8F6F0] shadow-2xl print:border-none print:bg-white print:text-black print:shadow-none">
        <div className="no-print flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div className="flex items-center gap-3">
            <TeamBadge team={team} size="sm" />
            <div>
              <h3 className="font-broadcast text-xl uppercase tracking-wider">{team.name} — Squad Report</h3>
              <p className="text-xs text-slate-400">Printable official franchise squad sheet</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#F3D578] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              Print Squad
            </button>
            <button
              type="button"
              onClick={onClose}
              className="border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5 print:border-gray-300">
            <div className="flex items-center gap-4">
              <TeamBadge team={team} size="lg" />
              <div>
                <div className="text-xs uppercase tracking-[0.2em] text-[#D4AF37] print:text-gray-600">
                  {settings.name}
                </div>
                <h2 className="font-broadcast text-3xl font-bold uppercase tracking-wide">
                  {team.name} ({team.shortCode})
                </h2>
                <p className="text-sm text-slate-300 print:text-gray-700">
                  Owner: <span className="font-semibold">{team.ownerName}</span>
                  {team.coOwnerName ? ` • Co-owner: ${team.coOwnerName}` : ''}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4 text-right">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 print:text-gray-600">
                  Initial Purse
                </div>
                <div className="font-broadcast text-2xl font-bold tabular-nums">
                  {formatPoints(team.startingBudget)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 print:text-gray-600">
                  Spent
                </div>
                <div className="font-broadcast text-2xl font-bold tabular-nums text-amber-300 print:text-black">
                  {formatPoints(team.amountSpent)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-400 print:text-gray-600">
                  Remaining
                </div>
                <div className="font-broadcast text-2xl font-bold tabular-nums text-emerald-400 print:text-black">
                  {formatPoints(team.remainingBudget)}
                </div>
              </div>
            </div>
          </div>

          <div>
            <h4 className="mb-3 font-broadcast text-lg uppercase tracking-wider text-[#D4AF37] print:text-black">
              Purchased Squad ({team.players.length} Players)
            </h4>
            {team.players.length === 0 ? (
              <div className="border border-slate-800 p-8 text-center text-sm text-slate-400 print:border-gray-300">
                No players purchased yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400 print:border-gray-300 print:text-gray-700">
                      <th className="py-2.5 pr-3">Sr#</th>
                      <th className="py-2.5 pr-3">Form</th>
                      <th className="py-2.5 pr-3">Player</th>
                      <th className="py-2.5 pr-3">Role</th>
                      <th className="py-2.5 pr-3">Fitness</th>
                      <th className="py-2.5 text-right">Price (Pts)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {team.players.map((p) => (
                      <tr
                        key={p.id}
                        className="border-b border-slate-800/70 print:border-gray-200"
                      >
                        <td className="py-2.5 pr-3 font-mono text-xs tabular-nums">#{p.serialNumber}</td>
                        <td className="py-2.5 pr-3 font-mono text-xs">{p.formNumber}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2.5">
                            <PlayerAvatar photoUrl={p.photoUrl} name={p.name} size="sm" className="no-print" />
                            <span className="font-semibold">{p.name}</span>
                          </div>
                        </td>
                        <td className="py-2.5 pr-3">{p.role}</td>
                        <td className="py-2.5 pr-3 text-slate-300 print:text-gray-700">{p.fitness}</td>
                        <td className="py-2.5 text-right font-broadcast text-lg font-bold tabular-nums text-[#F3D578] print:text-black">
                          {formatPoints(p.soldPrice)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
