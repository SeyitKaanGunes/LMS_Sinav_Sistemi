import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

/**
 * Configure notification behavior
 */
export function configureNotifications() {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowAlert: true,
            shouldShowBanner: true,
            shouldShowList: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
        }),
    });
}

/**
 * Register for push notifications and get Expo push token
 */
export async function registerForPushNotifications(): Promise<string | null> {
    if (!Device.isDevice && Platform.OS !== 'android') {
        console.log('[Push] Must use physical device for push notifications');
        return null;
    }

    // Check if we already have permission
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    // Request permission if not granted
    if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
    }

    if (finalStatus !== 'granted') {
        console.log('[Push] Permission not granted');
        return null;
    }

    // Get Expo push token
    try {
        const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

        const tokenData = projectId
            ? await Notifications.getExpoPushTokenAsync({ projectId })
            : await Notifications.getExpoPushTokenAsync();

        console.log('[Push] Token obtained:', tokenData.data);
        return tokenData.data;
    } catch (error) {
        console.error('[Push] Error getting token:', error);
        return null;
    }
}

/**
 * Setup notification listeners
 */
export function setupNotificationListeners(
    onNotificationReceived?: (notification: Notifications.Notification) => void,
    onNotificationTapped?: (response: Notifications.NotificationResponse) => void
) {
    // Foreground notification received
    const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
        console.log('[Push] Notification received:', notification);
        onNotificationReceived?.(notification);
    });

    // Notification tapped (app opened from notification)
    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
        console.log('[Push] Notification tapped:', response);
        onNotificationTapped?.(response);
    });

    // Return cleanup function
    return () => {
        receivedSubscription.remove();
        responseSubscription.remove();
    };
}

/**
 * Handle deep linking from notification
 */
export function handleNotificationNavigation(
    response: Notifications.NotificationResponse,
    router: any // expo-router or react-navigation
) {
    const data = response.notification.request.content.data;

    if (!data || !data.screen) return;

    const { type, screen } = data;

    console.log('[Push] Navigating to:', screen);

    // Navigate based on type
    switch (type) {
        case 'live_session':
            router.push(screen);
            break;

        case 'quiz_deadline':
            router.push(screen);
            break;

        case 'new_content':
            router.push(screen);
            break;

        case 'grade_assigned':
            router.push(screen);
            break;

        case 'discussion_reply':
            router.push(screen);
            break;

        default:
            // Generic navigation
            router.push(screen);
    }
}

/**
 * Schedule local notification (for testing)
 */
export async function scheduleLocalNotification(
    title: string,
    body: string,
    seconds: number = 5
) {
    await Notifications.scheduleNotificationAsync({
        content: {
            title,
            body,
            data: { test: true },
        },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds,
        },
    });

    console.log(`[Push] Local notification scheduled in ${seconds}s`);
}

/**
 * Clear all notifications
 */
export async function clearAllNotifications() {
    await Notifications.dismissAllNotificationsAsync();
    console.log('[Push] All notifications cleared');
}

/**
 * Get notification permissions status
 */
export async function getNotificationPermissions() {
    const { status } = await Notifications.getPermissionsAsync();
    return status;
}
