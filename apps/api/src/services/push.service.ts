import { prisma } from '../lib/prisma';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';

interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, any>;
  sound?: 'default' | null;
}

class PushService {
  private enabled: boolean;

  constructor() {
    this.enabled = process.env.EXPO_PUSH_ENABLED === 'true';
  }

  async sendPush(userId: string, title: string, body: string, data?: Record<string, any>) {
    if (!this.enabled) {
      console.log('[Push] Disabled - would send:', { userId, title, body });
      return;
    }

    try {
      const tokens = await prisma.pushToken.findMany({
        where: { userId },
      });

      if (tokens.length === 0) {
        console.log('[Push] No tokens for user:', userId);
        return;
      }

      const messages: PushMessage[] = tokens.map(t => ({
        to: t.token,
        title,
        body,
        data,
        sound: 'default',
      }));

      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(process.env.EXPO_ACCESS_TOKEN && {
            'Authorization': `Bearer ${process.env.EXPO_ACCESS_TOKEN}`,
          }),
        },
        body: JSON.stringify(messages),
      });

      const result = await response.json();

      // Handle invalid tokens
      if (result.data) {
        for (let i = 0; i < result.data.length; i++) {
          const ticket = result.data[i];
          if (ticket.status === 'error' && ticket.details?.error === 'DeviceNotRegistered') {
            // Remove invalid token
            await prisma.pushToken.delete({
              where: { token: tokens[i].token },
            }).catch(() => {});
          }
        }
      }

      console.log('[Push] Sent to', tokens.length, 'devices');
    } catch (error) {
      console.error('[Push] Error:', error);
    }
  }

  async sendEnrollmentNotification(userId: string, courseName: string) {
    await this.sendPush(
      userId,
      'Kursa Kaydoldunuz! 🎓',
      `"${courseName}" kursuna başarıyla kaydoldunuz.`,
      { type: 'enrollment', courseName }
    );
  }

  async sendQuizResultNotification(userId: string, quizTitle: string, score: number, maxScore: number) {
    const percentage = maxScore > 0 ? ((score / maxScore) * 100).toFixed(0) : '0';
    await this.sendPush(
      userId,
      'Quiz Sonucunuz 📝',
      `"${quizTitle}" quizinden ${score}/${maxScore} (${percentage}%) aldınız.`,
      { type: 'quiz_result', quizTitle, score, maxScore }
    );
  }
}

export const pushService = new PushService();
