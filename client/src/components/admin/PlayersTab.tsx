import { useMemo, useState, type FormEvent } from 'react';
import {
  Camera,
  Download,
  Edit3,
  FileSpreadsheet,
  Images,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { PlayerAvatar } from '../PlayerAvatar';
import { apiDelete, apiPost, apiPut, apiUpload } from '../../lib/api';
import { formatPoints } from '../../lib/format';
import type { AuctionSnapshot, PlayerRecord } from '../../types';

interface Props {
  snapshot: AuctionSnapshot;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function PlayersTab({ snapshot, onNotify }: Props) {
  const { players, teams, settings } = snapshot;

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [teamFilter, setTeamFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<PlayerRecord | null>(null);
  const [formSerial, setFormSerial] = useState('');
  const [formNumber, setFormNumber] = useState('');
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState(settings.customRoles[0] ?? 'Batsman');
  const [formFitness, setFormFitness] = useState('Fit');
  const [saving, setSaving] = useState(false);

  const [importMode, setImportMode] = useState<'skip' | 'upsert'>('skip');
  const [importReport, setImportReport] = useState<string | null>(null);
  const [bulkPhotoMatchBy, setBulkPhotoMatchBy] = useState<'auto' | 'serial' | 'form'>('auto');
  const [bulkPhotoReport, setBulkPhotoReport] = useState<string | null>(null);

  const allRoles = useMemo(() => {
    const set = new Set<string>(settings.customRoles);
    players.forEach((p) => set.add(p.role));
    return Array.from(set);
  }, [settings.customRoles, players]);

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (roleFilter !== 'ALL' && p.role !== roleFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (teamFilter !== 'ALL' && String(p.teamId ?? '') !== teamFilter) return false;
      if (q) {
        const hay = `${p.serialNumber} ${p.formNumber} ${p.name} ${p.role} ${p.fitness}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [players, search, roleFilter, statusFilter, teamFilter]);

  const openAddModal = () => {
    const nextSerial =
      players.length > 0 ? Math.max(...players.map((p) => p.serialNumber)) + 1 : 101;
    setEditingPlayer(null);
    setFormSerial(String(nextSerial));
    setFormNumber(`F-${String(nextSerial).padStart(3, '0')}`);
    setFormName('');
    setFormRole(settings.customRoles[0] ?? 'Batsman');
    setFormFitness('Fit');
    setModalOpen(true);
  };

  const openEditModal = (p: PlayerRecord) => {
    setEditingPlayer(p);
    setFormSerial(String(p.serialNumber));
    setFormNumber(p.formNumber);
    setFormName(p.name);
    setFormRole(p.role);
    setFormFitness(p.fitness);
    setModalOpen(true);
  };

  const handleSavePlayer = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        serialNumber: Number(formSerial),
        formNumber: formNumber.trim(),
        name: formName.trim(),
        role: formRole.trim(),
        fitness: formFitness, // Preserve exact admin text
      };
      if (editingPlayer) {
        await apiPut(`/api/players/${editingPlayer.id}`, payload);
        onNotify('success', `Updated ${payload.name}`);
      } else {
        await apiPost('/api/players', payload);
        onNotify('success', `Added ${payload.name} (#${payload.serialNumber})`);
      }
      setModalOpen(false);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save player');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePlayer = async (p: PlayerRecord) => {
    if (!window.confirm(`Delete #${p.serialNumber} ${p.name}?`)) return;
    try {
      await apiDelete(`/api/players/${p.id}`);
      onNotify('success', `Deleted ${p.name}`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSinglePhoto = async (playerId: number, file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('photo', file);
    try {
      await apiUpload(`/api/players/${playerId}/photo`, fd);
      onNotify('success', 'Player photograph updated');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Photo upload failed');
    }
  };

  const handleBulkImport = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('file', file);
    fd.append('mode', importMode);
    try {
      const res = await apiUpload<{
        totalRows: number;
        createdCount: number;
        updatedCount: number;
        skippedCount: number;
        errors: string[];
      }>('/api/players/import', fd);
      const summary = `Imported: ${res.createdCount} added, ${res.updatedCount} updated, ${res.skippedCount} skipped.${
        res.errors.length > 0 ? ` Notes: ${res.errors.slice(0, 3).join(' | ')}` : ''
      }`;
      setImportReport(summary);
      onNotify('success', `Spreadsheet processed (${res.createdCount} added)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bulk import failed';
      setImportReport(msg);
      onNotify('error', msg);
    }
  };

  const handleBulkPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const fd = new FormData();
    fd.append('matchBy', bulkPhotoMatchBy);
    Array.from(files).forEach((f) => fd.append('photos', f));
    try {
      const res = await apiUpload<{
        totalUploaded: number;
        matchedCount: number;
        unmatchedCount: number;
        unmatched: string[];
      }>('/api/players/bulk-photos', fd);
      const summary = `Matched ${res.matchedCount}/${res.totalUploaded} photos.${
        res.unmatchedCount > 0 ? ` Unmatched: ${res.unmatched.join(', ')}` : ''
      }`;
      setBulkPhotoReport(summary);
      onNotify('success', `Matched ${res.matchedCount} player photographs`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Bulk photo upload failed';
      setBulkPhotoReport(msg);
      onNotify('error', msg);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bulk Import & Bulk Photo Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-[#D4AF37]" />
              <h3 className="font-broadcast text-lg font-bold uppercase tracking-wider">
                Bulk Import Players (Excel / CSV)
              </h3>
            </div>
            <a
              href="/api/players/template/csv"
              className="inline-flex items-center gap-1 text-xs text-[#F3D578] hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              CSV Template
            </a>
          </div>
          <p className="text-xs text-slate-400">
            Columns: <code className="text-slate-200">Serial Number</code>,{' '}
            <code className="text-slate-200">Form Number</code>,{' '}
            <code className="text-slate-200">Player Name</code>,{' '}
            <code className="text-slate-200">Role</code>,{' '}
            <code className="text-slate-200">Fitness</code>.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={importMode}
              onChange={(e) => setImportMode(e.target.value as 'skip' | 'upsert')}
              className="border border-slate-700 bg-[#080B10] px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="skip">Skip Duplicate Serials</option>
              <option value="upsert">Update Existing Serials</option>
            </select>
            <label className="inline-flex items-center gap-2 border border-[#D4AF37]/50 bg-[#D4AF37]/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#F3D578] hover:bg-[#D4AF37] hover:text-black cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Upload .xlsx / .csv
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  void handleBulkImport(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {importReport && (
            <div className="border border-slate-800 bg-[#080B10] p-2.5 text-xs text-slate-300">
              {importReport}
            </div>
          )}
        </div>

        <div className="border border-slate-800 bg-[#0D131D] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Images className="h-4 w-4 text-emerald-400" />
            <h3 className="font-broadcast text-lg font-bold uppercase tracking-wider">
              Bulk Photo Upload (Serial / Form Mapping)
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Name image files by Serial Number (e.g. <code className="text-slate-200">101.jpg</code>)
            or Form Number (e.g. <code className="text-slate-200">F-001.png</code>).
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={bulkPhotoMatchBy}
              onChange={(e) =>
                setBulkPhotoMatchBy(e.target.value as 'auto' | 'serial' | 'form')
              }
              className="border border-slate-700 bg-[#080B10] px-2.5 py-2 text-xs text-slate-200"
            >
              <option value="auto">Auto (Serial or Form)</option>
              <option value="serial">Match by Serial Number</option>
              <option value="form">Match by Form Number</option>
            </select>
            <label className="inline-flex items-center gap-2 border border-emerald-500/50 bg-emerald-500/10 px-4 py-2 text-xs font-bold uppercase tracking-wider text-emerald-300 hover:bg-emerald-500 hover:text-black cursor-pointer">
              <Upload className="h-3.5 w-3.5" />
              Select Multiple Photos
              <input
                type="file"
                multiple
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleBulkPhotos(e.target.files);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {bulkPhotoReport && (
            <div className="border border-slate-800 bg-[#080B10] p-2.5 text-xs text-slate-300">
              {bulkPhotoReport}
            </div>
          )}
        </div>
      </div>

      {/* Filter Toolbar + Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 border border-slate-800 bg-[#0D131D] p-4">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              placeholder="Search serial, form, name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full border border-slate-700 bg-[#080B10] pl-9 pr-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="border border-slate-700 bg-[#080B10] px-3 py-2 text-xs text-slate-200"
          >
            <option value="ALL">All Roles</option>
            {allRoles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-slate-700 bg-[#080B10] px-3 py-2 text-xs text-slate-200"
          >
            <option value="ALL">All Statuses</option>
            <option value="AVAILABLE">Available</option>
            <option value="SOLD">Sold</option>
            <option value="UNSOLD">Unsold</option>
          </select>

          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="border border-slate-700 bg-[#080B10] px-3 py-2 text-xs text-slate-200"
          >
            <option value="ALL">All Teams</option>
            {teams.map((t) => (
              <option key={t.id} value={String(t.id)}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 bg-[#D4AF37] px-4 py-2 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#F3D578] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Player
        </button>
      </div>

      {/* Players Table */}
      <div className="border border-slate-800 bg-[#0D131D] overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-[#090D14] text-[11px] uppercase tracking-wider text-slate-400">
              <th className="p-3">Sr#</th>
              <th className="p-3">Form</th>
              <th className="p-3">Player</th>
              <th className="p-3">Role</th>
              <th className="p-3">Fitness (Verbatim)</th>
              <th className="p-3">Status</th>
              <th className="p-3">Team / Price</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredPlayers.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-xs text-slate-400">
                  No players match your filter criteria.
                </td>
              </tr>
            ) : (
              filteredPlayers.map((p) => (
                <tr key={p.id} className="border-b border-slate-800/70 hover:bg-[#121926]/60">
                  <td className="p-3 font-mono text-xs font-bold text-[#F3D578]">
                    #{p.serialNumber}
                  </td>
                  <td className="p-3 font-mono text-xs text-slate-300">{p.formNumber}</td>
                  <td className="p-3">
                    <div className="flex items-center gap-3">
                      <PlayerAvatar photoUrl={p.photoUrl} name={p.name} size="sm" />
                      <span className="font-semibold text-white">{p.name}</span>
                    </div>
                  </td>
                  <td className="p-3 text-xs text-slate-200">{p.role}</td>
                  <td className="p-3 text-xs text-slate-300">{p.fitness}</td>
                  <td className="p-3">
                    <span
                      className={`inline-block border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        p.status === 'SOLD'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : p.status === 'UNSOLD'
                          ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                          : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="p-3 text-xs">
                    {p.status === 'SOLD' && p.team ? (
                      <div>
                        <span className="font-semibold" style={{ color: p.team.color }}>
                          {p.team.name}
                        </span>{' '}
                        <span className="font-mono text-[#F3D578]">
                          ({formatPoints(p.soldPrice)} pts)
                        </span>
                      </div>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <label
                        title="Upload Photo"
                        className="border border-slate-700 bg-[#111824] p-1.5 text-slate-300 hover:border-[#D4AF37] hover:text-[#F3D578] cursor-pointer"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            void handleSinglePhoto(p.id, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => openEditModal(p)}
                        title="Edit Player"
                        className="border border-slate-700 bg-[#111824] p-1.5 text-slate-300 hover:border-[#D4AF37] hover:text-[#F3D578] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={p.status === 'SOLD'}
                        onClick={() => handleDeletePlayer(p)}
                        title={p.status === 'SOLD' ? 'Undo sale before deleting' : 'Delete Player'}
                        className="border border-slate-700 bg-[#111824] p-1.5 text-slate-300 hover:border-rose-500 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Player Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <form
            onSubmit={handleSavePlayer}
            className="w-full max-w-lg border border-[#D4AF37]/40 bg-[#0D131D] p-6 space-y-4 shadow-2xl"
          >
            <h3 className="font-broadcast text-2xl font-bold uppercase tracking-wide">
              {editingPlayer ? `Edit Player #${editingPlayer.serialNumber}` : 'Register New Player'}
            </h3>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="mb-1 block text-xs uppercase text-slate-300">
                  Serial Number *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={formSerial}
                  onChange={(e) => setFormSerial(e.target.value)}
                  className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs uppercase text-slate-300">
                  Form Number *
                </label>
                <input
                  type="text"
                  required
                  value={formNumber}
                  onChange={(e) => setFormNumber(e.target.value)}
                  className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">
                Player Name *
              </label>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">
                Player Role *
              </label>
              <select
                value={formRole}
                onChange={(e) => setFormRole(e.target.value)}
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              >
                {allRoles.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs uppercase text-slate-300">
                Fitness (Displayed Verbatim)
              </label>
              <input
                type="text"
                value={formFitness}
                onChange={(e) => setFormFitness(e.target.value)}
                placeholder="e.g., Fit - Full Match Ready"
                className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="border border-slate-700 px-4 py-2 text-xs font-bold uppercase text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="bg-[#D4AF37] px-5 py-2 text-xs font-bold uppercase text-black hover:bg-[#F3D578] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Saving...' : editingPlayer ? 'Update Player' : 'Add Player'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
