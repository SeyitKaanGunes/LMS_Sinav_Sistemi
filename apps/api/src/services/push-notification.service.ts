import { Expo, ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const expo = new Expo();

export interface PushNotification {
    title: string;
    body: string;
    data?: Record<string, any>;
    sound?: 'default' | null;
    badge?: number;
}

export class PushNotificationService {
    /**
     * Send notification to a single user
     */
    async sendToUser(userId: string, notification: PushNotification): Promise<void> {
        try {
            // Get user's push tokens
            const tokens = await prisma.pushToken.findMany({
                where: { userId },
            });

            if (tokens.length === 0) {
                console.log(`[Push] No tokens found for user ${userId}`);
                return;
            }

            // Filter valid Expo push tokens
            const validTokens = tokens
                .map(t => t.token)
                .filter(token => Expo.isExpoPushToken(token));

            if (validTokens.length === 0) {
                console.log(`[Push] No valid Expo tokens for user ${userId}`);
                return;
            }

            await this.sendToTokens(validTokens, notification);
        } catch (error) {
            console.error('[Push] Error sending to user:', error);
        }
    }

    /**
     * Send notification to multiple users
     */
    async sendToUsers(userIds: string[], notification: PushNotification): Promise<void> {
        for (const userId of userIds) {
            await this.sendToUser(userId, notification);
        }
    }

    /**
     * Send notification to specific tokens
     */
    async sendToTokens(tokens: string[], notification: PushNotification): Promise<void> {
        try {
            // Create messages
            const messages: ExpoPushMessage[] = tokens.map(token => ({
                to: token,
                sound: notification.sound ?? 'default',
                title: notification.title,
                body: notification.body,
                data: notification.data,
                badge: notification.badge,
            }));

            // Send in chunks (Expo recommends chunks of 100)
            const chunks = expo.chunkPushNotifications(messages);
            const tickets: ExpoPushTicket[] = [];

            for (const chunk of chunks) {
                try {
                    const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
                    tickets.push(...ticketChunk);
                    console.log(`[Push] Sent ${chunk.length} notifications`);
                } catch (error) {
                    console.error('[Push] Error sending chunk:', error);
                }
            }

            // Check for errors in tickets
            for (const ticket of tickets) {
                if (ticket.status === 'error') {
                    console.error('[Push] Ticket error:', ticket.message);

                    // If token is invalid, remove it from database
                    if (ticket.details?.error === 'DeviceNotRegistered') {
                        // TODO: Remove invalid token from database
                    }
                }
            }
        } catch (error) {
            console.error('[Push] Error in sendToTokens:', error);
        }
    }

    /**
     * Notification templates
     */
    templates = {
        liveSessionStarting: (sessionTitle: string, sessionId: string): PushNotification => ({
            title: '🎥 Canlı Ders Başlıyor!',
            body: `${sessionTitle} 15 dakika içinde başlayacak`,
            data: {
                type: 'live_session',
                sessionId,
                screen: `/live-session/${sessionId}`,
            },
        }),

        quizDeadline: (quizTitle: string, quizId: string, hoursLeft: number): PushNotification => ({
            title: '⏰ Quiz Son Tarih',
            body: `${quizTitle} ${hoursLeft} saat içinde sona eriyor!`,
            data: {
                type: 'quiz_deadline',
                quizId,
                screen: `/quiz/${quizId}`,
            },
        }),

        newContent: (courseTitle: string, contentTitle: string, courseId: string): PushNotification => ({
            title: '📚 Yeni İçerik',
            body: `${courseTitle}: ${contentTitle}`,
            data: {
                type: 'new_content',
                courseId,
                screen: `/courses/${courseId}`,
            },
        }),

        gradeAssigned: (quizTitle: string, score: number, maxScore: number, attemptId: string): PushNotification => ({
            title: '✅ Notunuz Hazır',
            body: `${quizTitle}: ${score}/${maxScore}`,
            data: {
                type: 'grade_assigned',
                attemptId,
                screen: '/my-quizzes',
            },
        }),

        discussionReply: (courseTitle: string, replierName: string, discussionId: string): PushNotification => ({
            title: '💬 Yeni Yorum',
            body: `${replierName} yanıtladı: ${courseTitle}`,
            data: {
                type: 'discussion_reply',
                discussionId,
                screen: `/discussions/${discussionId}`,
            },
        }),
    };
}

// Export singleton instance
export const pushService = new PushNotificationService();
