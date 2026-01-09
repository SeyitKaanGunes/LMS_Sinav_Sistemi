import React, { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface NotificationSettingsContextValue {
  pushEnabled: boolean;
  setPushEnabled: (value: boolean) => Promise<void>;
  loading: boolean;
}

const NotificationSettingsContext = createContext<NotificationSettingsContextValue | undefined>(undefined);

export function NotificationSettingsProvider({ children }: { children: ReactNode }) {
  const [pushEnabled, setPushEnabledState] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const push = await AsyncStorage.getItem('notifications_push');
        if (push !== null) setPushEnabledState(push === 'true');
      } catch (e) {
        console.error('[Notifications] Failed to load settings:', e);
      } finally {
        setLoading(false);
      }
    };

    load();
  }, []);

  const setPushEnabled = async (value: boolean) => {
    setPushEnabledState(value);
    try {
      await AsyncStorage.setItem('notifications_push', String(value));
    } catch (e) {
      console.error('[Notifications] Failed to save push setting:', e);
    }
  };

  const value = useMemo(
    () => ({ pushEnabled, setPushEnabled, loading }),
    [pushEnabled, loading]
  );

  return (
    <NotificationSettingsContext.Provider value={value}>
      {children}
    </NotificationSettingsContext.Provider>
  );
}

export function useNotificationSettings() {
  const ctx = useContext(NotificationSettingsContext);
  if (!ctx) throw new Error('useNotificationSettings must be used within NotificationSettingsProvider');
  return ctx;
}

