import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ExternalLink,
  Gavel,
  History,
  LogOut,
  Settings,
  Shield,
  Users,
} from 'lucide-react';
import { ConnectionBadge } from '../components/ConnectionBadge';
import { HistoryReportsTab } from '../components/admin/HistoryReportsTab';
import { LiveControlTab } from '../components/admin/LiveControlTab';
import { PlayersTab } from '../components/admin/PlayersTab';
import { SettingsTab } from '../components/admin/SettingsTab';
import { TeamsTab } from '../components/admin/TeamsTab';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { apiGet, apiPost } from '../lib/api';
import { AdminLoginPage } from './AdminLoginPage';

type AdminTab = 'live' | 'players' | 'teams' | 'history' | 'settings';

export function AdminPage() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [username, setUsername] = useState('admin');
  const [activeTab, setActiveTab] = useState<AdminTab>('live');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const { snapshot, connected } = useAuctionSync();

  useEffect(() => {
    apiGet<{ authenticated: boolean; username?: string }>('/api/auth/me')
      .then((res) => {
        setAuthenticated(res.authenticated);
        if (res.username) setUsername(res.username);
      })
      .catch(() => {
        setAuthenticated(false);
      })
      .finally(() => {
        setAuthChecked(true);
      });
  }, []);

  const notify = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4500);
  };

  const handleLogout = async () => {
    await apiPost('/api/auth/logout', {});
    setAuthenticated(false);
  };

  if (!authChecked) {
    return (
      <div className="broadcast-grid-bg flex min-h-screen items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#D4AF37] border-t-transparent" />
      </div>
    );
  }

  if (!authenticated) {
    return (
      <AdminLoginPage
        onSuccess={(user) => {
          setUsername(user);
          setAuthenticated(true);
        }}
      />
    );
  }

  if (!snapshot) {
    return (
      <div className="broadcast-grid-bg flex min-h-screen items-center justify-center text-sm text-slate-300">
        Loading auction controller state...
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof Gavel }> = [
    { id: 'live', label: 'Live Auction', icon: Gavel },
    { id: 'players', label: `Players (${snapshot.players.length})`, icon: Users },
    { id: 'teams', label: 'Teams (6)', icon: Shield },
    { id: 'history', label: 'History & Reports', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className="broadcast-grid-bg min-h-screen text-[#F8F6F0]">
      <div className="h-1 w-full bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-80" />

      <header className="border-b border-[#D4AF37]/20 bg-[#0A0E16]/95 px-6 py-3.5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.25em] text-[#D4AF37]">
              {snapshot.settings.name}
            </div>
            <h1 className="font-broadcast text-2xl md:text-3xl font-bold uppercase tracking-wider">
              Administrator Control Room
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/display"
              target="_blank"
              className="inline-flex items-center gap-1.5 border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-[#F3D578] hover:bg-[#D4AF37] hover:text-black"
            >
              Public Display
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <Link
              to="/teams"
              target="_blank"
              className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#121926] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-[#D4AF37]"
            >
              Teams Board
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
            <ConnectionBadge connected={connected} />
            <button
              type="button"
              onClick={handleLogout}
              title={`Signed in as ${username}`}
              className="inline-flex items-center gap-1.5 border border-slate-700 bg-[#121926] px-3 py-1.5 text-xs font-semibold text-slate-300 hover:border-rose-500 hover:text-rose-300 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto mt-4 flex max-w-7xl flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 border px-4 py-2 text-xs font-bold uppercase tracking-wider cursor-pointer transition-colors ${
                  active
                    ? 'border-[#D4AF37] bg-[#D4AF37] text-black'
                    : 'border-slate-800 bg-[#101622] text-slate-300 hover:border-[#D4AF37]/50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Toast Notice */}
      {notice && (
        <div className="mx-auto max-w-7xl px-6 pt-4">
          <div
            className={`border px-4 py-2.5 text-xs font-semibold ${
              notice.type === 'success'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-rose-500/40 bg-rose-500/15 text-rose-200'
            }`}
          >
            {notice.text}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-6 py-6">
        {activeTab === 'live' && <LiveControlTab snapshot={snapshot} onNotify={notify} />}
        {activeTab === 'players' && <PlayersTab snapshot={snapshot} onNotify={notify} />}
        {activeTab === 'teams' && <TeamsTab snapshot={snapshot} onNotify={notify} />}
        {activeTab === 'history' && <HistoryReportsTab snapshot={snapshot} onNotify={notify} />}
        {activeTab === 'settings' && <SettingsTab snapshot={snapshot} onNotify={notify} />}
      </main>
    </div>
  );
}
