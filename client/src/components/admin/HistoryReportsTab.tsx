import { useEffect, useState, type FormEvent } from 'react';
import {
  ArchiveRestore,
  Award,
  Download,
  Edit3,
  FileSpreadsheet,
  HardDriveDownload,
  History,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { TeamBadge } from '../TeamBadge';
import { apiGet, apiPost, apiUpload } from '../../lib/api';
import { formatPoints } from '../../lib/format';
import type { AuctionSnapshot, PlayerRecord } from '../../types';

interface BackupMeta {
  filename: string;
  createdAt: string;
  sizeBytes: number;
  type: 'auto' | 'manual';
  playerCount?: number;
  soldCount?: number;
}

interface Props {
  snapshot: AuctionSnapshot;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function HistoryReportsTab({ snapshot, onNotify }: Props) {
  const { transactions, drawHistory, stats, players, teams } = snapshot;
  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [correctingPlayer, setCorrectingPlayer] = useState<PlayerRecord | null>(null);
  const [newTeamId, setNewTeamId] = useState<string>('');
  const [newAmount, setNewAmount] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const loadBackups = async () => {
    try {
      const list = await apiGet<BackupMeta[]>('/api/reports/backups');
      setBackups(list);
    } catch {
      // Ignore transient load errors
    }
  };

  useEffect(() => {
    void loadBackups();
  }, [transactions.length]);

  const soldPlayers = players.filter((p) => p.status === 'SOLD');

  const openCorrection = (p: PlayerRecord) => {
    setCorrectingPlayer(p);
    setNewTeamId(String(p.teamId ?? teams[0]?.id ?? ''));
    setNewAmount(String(p.soldPrice ?? 0));
  };

  const handleCorrectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!correctingPlayer) return;
    setBusy(true);
    try {
      await apiPost('/api/auction/correct-sale', {
        playerId: correctingPlayer.id,
        newTeamId: Number(newTeamId),
        newAmount: Number(newAmount),
      });
      onNotify('success', `Corrected sale for ${correctingPlayer.name}`);
      setCorrectingPlayer(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Correction failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUndoTx = async (txId: number) => {
    if (!window.confirm('Undo this sale and restore the team budget?')) return;
    try {
      await apiPost('/api/auction/undo', { transactionId: txId });
      onNotify('success', 'Sale undone and budget restored');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Undo failed');
    }
  };

  const handleCreateBackup = async () => {
    try {
      await apiPost('/api/reports/backups', {});
      await loadBackups();
      onNotify('success', 'Manual database snapshot saved');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Backup failed');
    }
  };

  const handleRestoreBackup = async (filename: string) => {
    if (
      !window.confirm(
        `Restore entire auction state from "${filename}"? Current unsaved progress since that snapshot will be replaced.`
      )
    ) {
      return;
    }
    try {
      await apiPost(`/api/reports/backups/${encodeURIComponent(filename)}/restore`, {});
      onNotify('success', `Restored from ${filename}`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Restore failed');
    }
  };

  const handleUploadRestore = async (file: File | undefined) => {
    if (!file) return;
    if (!window.confirm(`Restore entire auction from uploaded file "${file.name}"?`)) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiUpload('/api/reports/backups/upload-restore', fd);
      onNotify('success', 'Auction state restored from uploaded backup');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Upload restore failed');
    }
  };

  return (
    <div className="space-y-6">
      {/* Export Downloads */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#D4AF37]/25 bg-[#0D131D] p-5">
        <div>
          <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide">
            Official Reports & Exports
          </h2>
          <p className="text-xs text-slate-400">
            Download complete auction results, sold/unsold lists, team budgets, and transaction logs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/api/reports/export/excel"
            className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#F3D578]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download Excel (.xlsx)
          </a>
          <a
            href="/api/reports/export/csv"
            className="inline-flex items-center gap-2 border border-slate-700 bg-[#121926] px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#D4AF37]"
          >
            <Download className="h-4 w-4" />
            Download CSV
          </a>
        </div>
      </div>

      {/* Highest Bid Leaderboard + Sold Corrections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Award className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
              Highest Bid Leaderboard
            </h3>
          </div>
          {stats.highestBidLeaderboard.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No players sold yet.</p>
          ) : (
            <div className="space-y-2">
              {stats.highestBidLeaderboard.map((p, idx) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between border border-slate-800/80 bg-[#090D14] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-[#D4AF37] w-5">#{idx + 1}</span>
                    <div>
                      <div className="font-semibold text-white">{p.name}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.role} • {p.team?.name}
                      </div>
                    </div>
                  </div>
                  <div className="font-broadcast text-lg font-bold tabular-nums text-[#F3D578]">
                    {formatPoints(p.soldPrice)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sold Players Correction Panel */}
        <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
            <Edit3 className="h-4 w-4 text-sky-400" />
            <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
              Correct Assigned Team or Sold Price
            </h3>
          </div>
          {soldPlayers.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-400">No sold players to adjust.</p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {soldPlayers.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 border border-slate-800/80 bg-[#090D14] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {p.team && <TeamBadge team={p.team} size="xs" />}
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">
                        #{p.serialNumber} {p.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {p.team?.name} • {formatPoints(p.soldPrice)} pts
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCorrection(p)}
                    className="shrink-0 border border-slate-700 bg-[#121926] px-2.5 py-1 text-[11px] font-bold uppercase text-sky-300 hover:border-sky-400 cursor-pointer"
                  >
                    Correct
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transaction History */}
      <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[#D4AF37]" />
            <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
              Complete Auction Transaction History
            </h3>
          </div>
          <span className="text-xs text-slate-400">{transactions.length} records</span>
        </div>

        {transactions.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-400">No transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                  <th className="py-2 pr-3">ID</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Player</th>
                  <th className="py-2 pr-3">Team</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Note</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tr) => (
                  <tr
                    key={tr.id}
                    className={`border-b border-slate-800/60 ${tr.isUndone ? 'opacity-45' : ''}`}
                  >
                    <td className="py-2 pr-3 font-mono">#{tr.id}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={`border px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          tr.type === 'SALE'
                            ? 'border-emerald-500/40 text-emerald-300'
                            : tr.type === 'UNSOLD'
                            ? 'border-rose-500/40 text-rose-300'
                            : tr.type === 'UNDO'
                            ? 'border-amber-500/40 text-amber-300'
                            : 'border-sky-500/40 text-sky-300'
                        }`}
                      >
                        {tr.type}
                        {tr.isUndone ? ' (UNDONE)' : ''}
                      </span>
                    </td>
                    <td className="py-2 pr-3 font-semibold">
                      #{tr.player.serialNumber} {tr.player.name}
                    </td>
                    <td className="py-2 pr-3">{tr.team?.name ?? '—'}</td>
                    <td className="py-2 pr-3 font-mono text-[#F3D578]">
                      {tr.amount > 0 ? formatPoints(tr.amount) : '—'}
                    </td>
                    <td className="py-2 pr-3 text-slate-400">{tr.note}</td>
                    <td className="py-2 text-right">
                      {tr.type === 'SALE' && !tr.isUndone && (
                        <button
                          type="button"
                          onClick={() => handleUndoTx(tr.id)}
                          className="inline-flex items-center gap-1 border border-rose-500/40 px-2 py-1 text-[10px] font-bold uppercase text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Undo
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Draw History */}
      <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-3">
        <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
          Randomizer Draw History ({drawHistory.length})
        </h3>
        {drawHistory.length === 0 ? (
          <p className="text-xs text-slate-400">No players drawn yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {drawHistory.map((d) => (
              <div
                key={d.id}
                className="border border-slate-800 bg-[#090D14] px-3 py-1.5 text-xs"
              >
                <span className="font-mono font-bold text-[#F3D578]">#{d.serialNumber}</span>{' '}
                <span>{d.player.name}</span>{' '}
                <span className="text-[10px] text-slate-400">(R{d.roundNumber})</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Backups & Disaster Recovery */}
      <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
              Local Database Backups & Restore
            </h3>
            <p className="text-xs text-slate-400">
              Automatic snapshots are created after every sale and every 5 minutes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCreateBackup}
              className="inline-flex items-center gap-1.5 border border-[#D4AF37]/50 bg-[#D4AF37]/15 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-[#F3D578] hover:bg-[#D4AF37] hover:text-black cursor-pointer"
            >
              <HardDriveDownload className="h-3.5 w-3.5" />
              Create Backup Now
            </button>
            <label className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#121926] px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#D4AF37] cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Restore From File
              <input
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  void handleUploadRestore(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        <div className="max-h-60 space-y-2 overflow-y-auto">
          {backups.length === 0 ? (
            <p className="text-xs text-slate-400">No snapshots saved yet.</p>
          ) : (
            backups.map((b) => (
              <div
                key={b.filename}
                className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#090D14] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono text-slate-200">{b.filename}</span>
                  <div className="text-[11px] text-slate-400">
                    {new Date(b.createdAt).toLocaleString()} • {Math.round(b.sizeBytes / 1024)} KB
                    {b.soldCount !== undefined ? ` • ${b.soldCount}/${b.playerCount} Sold` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={`/api/reports/backups/${encodeURIComponent(b.filename)}/download`}
                    className="border border-slate-700 px-2.5 py-1 text-[11px] uppercase text-slate-300 hover:border-[#D4AF37]"
                  >
                    Download
                  </a>
                  <button
                    type="button"
                    onClick={() => handleRestoreBackup(b.filename)}
                    className="inline-flex items-center gap-1 border border-amber-500/40 px-2.5 py-1 text-[11px] font-bold uppercase text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                  >
                    <ArchiveRestore className="h-3 w-3" />
                    Restore
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Correction Modal */}
      {correctingPlayer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleCorrectSubmit}
            className="w-full max-w-md border border-sky-500/40 bg-[#0D131D] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-broadcast text-2xl font-bold uppercase text-sky-300">
              Correct Sale: #{correctingPlayer.serialNumber} {correctingPlayer.name}
            </h3>
            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">
                Purchasing Team
              </label>
              <select
                value={newTeamId}
                onChange={(e) => setNewTeamId(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
              >
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} (Remaining: {formatPoints(t.remainingBudget)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">
                Corrected Price (Points)
              </label>
              <input
                type="number"
                min={1}
                required
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCorrectingPlayer(null)}
                className="border border-slate-700 px-4 py-2 text-xs font-bold uppercase text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="bg-sky-500 px-5 py-2 text-xs font-bold uppercase text-black hover:bg-sky-400 cursor-pointer"
              >
                {busy ? 'Applying...' : 'Apply Correction'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
