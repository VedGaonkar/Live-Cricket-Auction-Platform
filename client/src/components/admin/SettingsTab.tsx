import { useState, type FormEvent } from 'react';
import {
  AlertOctagon,
  Camera,
  Check,
  Copy,
  Plus,
  Share2,
  Trash2,
  Volume2,
} from 'lucide-react';
import { apiPost, apiPut, apiUpload } from '../../lib/api';
import type { AuctionSnapshot } from '../../types';

interface Props {
  snapshot: AuctionSnapshot;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function SettingsTab({ snapshot, onNotify }: Props) {
  const { settings } = snapshot;

  const [name, setName] = useState(settings.name);
  const [subtitle, setSubtitle] = useState(settings.subtitle);
  const [rngSeconds, setRngSeconds] = useState(String((settings.rngDurationMs || 4000) / 1000));
  const [quickBidsText, setQuickBidsText] = useState(settings.quickBidIncrements.join(', '));
  const [soundEnabled, setSoundEnabled] = useState(settings.soundEnabled);
  const [roles, setRoles] = useState<string[]>(settings.customRoles);
  const [newRoleInput, setNewRoleInput] = useState('');
  const [saving, setSaving] = useState(false);

  const [resetPhrase, setResetPhrase] = useState('');
  const [resetting, setResetting] = useState(false);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedQuickBids = quickBidsText
        .split(',')
        .map((s) => Math.trunc(Number(s.trim())))
        .filter((n) => Number.isFinite(n) && n > 0);

      const rngMs = Math.round(Math.max(1, Math.min(15, Number(rngSeconds) || 4)) * 1000);

      await apiPut('/api/settings', {
        name,
        subtitle,
        rngDurationMs: rngMs,
        quickBidIncrements: parsedQuickBids.length > 0 ? parsedQuickBids : [50, 100, 200, 500],
        soundEnabled,
        customRoles: roles,
      });
      onNotify('success', 'Tournament settings saved and synced');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('logo', file);
    try {
      await apiUpload('/api/settings/logo', fd);
      onNotify('success', 'Tournament logo updated');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Logo upload failed');
    }
  };

  const addRole = () => {
    const trimmed = newRoleInput.trim();
    if (!trimmed || roles.includes(trimmed)) return;
    setRoles([...roles, trimmed]);
    setNewRoleInput('');
  };

  const removeRole = (role: string) => {
    if (roles.length <= 1) return;
    setRoles(roles.filter((r) => r !== role));
  };

