import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api';
import { GymSettings, User } from '../types';

interface AuthContextValue {
  user: User | null;
  gym: GymSettings | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [gym, setGym] = useState<GymSettings | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setGym(null);
      setLoading(false);
      return;
    }
    try {
      const [me, gymProfile] = await Promise.all([
        api.get<User>('/auth/me'),
        api.get<GymSettings>('/gym-profile'),
      ]);
      setUser(me);
      setGym(gymProfile);
    } catch {
      setStoredToken(null);
      setUser(null);
      setGym(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
    const handleUnauthorized = () => {
      setUser(null);
      setGym(null);
    };
    window.addEventListener('gymnex:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('gymnex:unauthorized', handleUnauthorized);
  }, [refreshSession]);

  const login = async (email: string, password: string): Promise<User> => {
    const res = await api.post<{ access_token: string; user: User }>('/auth/login', {
      email,
      password,
    });
    setStoredToken(res.access_token);
    setUser(res.user);
    try {
      const gymProfile = await api.get<GymSettings>('/gym-profile');
      setGym(gymProfile);
    } catch {
      // ignore
    }
    return res.user;
  };

  const logout = async () => {
    try {
      if (getStoredToken()) {
        await api.post('/auth/logout');
      }
    } catch {
      // ignore logout error
    } finally {
      setStoredToken(null);
      setUser(null);
      setGym(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, gym, loading, login, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
