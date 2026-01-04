import { useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { useAuth } from '@/context/AuthContext';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api';

// Configure notification behavior
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export function usePushNotifications() {
  const { token, isAuthenticated } = useAuth();
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);
  const [notification, setNotification] = useState<Notifications.Notification | null>(null);
  const notificationListener = useRef<Notifications.Subscription>();
  const responseListener = useRef<Notifications.Subscription>();

  // Register push token with backend
  const registerToken = async (pushToken: string) => {
    if (!token) return;

    try {
      await fetch(`${API_URL}/push/register`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          token: pushToken,
          platform: Platform.OS,
        }),
      });
      console.log('[Push] Token registered');
    } catch (error) {
      console.error('[Push] Registration failed:', error);
    }
  };

  // Unregister push token
  const unregisterToken = async () => {
    if (!token || !expoPushToken) return;

    try {
      await fetch(`${API_URL}/push/unregister`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({ token: expoPushToken }),
      });
      console.log('[Push] Token unregistered');
    } catch (error) {
      console.error('[Push] Unregistration failed:', error);
    }
  };

  // Get push token
  async function registerForPushNotificationsAsync() {
    let pushToken: string | undefined;

    if (!Device.isDevice) {
      console.log('[Push] Must use physical device for Push Notifications');
      return;
    }

    // Check permissions
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      console.log('[Push] Permission not granted');
      return;
    }

    try {
      // Get Expo push token
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      pushToken = (await Notifications.getExpoPushTokenAsync({
        projectId,
      })).data;

      console.log('[Push] Token:', pushToken);
    } catch (error) {
      console.error('[Push] Error getting token:', error);
    }

    // Configure Android channel
    if (Platform.OS === 'android') {
      Notifications.setNotificationChannelAsync('default', {
        name: 'default',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#FF231F7C',
      });
    }

    return pushToken;
  }

  useEffect(() => {
    if (!isAuthenticated) return;

    // Get and register push token
    registerForPushNotificationsAsync().then(pushToken => {
      if (pushToken) {
        // Navigate to quiz results
      } else if (data?.type === 'enrollment') {
        // Navigate to course
      }
    });

    return () => {
      if (notificationListener.current) {
        Notifications.removeNotificationSubscription(notificationListener.current);
      }
      if (responseListener.current) {
        Notifications.removeNotificationSubscription(responseListener.current);
      }
    };
  }, [isAuthenticated, token]);

  return {
    expoPushToken,
    notification,
    unregisterToken,
  };
}