  const handleResetAuction = async () => {
    if (resetPhrase !== 'RESET AUCTION') {
      onNotify('error', 'Type RESET AUCTION exactly to confirm.');
      return;
    }
    setResetting(true);
    try {
      await apiPost('/api/auction/reset', { confirmation: resetPhrase });
      setResetPhrase('');
      onNotify('success', 'Auction has been reset. All 6 team budgets restored to 8,000.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetting(false);
    }
  };

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4000';
  const shareUrls = [
    { label: 'Public Projector Display', url: `${origin}/display` },
    { label: 'Live Team Dashboard', url: `${origin}/teams` },
    { label: 'Admin Control Room', url: `${origin}/admin` },
  ];

  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('success', `Copied ${text}`);
    } catch {
      onNotify('error', 'Clipboard copy failed');
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="border border-slate-800 bg-[#0D131D] p-6 space-y-5"
      >
        <h2 className="font-broadcast text-2xl font-bold uppercase tracking-wide">
          Tournament Branding & Auction Configuration
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-xs uppercase text-slate-300">Tournament Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs uppercase text-slate-300">
              Tournament Subtitle
            </label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase text-slate-300">
              Randomizer Animation Duration (Seconds, default 4)
            </label>
            <input
              type="number"
              min={1}
              max={15}
              step={0.5}
              value={rngSeconds}
              onChange={(e) => setRngSeconds(e.target.value)}
              className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs uppercase text-slate-300">
              Quick Bid Increments (Comma-separated)
            </label>
            <input
              type="text"
              value={quickBidsText}
              onChange={(e) => setQuickBidsText(e.target.value)}
              placeholder="50, 100, 200, 500"
              className="w-full border border-slate-700 bg-[#080B10] px-3 py-2 text-sm text-white"
            />
          </div>
        </div>

        {/* Logo Upload + Sound Effects */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-y border-slate-800 py-4">
          <div className="flex items-center gap-4">
            {settings.logoUrl && (
              <img
                src={settings.logoUrl}
                alt="Tournament Logo"
                className="h-12 w-12 object-contain border border-slate-700 bg-[#080B10] p-1"
              />
            )}
            <label className="inline-flex items-center gap-2 border border-slate-700 bg-[#121926] px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#D4AF37] cursor-pointer">
              <Camera className="h-3.5 w-3.5" />
              Upload Tournament Logo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handleLogoUpload(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#D4AF37]"
            />
            <Volume2 className="h-4 w-4 text-[#D4AF37]" />
            <span>Enable Broadcast Sound Effects on Public Display</span>
          </label>
        </div>

        {/* Customizable Player Roles */}
        <div className="space-y-3">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-300">
            Customizable Player Roles
          </label>
          <div className="flex flex-wrap gap-2">
            {roles.map((r) => (
              <span
                key={r}
                className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#090D14] px-3 py-1 text-xs"
              >
                {r}
                {roles.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeRole(r)}
                    className="text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="flex gap-2 max-w-sm">
            <input
              type="text"
              value={newRoleInput}
              onChange={(e) => setNewRoleInput(e.target.value)}
              placeholder="Add custom role (e.g. Fast Bowler)"
              className="flex-1 border border-slate-700 bg-[#080B10] px-3 py-1.5 text-xs text-white"
            />
            <button
              type="button"
              onClick={addRole}
              className="inline-flex items-center gap-1 border border-slate-700 bg-[#121926] px-3 py-1.5 text-xs font-bold uppercase text-slate-200 hover:border-[#D4AF37] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#D4AF37] px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-black hover:bg-[#F3D578] cursor-pointer"
          >
            <Check className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>

      {/* Shareable URLs */}
      <div className="border border-slate-800 bg-[#0D131D] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Share2 className="h-4 w-4 text-[#D4AF37]" />
          <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
            Shareable Display & Dashboard URLs
          </h3>
        </div>
        <div className="space-y-2">
          {shareUrls.map((item) => (
            <div
              key={item.url}
              className="flex flex-wrap items-center justify-between gap-2 border border-slate-800 bg-[#090D14] px-3.5 py-2.5 text-xs"
            >
              <div>
                <div className="font-semibold text-slate-200">{item.label}</div>
                <div className="font-mono text-[#F3D578]">{item.url}</div>
              </div>
              <button
                type="button"
                onClick={() => copyText(item.url)}
                className="inline-flex items-center gap-1 border border-slate-700 px-2.5 py-1 text-[11px] uppercase text-slate-300 hover:border-[#D4AF37] cursor-pointer"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Danger Zone: Auction Reset */}
      <div className="border border-rose-500/40 bg-[#170B0E] p-6 space-y-4">
        <div className="flex items-center gap-2 text-rose-400">
          <AlertOctagon className="h-5 w-5" />
          <h3 className="font-broadcast text-xl font-bold uppercase tracking-wider">
            Danger Zone — Reset Entire Auction
          </h3>
        </div>
        <p className="text-xs text-slate-300">
          This resets all player statuses back to AVAILABLE, clears all sales and draw history, and restores every team&apos;s budget to 8,000 points. An automatic safety backup is created beforehand.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={resetPhrase}
            onChange={(e) => setResetPhrase(e.target.value)}
            placeholder='Type "RESET AUCTION" to confirm'
            className="w-64 border border-rose-500/40 bg-[#0A0607] px-3 py-2 text-xs text-white focus:border-rose-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={resetting || resetPhrase !== 'RESET AUCTION'}
            onClick={handleResetAuction}
            className="bg-rose-600 px-5 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
          >
            {resetting ? 'Resetting...' : 'Reset Auction'}
          </button>
        </div>
      </div>
    </div>
  );
}
