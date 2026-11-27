import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { api, ApiError, setSessionExpiredHandler, tokens } from '../api/client';
import type { Role, User } from '../api/types';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthValue {
  status: Status;
  user: User | null;
  /** Set when we were logged out because the session expired; shown on the login page. */
  notice: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  can: (...roles: Role[]) => boolean;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<Status>(tokens.hasRefresh() ? 'loading' : 'anonymous');
  const [notice, setNotice] = useState<string | null>(null);

  // Restore the session after a reload.
  useEffect(() => {
    if (!tokens.hasRefresh()) return;
    api<User>('/api/auth/me/')
      .then((me) => {
        setUser(me);
        setStatus('authenticated');
      })
      .catch((err: unknown) => {
        if (!(err instanceof ApiError) || err.status !== 0) tokens.clear();
        setStatus('anonymous');
      });
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      tokens.clear();
      queryClient.clear();
      setUser(null);
      setStatus('anonymous');
      setNotice('Your session expired or your access changed. Please sign in again.');
    });
    return () => setSessionExpiredHandler(null);
  }, [queryClient]);

  const login = useCallback(async (username: string, password: string) => {
    const data = await api<{ access: string; refresh: string; user: User }>('/api/auth/login/', {
      method: 'POST',
      body: { username, password },
      anonymous: true,
    });
    tokens.set(data.access, data.refresh);
    setNotice(null);
    setUser(data.user);
    setStatus('authenticated');
  }, []);

  const logout = useCallback(async () => {
    const refresh = tokens.refreshToken();
    tokens.clear();
    queryClient.clear();
    setUser(null);
    setStatus('anonymous');
    if (refresh) {
      await api('/api/auth/logout/', { method: 'POST', body: { refresh }, anonymous: true }).catch(() => undefined);
    }
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({ status, user, notice, login, logout, can: (...roles) => !!user && roles.includes(user.role) }),
    [status, user, notice, login, logout],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
