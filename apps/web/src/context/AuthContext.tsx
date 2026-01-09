'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { api } from '@/lib/api';

interface User {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'INSTRUCTOR' | 'ASSISTANT' | 'STUDENT' | 'GUEST';
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<any>;
  loginWithGoogle?: (credential: string) => Promise<any>;
  logout: () => Promise<void>;
  isAdmin: boolean;
  isInstructor: boolean;
  isAssistant: boolean;
  isStudent: boolean;
  isGuest: boolean;
  canManageContent: boolean;
  canCreateCourse: boolean;
  canTakeQuizzes: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    const storedUser = localStorage.getItem('user');

    if (token && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (e) {
        localStorage.removeItem('user');
      }
    }
    setLoading(false);
  }, []);

  const login = async (email: string, password: string) => {
    const data = await api.login(email, password);
    setUser(data.user);
    return data;
  };

  const loginWithGoogle = async (credential: string) => {
    const data = await api.googleLogin(credential);
    if (data.user) {
      setUser(data.user);
    }
    return data;
  };

  const logout = async () => {
    await api.logout();
    setUser(null);
  };

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';
  const isInstructor = user?.role === 'INSTRUCTOR';
  const isAssistant = user?.role === 'ASSISTANT';
  const isStudent = user?.role === 'STUDENT';
  const isGuest = user?.role === 'GUEST';
  const canManageContent = isAdmin || isInstructor || isAssistant;
  const canCreateCourse = isAdmin || isInstructor; // ASSISTANT cannot create courses
  const canTakeQuizzes = !isGuest && !isAssistant; // GUEST and ASSISTANT cannot take quizzes

  return (
    <AuthContext.Provider
      value={{ user, loading, login, loginWithGoogle, logout, isAdmin, isInstructor, isAssistant, isStudent, isGuest, canManageContent, canCreateCourse, canTakeQuizzes }}
    >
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
