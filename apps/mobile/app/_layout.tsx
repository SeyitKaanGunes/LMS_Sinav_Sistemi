import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider } from '@/context/AuthContext';
import { LocaleProvider } from '@/context/LocaleContext';
import { usePushNotifications } from '@/hooks/usePushNotifications';

function PushNotificationHandler() {
  usePushNotifications();
  return null;
}

export default function RootLayout() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <PushNotificationHandler />
        <StatusBar style="auto" />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="login" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="course/[id]" options={{ headerShown: true }} />
          <Stack.Screen name="content/[id]" options={{ headerShown: true }} />
          <Stack.Screen name="quiz/[id]" options={{ headerShown: true }} />
        </Stack>
      </AuthProvider>
    </LocaleProvider>
  );
}
