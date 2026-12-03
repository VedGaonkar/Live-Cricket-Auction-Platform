import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { apiPost } from '../lib/api';

interface Props {
  onSuccess: (username: string) => void;
}

export function AdminLoginPage({ onSuccess }: Props) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiPost<{ authenticated: boolean; username: string }>(
        '/api/auth/login',
        { username, password }
      );
      if (res.authenticated) {
        onSuccess(res.username);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="broadcast-grid-bg flex min-h-screen flex-col items-center justify-center p-6 text-[#F8F6F0]">
      <div className="w-full max-w-md border border-[#D4AF37]/30 bg-[#0D131D] p-8 shadow-2xl gold-shimmer-border">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-slate-400 hover:text-[#F3D578]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Portal
          </Link>
          <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-widest text-[#D4AF37]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Protected
          </span>
        </div>

        <div className="mb-6 space-y-1">
          <div className="flex h-11 w-11 items-center justify-center border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F3D578] mb-3">
            <Lock className="h-5 w-5" />
          </div>
          <h1 className="font-broadcast text-3xl font-bold uppercase tracking-wide">
            Admin Control Room
          </h1>
          <p className="text-xs text-slate-400">
            Sign in with administrator credentials to manage the live auction.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoFocus
              className="w-full border border-slate-700 bg-[#080B10] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="Enter admin password"
              className="w-full border border-slate-700 bg-[#080B10] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {error && (
            <div className="border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#D4AF37] py-2.5 text-sm font-bold uppercase tracking-wider text-black hover:bg-[#F3D578] disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Verifying...' : 'Enter Control Room'}
          </button>
        </form>

        <div className="mt-5 border-t border-slate-800 pt-4 text-[11px] text-slate-500">
          Default credentials can be configured via <code className="text-slate-300">.env</code>{' '}
          (<code className="text-slate-300">ADMIN_USERNAME</code> /{' '}
          <code className="text-slate-300">ADMIN_PASSWORD</code>).
        </div>
      </div>
    </div>
  );
}
