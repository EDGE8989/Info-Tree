import { create } from 'zustand';
import { API_BASE } from './treeStore';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  isHydrated: boolean;
  authError: string | null;
  hydrate: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const TOKEN_KEY = 'project-tree-token';

async function authenticate(path: 'login' | 'register', username: string, password: string) {
  const res = await fetch(`${API_BASE}/auth/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Authentication failed');
  }
  return data as { token: string; user: User };
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem(TOKEN_KEY),
  isHydrated: false,
  authError: null,

  hydrate: async () => {
    const token = get().token;
    if (!token) {
      set({ isHydrated: true, user: null });
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        throw new Error('Session expired');
      }
      const data = await res.json();
      set({ user: data.user, token, isHydrated: true, authError: null });
    } catch (err) {
      localStorage.removeItem(TOKEN_KEY);
      set({ user: null, token: null, isHydrated: true, authError: null });
    }
  },

  login: async (username, password) => {
    const data = await authenticate('login', username, password);
    localStorage.setItem(TOKEN_KEY, data.token);
    set({ user: data.user, token: data.token, authError: null });
  },

  register: async (username, password) => {
    const data = await authenticate('register', username, password);
    localStorage.setItem(TOKEN_KEY, data.token);
    set({ user: data.user, token: data.token, authError: null });
  },

  logout: () => {
    localStorage.removeItem(TOKEN_KEY);
    set({ user: null, token: null, authError: null });
  }
}));
