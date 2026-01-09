import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useNotificationSettings } from '@/context/NotificationSettingsContext';
import { api } from '@/lib/api';

type PushData = Record<string, any> & {
  type?: string;
  screen?: string;
  mobileScreen?: string;
  courseId?: string;
  quizId?: string;
  attemptId?: string;
  sessionId?: string;
};

// Configure notification behavior (foreground)
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function resolveRouteFromNotificationData(data: PushData): string | null {
  const preferred = typeof data.mobileScreen === 'string' ? data.mobileScreen : typeof data.screen === 'string' ? data.screen : null;
  if (preferred) {
    if (preferred.startsWith('/courses/')) return preferred.replace(/^\/courses\//, '/course/');
    if (preferred === '/my-quizzes') return '/quizzes';
    return preferred;
  }

  switch (data.type) {
    case 'live_session':
      return data.sessionId ? `/live-session/${data.sessionId}` : null;
    case 'quiz_deadline':
      return data.quizId ? `/quiz/${data.quizId}` : '/quizzes';
    case 'quiz_result':
    case 'grade_assigned':
      return data.quizId ? `/quiz/${data.quizId}` : '/quizzes';
    case 'enrollment':
      return data.courseId ? `/course/${data.courseId}` : '/dashboard';
    case 'new_content':
      return data.courseId ? `/course/${data.courseId}` : '/dashboard';
    default:
      return null;
  }
}

async function getExpoPushToken(): Promise<string | null> {
  if (!Device.isDevice && Platform.OS !== 'android') {
    console.log('[Push] Must use physical device for push notifications');
    return null;
  }

  if (!Device.isDevice && Platform.OS === 'android') {
    console.log('[Push] Running on Android emulator. Make sure the AVD has Google Play services.');
  }

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('[Push] Permission not granted');
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF231F7C',
    });
  }

  try {
    const projectId = (Constants.expoConfig as any)?.extra?.eas?.projectId ?? (Constants as any).easConfig?.projectId;
    const tokenData = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    return tokenData.data;
  } catch (error) {
    console.error('[Push] Error getting token:', error);
    return null;
  }
}

export function usePushNotifications() {
  const router = useRouter();
  const { token, isAuthenticated } = useAuth();
  const { pushEnabled, loading: settingsLoading } = useNotificationSettings();

  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);

  const expoPushTokenRef = useRef<string | null>(null);
  const notificationListener = useRef<Notifications.Subscription | null>(null);
  const responseListener = useRef<Notifications.Subscription | null>(null);

  useEffect(() => {
    expoPushTokenRef.current = expoPushToken;
  }, [expoPushToken]);

  const canUsePush = useMemo(() => {
    return !settingsLoading && pushEnabled && isAuthenticated && !!token;
  }, [settingsLoading, pushEnabled, isAuthenticated, token]);

  const registerTokenWithBackend = async (pushToken: string) => {
    try {
      await api.request('/push/register', {
        method: 'POST',
        body: {
          token: pushToken,
          platform: Platform.OS,
        },
      });
      console.log('[Push] Token registered');
    } catch (error) {
      console.error('[Push] Registration failed:', error);
    }
  };

  const unregisterToken = async () => {
    const currentToken = expoPushTokenRef.current;
    if (!currentToken) return;

    try {
      await api.request('/push/unregister', {
        method: 'DELETE',
        body: { token: currentToken },
      });
      console.log('[Push] Token unregistered');
    } catch (error) {
      console.error('[Push] Unregistration failed:', error);
    } finally {
      setExpoPushToken(null);
    }
  };

  useEffect(() => {
    if (!canUsePush) {
      unregisterToken().catch(() => {});
      return;
    }

    let cancelled = false;

    (async () => {
      const pushToken = await getExpoPushToken();
      if (cancelled) return;
      if (!pushToken) return;

      setExpoPushToken(pushToken);
      await registerTokenWithBackend(pushToken);
    })().catch((err) => console.error('[Push] Init failed:', err));

    notificationListener.current = Notifications.addNotificationReceivedListener((incoming) => {
      setNotification(incoming);
    });

    responseListener.current = Notifications.addNotificationResponseReceivedListener((response) => {
      try {
        const data = (response.notification.request.content.data || {}) as PushData;
        const route = resolveRouteFromNotificationData(data);
        if (route) router.push(route);
      } catch (err) {
        console.error('[Push] Failed to handle notification tap:', err);
      }
    });

    return () => {
      cancelled = true;
      notificationListener.current?.remove();
      responseListener.current?.remove();
      notificationListener.current = null;
      responseListener.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canUsePush]);

  return {
    expoPushToken,
    notification,
    unregisterToken,
  };
}
