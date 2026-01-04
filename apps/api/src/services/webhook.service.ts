interface WebhookPayload {
  text: string;
  username?: string;
  icon_emoji?: string;
}

class WebhookService {
  private enabled: boolean;
  private url: string | null;

  constructor() {
    this.enabled = process.env.WEBHOOK_ENABLED === 'true';
    this.url = process.env.WEBHOOK_URL || null;
  }

  async send(message: string) {
    if (!this.enabled || !this.url) {
      console.log('[Webhook] Disabled - would send:', message);
      return;
    }

    try {
      const payload: WebhookPayload = {
        text: message,
        username: 'Mini LMS',
        icon_emoji: ':books:',
      };

      const response = await fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        console.error('[Webhook] Failed:', response.status);
      } else {
        console.log('[Webhook] Sent successfully');
      }
    } catch (error) {
      console.error('[Webhook] Error:', error);
    }
  }

  async sendEnrollmentNotification(studentName: string, courseName: string) {
    await this.send(`📚 *${studentName}* enrolled in course: *${courseName}*`);
  }

  async sendQuizSubmissionNotification(
    studentName: string,
    quizTitle: string,
    courseName: string,
    score: number,
    maxScore: number
  ) {
    const percentage = maxScore > 0 ? ((score / maxScore) * 100).toFixed(1) : '0';
    await this.send(
      `📝 *${studentName}* submitted quiz *${quizTitle}* in *${courseName}*\n` +
      `Score: ${score}/${maxScore} (${percentage}%)`
    );
  }
}

export const webhookService = new WebhookService();
