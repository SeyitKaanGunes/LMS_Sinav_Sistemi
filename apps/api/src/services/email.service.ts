import { Resend } from 'resend';
import nodemailer from 'nodemailer';

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

type EmailProvider = 'resend' | 'smtp' | 'console';

class EmailService {
  private resend: Resend | null = null;
  private smtpTransporter: nodemailer.Transporter | null = null;
  private provider: EmailProvider = 'console';
  private fromEmail: string;

  constructor() {
    this.fromEmail = process.env.EMAIL_FROM || 'Mini LMS <noreply@minilms.local>';
    this.initProvider();
  }

  private initProvider() {
    // Priority 1: SMTP (most common for self-hosted)
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      this.initSMTP();
      return;
    }

    // Priority 2: Resend API
    if (process.env.RESEND_API_KEY) {
      this.initResend();
      return;
    }

    // Fallback: Console logging
    console.log('[Email] No email provider configured. Emails will be logged to console.');
    console.log('[Email] To enable email, set either:');
    console.log('        - SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS (for SMTP)');
    console.log('        - RESEND_API_KEY (for Resend API)');
    this.provider = 'console';
  }

  private initSMTP() {
    try {
      const port = parseInt(process.env.SMTP_PORT || '587', 10);
      const secure = process.env.SMTP_SECURE === 'true' || port === 465;

      this.smtpTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS,
        },
        // TLS options for self-signed certs in development
        tls: {
          rejectUnauthorized: process.env.NODE_ENV === 'production',
        },
      });

      // Verify connection
      this.smtpTransporter.verify((error) => {
        if (error) {
          console.error('[Email] SMTP connection failed:', error.message);
          console.log('[Email] Falling back to console logging.');
          this.provider = 'console';
          this.smtpTransporter = null;
        } else {
          console.log('[Email] SMTP configured successfully.');
          console.log(`[Email] SMTP Host: ${process.env.SMTP_HOST}:${port}`);
        }
      });

      this.provider = 'smtp';
    } catch (error) {
      console.error('[Email] SMTP initialization error:', error);
      this.provider = 'console';
    }
  }

  private initResend() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      this.provider = 'console';
      return;
    }

    this.resend = new Resend(apiKey);
    this.provider = 'resend';
    console.log('[Email] Resend API configured successfully.');
  }

  async sendEmail(options: EmailOptions): Promise<boolean> {
    switch (this.provider) {
      case 'smtp':
        return this.sendViaSMTP(options);
      case 'resend':
        return this.sendViaResend(options);
      default:
        return this.logToConsole(options);
    }
  }

  private async sendViaSMTP(options: EmailOptions): Promise<boolean> {
    if (!this.smtpTransporter) {
      return this.logToConsole(options);
    }

    try {
      const info = await this.smtpTransporter.sendMail({
        from: this.fromEmail,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      console.log(`[Email] Sent via SMTP to ${options.to}: ${options.subject} (ID: ${info.messageId})`);
      return true;
    } catch (error: any) {
      console.error('[Email] SMTP send failed:', error.message);
      // Log to console as fallback
      return this.logToConsole(options);
    }
  }

  private async sendViaResend(options: EmailOptions): Promise<boolean> {
    if (!this.resend) {
      return this.logToConsole(options);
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
        return this.logToConsole(options);
      }

      console.log(`[Email] Sent via Resend to ${options.to}: ${options.subject} (ID: ${data?.id})`);
      return true;
    } catch (error) {
      console.error('[Email] Resend send failed:', error);
      return this.logToConsole(options);
    }
  }

  private logToConsole(options: EmailOptions): boolean {
    console.log('');
    console.log('╔' + '═'.repeat(58) + '╗');
    console.log('║  📧 EMAIL (Console Mode - Not Actually Sent)            ║');
    console.log('╠' + '═'.repeat(58) + '╣');
    console.log(`║  From: ${this.fromEmail.substring(0, 48).padEnd(48)} ║`);
    console.log(`║  To: ${options.to.substring(0, 50).padEnd(50)} ║`);
    console.log(`║  Subject: ${options.subject.substring(0, 45).padEnd(45)} ║`);
    console.log('╠' + '═'.repeat(58) + '╣');

    // Extract important links from HTML
    const linkMatches = options.html.match(/href="([^"]+)"/g);
    if (linkMatches) {
      console.log('║  🔗 Links:                                               ║');
      linkMatches.slice(0, 3).forEach(match => {
        const url = match.replace('href="', '').replace('"', '');
        if (url.includes('verify') || url.includes('reset') || url.includes('token')) {
          console.log(`║  ${url.substring(0, 55).padEnd(55)} ║`);
        }
      });
    }

    console.log('╚' + '═'.repeat(58) + '╝');
    console.log('');

    return true; // Return true so the app continues working
  }

  // Get current provider status
  getStatus(): { provider: EmailProvider; configured: boolean } {
    return {
      provider: this.provider,
      configured: this.provider !== 'console',
    };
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
    const webBaseUrl = process.env.WEB_URL || 'http://localhost:3000';
    const verifyUrl = `${webBaseUrl}/verify-email?token=${verificationToken}`;
    const appScheme = process.env.MOBILE_APP_SCHEME || 'minilms';
    const appVerifyUrl = `${appScheme}://verify-email?token=${verificationToken}`;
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
            Email Adresimi Doğrula (Web)
          </a>
        </p>
        <p style="margin-top: 12px;">
          <a href="${appVerifyUrl}"
             style="background-color: #0ea5e9; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px;">
            Uygulamada Aç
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
    const text = `Merhaba ${userName}, email adresinizi doğrulamak için:\nWeb: ${verifyUrl}\nUygulama: ${appVerifyUrl}`;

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
