import webpush from 'web-push';

// Configure web-push with VAPID keys
const vapidKeys = {
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || '',
    privateKey: process.env.VAPID_PRIVATE_KEY || '',
};

if (vapidKeys.publicKey && vapidKeys.privateKey) {
    webpush.setVapidDetails(
        'mailto:admin@minilms.com',
        vapidKeys.publicKey,
        vapidKeys.privateKey
    );
}

export interface PushSubscriptionData {
    endpoint: string;
    keys: {
        p256dh: string;
        auth: string;
    };
}

/**
 * Send push notification directly
 * For database operations, use API endpoint instead
 */
export async function sendPushNotificationDirect(
    subscription: PushSubscriptionData,
    payload: {
        title: string;
        body: string;
        icon?: string;
        badge?: string;
        data?: any;
    }
) {
    if (!vapidKeys.publicKey || !vapidKeys.privateKey) {
        console.warn('VAPID keys not configured');
        return null;
    }

    try {
        const result = await webpush.sendNotification(
            subscription,
            JSON.stringify(payload)
        );
        return result;
    } catch (error: any) {
        console.error('Push notification error:', error);
        throw error;
    }
}

/**
 * Generate VAPID keys (run once)
 */
export function generateVapidKeys() {
    return webpush.generateVAPIDKeys();
}

/**
 * Get public VAPID key for client subscription
 */
export function getPublicVapidKey() {
    return vapidKeys.publicKey;
}
