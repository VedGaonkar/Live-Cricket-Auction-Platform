import { useState, type FormEvent } from 'react';
import { Camera, Check, Edit3, Printer } from 'lucide-react';
import { BudgetBar } from '../BudgetBar';
import { PrintSquadModal } from '../PrintSquadModal';
import { TeamBadge } from '../TeamBadge';
import { apiPut, apiUpload } from '../../lib/api';
import { formatPoints } from '../../lib/format';
import type { AuctionSnapshot, TeamRecord } from '../../types';

interface Props {
  snapshot: AuctionSnapshot;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function TeamsTab({ snapshot, onNotify }: Props) {
  const { teams, settings } = snapshot;
  const [editingTeam, setEditingTeam] = useState<TeamRecord | null>(null);
  const [name, setName] = useState('');
  const [shortCode, setShortCode] = useState('');
  const [color, setColor] = useState('#D4AF37');
  const [ownerName, setOwnerName] = useState('');
  const [coOwnerName, setCoOwnerName] = useState('');
  const [saving, setSaving] = useState(false);
  const [printTeam, setPrintTeam] = useState<TeamRecord | null>(null);

  const openEdit = (t: TeamRecord) => {
    setEditingTeam(t);
    setName(t.name);
    setShortCode(t.shortCode);
    setColor(t.color);
    setOwnerName(t.ownerName);
    setCoOwnerName(t.coOwnerName ?? '');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTeam) return;
    setSaving(true);
    try {
      await apiPut(`/api/teams/${editingTeam.id}`, {
        name,
        shortCode,
        color,
        ownerName,
        coOwnerName,
      });
      onNotify('success', `Updated team ${name}`);
      setEditingTeam(null);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update team');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (teamId: number, file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      await apiUpload(`/api/teams/${teamId}/logo`, fd);
      onNotify('success', 'Team logo updated');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Logo upload failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="border border-slate-800 bg-[#0D131D] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide">
            6-Franchise Configuration & Squads
          </h2>
          <p className="text-xs text-slate-400">
            Configure team names, logos, accent colors, owners, and co-owners. Each team starts with 8,000 points (48,000 total).
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {teams.map((t) => (
          <div
            key={t.id}
            className="border border-slate-800 bg-[#0D131D] p-5 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-4">
              <div className="h-1 w-full" style={{ backgroundColor: t.color }} />
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <TeamBadge team={t} size="md" />
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase text-slate-400">
                      Slot #{t.slotNumber} • {t.shortCode}
                    </div>
                    <h3 className="truncate font-broadcast text-2xl font-bold uppercase">
                      {t.name}
                    </h3>
                    <p className="truncate text-xs text-slate-400">
                      Owner: <span className="text-slate-200">{t.ownerName}</span>
                      {t.coOwnerName ? ` • Co: ${t.coOwnerName}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-y border-slate-800 py-3 text-center">
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Start</div>
                  <div className="font-broadcast text-lg font-bold tabular-nums">
                    {formatPoints(t.startingBudget)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Spent</div>
                  <div className="font-broadcast text-lg font-bold tabular-nums text-amber-300">
                    {formatPoints(t.amountSpent)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-slate-400">Left</div>
                  <div className="font-broadcast text-lg font-bold tabular-nums text-emerald-400">
                    {formatPoints(t.remainingBudget)}
                  </div>
                </div>
              </div>

              <BudgetBar
                remaining={t.remainingBudget}
                starting={t.startingBudget}
                spent={t.amountSpent}
                compact
              />

              <div className="text-xs text-slate-300">
                Purchased Players: <span className="font-bold text-white">{t.players.length}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
              <button
                type="button"
                onClick={() => openEdit(t)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-2 text-xs font-bold uppercase tracking-wider text-[#F3D578] hover:bg-[#D4AF37] hover:text-black cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Team
              </button>

              <label className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#121926] px-3 py-2 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#D4AF37] cursor-pointer">
                <Camera className="h-3.5 w-3.5" />
                Logo
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void handleLogoUpload(t.id, e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setPrintTeam(t)}
                title="Printable Squad Report"
                className="border border-slate-700 bg-[#121926] p-2 text-slate-300 hover:border-[#D4AF37] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {editingTeam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md border border-[#D4AF37]/40 bg-[#0D131D] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-broadcast text-2xl font-bold uppercase">
              Edit Franchise #{editingTeam.slotNumber}
            </h3>
            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">Team Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs uppercase text-slate-300">Short Code *</label>
                <input
                  type="text"
                  required
                  maxLength={5}
                  value={shortCode}
                  onChange={(e) => setShortCode(e.target.value.toUpperCase())}
                  className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase text-slate-300">Accent Color</label>
                <input
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-10 w-full border border-slate-700 bg-[#080B10] p-1 cursor-pointer"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">Owner Name *</label>
              <input
                type="text"
                required
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">
                Co-Owner Name (Optional)
              </label>
              <input
                type="text"
                value={coOwnerName}
                onChange={(e) => setCoOwnerName(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setEditingTeam(null)}
                className="border border-slate-700 px-4 py-2 text-xs font-bold uppercase text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 bg-[#D4AF37] px-5 py-2 text-xs font-bold uppercase text-black cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Team'}
              </button>
            </div>
          </form>
        </div>
      )}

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
