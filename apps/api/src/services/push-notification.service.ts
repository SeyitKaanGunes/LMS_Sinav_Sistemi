import { Expo, ExpoPushMessage, ExpoPushTicket } from 'expo-server-sdk';
import { prisma } from '../lib/prisma';

const expo = new Expo({
  accessToken: process.env.EXPO_ACCESS_TOKEN,
});

export interface PushNotification {
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: 'default' | null;
  badge?: number;
}

export class PushNotificationService {
  private isEnabled() {
    return process.env.EXPO_PUSH_ENABLED === 'true';
  }

  async sendToUser(userId: string, notification: PushNotification): Promise<void> {
    if (!this.isEnabled()) {
      console.log('[Push] Disabled - would send:', { userId, notification });
      return;
    }

    try {
      const tokens = await prisma.pushToken.findMany({ where: { userId } });
      const validTokens = tokens.map(t => t.token).filter(token => Expo.isExpoPushToken(token));

      if (validTokens.length === 0) {
        console.log(`[Push] No valid Expo tokens for user ${userId}`);
        return;
      }

      await this.sendToTokens(validTokens, notification);
    } catch (error) {
      console.error('[Push] Error sending to user:', error);
    }
  }

  async sendToUsers(userIds: string[], notification: PushNotification): Promise<void> {
    if (!this.isEnabled()) {
      console.log('[Push] Disabled - would send:', { users: userIds.length, notification });
      return;
    }

    if (userIds.length === 0) return;

    try {
      const tokens = await prisma.pushToken.findMany({
        where: { userId: { in: userIds } },
      });

      const validTokens = tokens.map(t => t.token).filter(token => Expo.isExpoPushToken(token));
      if (validTokens.length === 0) return;

      await this.sendToTokens(validTokens, notification);
    } catch (error) {
      console.error('[Push] Error sending to users:', error);
    }
  }

  async sendToTokens(tokens: string[], notification: PushNotification): Promise<void> {
    if (!this.isEnabled()) {
      console.log('[Push] Disabled - would send:', { tokens: tokens.length, notification });
      return;
    }

    try {
      const messages: ExpoPushMessage[] = tokens.map((token) => ({
        to: token,
        sound: notification.sound ?? 'default',
        title: notification.title,
        body: notification.body,
        data: notification.data,
        badge: notification.badge,
      }));

      const chunks = expo.chunkPushNotifications(messages);
      const tickets: Array<{ ticket: ExpoPushTicket; token?: string }> = [];

      for (const chunk of chunks) {
        try {
          const ticketChunk = await expo.sendPushNotificationsAsync(chunk);
          tickets.push(
            ...ticketChunk.map((ticket, idx) => {
              const to = (chunk[idx] as any)?.to as string | string[] | undefined;
              return { ticket, token: Array.isArray(to) ? to[0] : to };
            })
          );
        } catch (error) {
          console.error('[Push] Error sending chunk:', error);
        }
      }

      for (const { ticket, token } of tickets) {
        if (ticket.status !== 'error') continue;

        console.error('[Push] Ticket error:', ticket.message);

        if (ticket.details?.error === 'DeviceNotRegistered' && token) {
          await prisma.pushToken.deleteMany({ where: { token } }).catch(() => { });
        }
      }
    } catch (error) {
      console.error('[Push] Error in sendToTokens:', error);
    }
  }

  templates = {
    liveSessionStarting: (sessionTitle: string, sessionId: string): PushNotification => ({
      title: 'Canli ders basliyor!',
      body: `${sessionTitle} 15 dakika icinde baslayacak.`,
      data: {
        type: 'live_session',
        sessionId,
        screen: `/live-session/${sessionId}`,
      },
    }),

    enrollment: (courseTitle: string, courseId: string): PushNotification => ({
      title: 'Kursa kaydoldunuz!',
      body: `"${courseTitle}" kursuna basariyla kaydoldunuz.`,
      data: {
        type: 'enrollment',
        courseId,
        screen: `/course/${courseId}`,
      },
    }),

    quizResult: (
      quizTitle: string,
      score: number,
      maxScore: number,
      quizId: string,
      attemptId?: string
    ): PushNotification => {
      const percentage = maxScore > 0 ? ((score / maxScore) * 100).toFixed(0) : '0';
      return {
        title: 'Quiz sonucun hazir',
        body: `"${quizTitle}" quizinden ${score}/${maxScore} (${percentage}%) aldin.`,
        data: {
          type: 'quiz_result',
          quizId,
          attemptId,
          score,
          maxScore,
          screen: `/quiz/${quizId}`,
        },
      };
    },

    quizDeadline: (quizTitle: string, quizId: string, hoursLeft: number): PushNotification => ({
      title: 'Quiz son tarih',
      body: `${quizTitle} ${hoursLeft} saat icinde sona eriyor!`,
      data: {
        type: 'quiz_deadline',
        quizId,
        screen: `/quiz/${quizId}`,
      },
    }),

    newContent: (courseTitle: string, contentTitle: string, courseId: string): PushNotification => ({
      title: 'Yeni icerik',
      body: `${courseTitle}: ${contentTitle}`,
      data: {
        type: 'new_content',
        courseId,
        screen: `/course/${courseId}`,
      },
    }),

    gradeAssigned: (quizTitle: string, score: number, maxScore: number, attemptId: string): PushNotification => ({
      title: 'Notun hazir',
      body: `${quizTitle}: ${score}/${maxScore}`,
      data: {
        type: 'grade_assigned',
        attemptId,
        screen: '/quizzes',
      },
    }),

    discussionReply: (courseTitle: string, replierName: string, discussionId: string): PushNotification => ({
      title: 'Yeni yorum',
      body: `${replierName} yanitladi: ${courseTitle}`,
      data: {
        type: 'discussion_reply',
        discussionId,
        screen: '/dashboard',
      },
    }),
  };
}

export const pushService = new PushNotificationService();

