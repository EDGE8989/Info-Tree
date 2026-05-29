import React, { useEffect, useState } from 'react';
import { Lock, Network, UserPlus } from 'lucide-react';
import { useAuthStore } from '../store/authStore';

interface AuthGateProps {
  children: React.ReactNode;
}

export const AuthGate: React.FC<AuthGateProps> = ({ children }) => {
  const { user, isHydrated, hydrate, login, register } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(username.trim(), password);
      } else {
        await register(username.trim(), password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#0b0f19] text-slate-400">
        <div className="text-sm font-semibold">Loading workspace...</div>
      </div>
    );
  }

  if (user) return <>{children}</>;

  return (
    <div className="min-h-full w-full bg-[#0b0f19] text-slate-100 flex items-center justify-center px-4">
      <div className="w-full max-w-sm border border-[#1e293b] bg-[#090d16] rounded-lg p-6 shadow-2xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-10 w-10 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <Network size={20} />
          </div>
          <div>
            <h1 className="text-base font-bold text-white">ProjectTree OS</h1>
            <p className="text-xs text-slate-500">Private project trees per account</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-[#121926] border border-[#1e293b] rounded-lg p-1 mb-5">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-1.5 rounded text-xs font-semibold ${mode === 'login' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-1.5 rounded text-xs font-semibold ${mode === 'register' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
              Username
            </label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              autoComplete="username"
              className="w-full bg-[#121926] border border-[#1e293b] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">
              Password
            </label>
            <input
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              className="w-full bg-[#121926] border border-[#1e293b] rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          {error && (
            <div className="text-xs text-red-300 bg-red-950/40 border border-red-500/30 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg py-2 text-sm font-semibold text-white"
          >
            {mode === 'login' ? <Lock size={15} /> : <UserPlus size={15} />}
            {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AuthGate;
