import { Resend } from 'resend';

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

class EmailService {
  private resend: Resend | null = null;
  private isConfigured: boolean = false;
  private fromEmail: string;

  constructor() {
    this.fromEmail = process.env.EMAIL_FROM || 'Mini LMS <noreply@minilms.local>';
    this.initResend();
  }

  private initResend() {
    const apiKey = process.env.RESEND_API_KEY;

    if (!apiKey) {
      console.log('[Email] RESEND_API_KEY not configured. Emails will be logged to console.');
      this.isConfigured = false;
      return;
    }

    this.resend = new Resend(apiKey);
    this.isConfigured = true;
    console.log('[Email] Resend configured successfully.');
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    if (!this.isConfigured || !this.resend) {
      // Fallback: log to console
      console.log('='.repeat(50));
      console.log('[Email] Would send email:');
      console.log(`  From: ${this.fromEmail}`);
      console.log(`  To: ${options.to}`);
      console.log(`  Subject: ${options.subject}`);
      console.log(`  Body: ${options.text || options.html.replace(/<[^>]*>/g, '')}`);
      console.log('='.repeat(50));
      return true;
    }

    try {
      const { data, error } = await this.resend.emails.send({
        from: this.fromEmail,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      if (error) {
        console.error('[Email] Resend error:', error);
        return false;
      }

      console.log(`[Email] Sent to ${options.to}: ${options.subject} (ID: ${data?.id})`);
      return true;
    } catch (error) {
      console.error('[Email] Failed to send:', error);
      return false;
    }
  }

  // Email Templates

  async sendEnrollmentNotification(
    userEmail: string,
    userName: string,
    courseTitle: string
  ): Promise<boolean> {
    const subject = `Kursa Kayıt Onayı: ${courseTitle}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Merhaba ${userName},</h2>
        <p>
          <strong>${courseTitle}</strong> kursuna başarıyla kaydoldunuz.
        </p>
        <p>
          Şimdi kursa erişebilir ve içerikleri görüntülemeye başlayabilirsiniz.
        </p>
        <p style="margin-top: 24px;">
          <a href="${process.env.WEB_URL || 'http://localhost:3000'}/courses"
             style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
            Kursa Git
          </a>
        </p>
        <hr style="margin-top: 32px; border: none; border-top: 1px solid #e5e7eb;" />
        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta Mini LMS tarafından otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;
    const text = `Merhaba ${userName}, ${courseTitle} kursuna başarıyla kaydoldunuz.`;

    return this.sendEmail({ to: userEmail, subject, html, text });
  }

  async sendQuizSubmissionNotification(
    userEmail: string,
    userName: string,
    quizTitle: string,
    courseTitle: string,
    score: number,
    maxScore: number,
    percentage: string
  ): Promise<boolean> {
    const passed = parseFloat(percentage) >= 70;
    const subject = `Quiz Sonucu: ${quizTitle}`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Merhaba ${userName},</h2>
        <p>
          <strong>${courseTitle}</strong> kursundaki <strong>${quizTitle}</strong> quizini tamamladınız.
        </p>
        <div style="background-color: ${passed ? '#dcfce7' : '#fee2e2'}; padding: 16px; border-radius: 8px; margin: 16px 0;">
          <p style="margin: 0; font-size: 24px; font-weight: bold; color: ${passed ? '#166534' : '#991b1b'};">
            %${percentage}
          </p>
          <p style="margin: 4px 0 0 0; color: #374151;">
            ${score} / ${maxScore} puan
          </p>
        </div>
        <p>
          ${passed
            ? 'Tebrikler! Başarıyla geçtiniz.'
            : 'Daha fazla çalışarak tekrar deneyebilirsiniz.'}
        </p>
        <p style="margin-top: 24px;">
          <a href="${process.env.WEB_URL || 'http://localhost:3000'}/courses"
             style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
            Kursa Dön
          </a>
        </p>
        <hr style="margin-top: 32px; border: none; border-top: 1px solid #e5e7eb;" />
        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta Mini LMS tarafından otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;
    const text = `Merhaba ${userName}, ${quizTitle} quizini tamamladınız. Sonuç: ${score}/${maxScore} (%${percentage})`;

    return this.sendEmail({ to: userEmail, subject, html, text });
  }

  async sendVerificationEmail(
    userEmail: string,
    userName: string,
    verificationToken: string
  ): Promise<boolean> {
    const verifyUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/verify-email?token=${verificationToken}`;
    const subject = 'Email Adresinizi Doğrulayın';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Hoş Geldiniz ${userName}!</h2>
        <p>
          Mini LMS'e kayıt olduğunuz için teşekkürler. Hesabınızı aktifleştirmek için lütfen email adresinizi doğrulayın.
        </p>
        <p style="margin-top: 24px;">
          <a href="${verifyUrl}"
             style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
            Email Adresimi Doğrula
          </a>
        </p>
        <p style="margin-top: 16px; color: #6b7280; font-size: 14px;">
          Bu link 24 saat içinde geçerliliğini yitirecektir.
        </p>
        <p style="color: #6b7280; font-size: 14px;">
          Eğer bu hesabı siz oluşturmadıysanız, bu e-postayı görmezden gelebilirsiniz.
        </p>
        <hr style="margin-top: 32px; border: none; border-top: 1px solid #e5e7eb;" />
        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta Mini LMS tarafından otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;
    const text = `Merhaba ${userName}, email adresinizi doğrulamak için şu linke tıklayın: ${verifyUrl}`;

    return this.sendEmail({ to: userEmail, subject, html, text });
  }

  async sendPasswordResetEmail(
    userEmail: string,
    userName: string,
    resetToken: string
  ): Promise<boolean> {
    const resetUrl = `${process.env.WEB_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;
    const subject = 'Şifre Sıfırlama Talebi';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #2563eb;">Merhaba ${userName},</h2>
        <p>
          Şifre sıfırlama talebinde bulundunuz. Şifrenizi sıfırlamak için aşağıdaki butona tıklayın.
        </p>
        <p style="margin-top: 24px;">
          <a href="${resetUrl}"
             style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
            Şifremi Sıfırla
          </a>
        </p>
        <p style="margin-top: 16px; color: #6b7280; font-size: 14px;">
          Bu link 1 saat içinde geçerliliğini yitirecektir.
        </p>
        <p style="color: #6b7280; font-size: 14px;">
          Eğer bu talebi siz yapmadıysanız, bu e-postayı görmezden gelebilirsiniz.
        </p>
        <hr style="margin-top: 32px; border: none; border-top: 1px solid #e5e7eb;" />
        <p style="color: #6b7280; font-size: 14px;">
          Bu e-posta Mini LMS tarafından otomatik olarak gönderilmiştir.
        </p>
      </div>
    `;
    const text = `Merhaba ${userName}, şifrenizi sıfırlamak için şu linke tıklayın: ${resetUrl}`;

    return this.sendEmail({ to: userEmail, subject, html, text });
  }
}

// Singleton instance
export const emailService = new EmailService();
