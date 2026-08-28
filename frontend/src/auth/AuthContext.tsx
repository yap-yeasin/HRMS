import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { apiClient, type ApiEnvelope } from '../api/client';
import { getTokens, setTokens, clearTokens } from './tokenStorage';

export interface CurrentUser {
  id: string;
  username: string;
  email: string | null;
  roles: string[];
  permissions: string[];
  branchScope: string[];
  employeeId: string | null;
  isSelfOnly: boolean;
}

interface AuthContextValue {
  user: CurrentUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (code: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  const loadCurrentUser = useCallback(async () => {
    const { accessToken } = getTokens();
    if (!accessToken) {
      setLoading(false);
      return;
    }
    try {
      const res = await apiClient.get<ApiEnvelope<CurrentUser>>('/auth/me');
      setUser(res.data.data);
    } catch {
      clearTokens();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCurrentUser();
  }, [loadCurrentUser]);

  async function login(username: string, password: string) {
    const res = await apiClient.post<
      ApiEnvelope<{ accessToken: string; refreshToken: string; user: { id: string; username: string } }>
    >('/auth/login', { username, password });
    setTokens({ accessToken: res.data.data.accessToken, refreshToken: res.data.data.refreshToken });
    await loadCurrentUser();
  }

  async function logout() {
    const { refreshToken } = getTokens();
    try {
      if (refreshToken) await apiClient.post('/auth/logout', { refresh_token: refreshToken });
    } finally {
      clearTokens();
      setUser(null);
    }
  }

  function hasPermission(code: string) {
    return user?.permissions.includes(code) ?? false;
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, hasPermission }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
