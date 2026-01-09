import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
import { api, type AuthenticatedResponse, type LoginResponse, type TwoFactorRequiredResponse } from '@/lib/api';

type Role = 'SUPER_ADMIN' | 'ADMIN' | 'INSTRUCTOR' | 'ASSISTANT' | 'STUDENT' | 'GUEST';

interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  emailVerified?: boolean;
  twoFactorEnabled?: boolean;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<LoginResponse>;
  loginWithGoogle: (googleAccessToken: string, userInfo?: any) => Promise<LoginResponse>;
  completeTwoFactorLogin: (tempToken: string, code: string) => Promise<AuthenticatedResponse>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkAuth();
  }, []);

  const checkAuth = async () => {
    console.log('📱 AuthContext: Checking auth...');
    try {
      const storedUser = await SecureStore.getItemAsync('user');
      const token = await SecureStore.getItemAsync('accessToken');

      console.log('📱 AuthContext: Stored creds found:', { hasUser: !!storedUser, hasToken: !!token });

      if (token) {
        setToken(token);
      }

      if (token && storedUser) {
        // Optimistically set user
        setUser(JSON.parse(storedUser));

        // Validate with backend in background
        try {
          await api.setToken(token); // Ensure api client has token
          await api.getMe();
          console.log('📱 AuthContext: Token validated');
        } catch (err: any) {
          console.error('📱 AuthContext: Token validation failed', err);
          if (err.message?.includes('401') || err.message?.includes('Unauthorized')) {
            console.log('📱 AuthContext: Invalid token, logging out');
            await logout();
            return;
          }
        }
      }
    } catch (e) {
      console.error('📱 AuthContext: Auth check failed:', e);
    } finally {
      setLoading(false);
      console.log('📱 AuthContext: Loading set to false');
    }
  };

  const login = async (email: string, password: string) => {
    const data = await api.login(email, password);
    if ((data as TwoFactorRequiredResponse).requiresTwoFactor) return data;

    const authenticated = data as AuthenticatedResponse;
    setUser(authenticated.user);
    setToken(authenticated.accessToken);
    return authenticated;
  };

  const loginWithGoogle = async (googleAccessToken: string, userInfo: any = {}) => {
    const data = await api.googleLogin(googleAccessToken, userInfo);
    if ((data as TwoFactorRequiredResponse).requiresTwoFactor) return data;

    const authenticated = data as AuthenticatedResponse;
    setUser(authenticated.user);
    setToken(authenticated.accessToken);
    return authenticated;
  };

  const completeTwoFactorLogin = async (tempToken: string, code: string) => {
    const data = await api.completeTwoFactorLogin(tempToken, code);
    setUser(data.user);
    setToken(data.accessToken);
    return data;
  };

  const refreshUser = async () => {
    const me = await api.getMe();
    setUser(me.user);
    await SecureStore.setItemAsync('user', JSON.stringify(me.user));
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
    setToken(null);
  };

  const isAuthenticated = !!user && !!token;

  return (
    <AuthContext.Provider value={{ user, token, isAuthenticated, loading, login, loginWithGoogle, completeTwoFactorLogin, refreshUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
