import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '@/context/AuthContext';
import { LocaleProvider } from '@/context/LocaleContext';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { NotificationSettingsProvider } from '@/context/NotificationSettingsContext';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';

function PushNotificationHandler() {
  usePushNotifications();
  return null;
}

function AppShell() {
  const { isDark } = useTheme();

  return (
    <LocaleProvider>
      <AuthProvider>
        <NotificationSettingsProvider>
          <PushNotificationHandler />
          <StatusBar style={isDark ? 'light' : 'dark'} />
          <Stack screenOptions={{ headerShown: false }} />
        </NotificationSettingsProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}
