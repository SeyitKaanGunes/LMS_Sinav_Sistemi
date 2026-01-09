import crypto from 'crypto';
import QRCode from 'qrcode';

// Simple TOTP implementation (no external dependency)
class TwoFactorService {
  private readonly DIGITS = 6;
  private readonly PERIOD = 30;
  private readonly ALGORITHM = 'sha1';

  generateSecret(): string {
    // Generate 20 bytes of random data and encode as base32
    const buffer = crypto.randomBytes(20);
    return this.base32Encode(buffer);
  }

  /**
   * Generate secret with QR code and backup codes
   */
  async generateSecretWithQR(email: string, issuer: string = 'MiniLMS'): Promise<{
    secret: string;
    qrCode: string;
    backupCodes: string[];
  }> {
    const secret = this.generateSecret();
    const otpAuthUrl = this.generateQRCodeUri(secret, email, issuer);
    const qrCode = await QRCode.toDataURL(otpAuthUrl);
    const backupCodes = this.generateBackupCodes();

    return {
      secret,
      qrCode,
      backupCodes,
    };
  }

  /**
   * Generate backup codes (8-digit codes)
   */
  generateBackupCodes(count: number = 10): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      const code = crypto.randomInt(0, 100000000).toString().padStart(8, '0');
      codes.push(code);
    }
    return codes;
  }

  generateQRCodeUri(secret: string, email: string, issuer: string = 'MiniLMS'): string {
    const encodedIssuer = encodeURIComponent(issuer);
    const encodedEmail = encodeURIComponent(email);
    return `otpauth://totp/${encodedIssuer}:${encodedEmail}?secret=${secret}&issuer=${encodedIssuer}&algorithm=SHA1&digits=${this.DIGITS}&period=${this.PERIOD}`;
  }

  verifyToken(secret: string, token: string): boolean {
    // Allow 1 period before and after for clock drift
    for (let i = -1; i <= 1; i++) {
      const expectedToken = this.generateToken(secret, i);
      if (this.timingSafeEqual(token, expectedToken)) {
        return true;
      }
    }
    return false;
  }

  private generateToken(secret: string, offset: number = 0): string {
    const counter = Math.floor(Date.now() / 1000 / this.PERIOD) + offset;
    const counterBuffer = Buffer.alloc(8);
    counterBuffer.writeBigInt64BE(BigInt(counter));

    const key = this.base32Decode(secret);
    const hmac = crypto.createHmac(this.ALGORITHM, key);
    hmac.update(counterBuffer);
    const hash = hmac.digest();

    const offset_val = hash[hash.length - 1] & 0x0f;
    const code =
      ((hash[offset_val] & 0x7f) << 24) |
      ((hash[offset_val + 1] & 0xff) << 16) |
      ((hash[offset_val + 2] & 0xff) << 8) |
      (hash[offset_val + 3] & 0xff);

    const otp = code % Math.pow(10, this.DIGITS);
    return otp.toString().padStart(this.DIGITS, '0');
  }

  private base32Encode(buffer: Buffer): string {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    let result = '';
    let bits = 0;
    let value = 0;

    for (const byte of buffer) {
      value = (value << 8) | byte;
      bits += 8;
      while (bits >= 5) {
        result += alphabet[(value >>> (bits - 5)) & 0x1f];
        bits -= 5;
      }
    }

    if (bits > 0) {
      result += alphabet[(value << (5 - bits)) & 0x1f];
    }

    return result;
  }

  private base32Decode(str: string): Buffer {
    const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    const cleanedStr = str.toUpperCase().replace(/[^A-Z2-7]/g, '');

    let bits = 0;
    let value = 0;
    const output: number[] = [];

    for (const char of cleanedStr) {
      const idx = alphabet.indexOf(char);
      if (idx === -1) continue;

      value = (value << 5) | idx;
      bits += 5;

      if (bits >= 8) {
        output.push((value >>> (bits - 8)) & 0xff);
        bits -= 8;
      }
    }

    return Buffer.from(output);
  }

  private timingSafeEqual(a: string, b: string): boolean {
    if (a.length !== b.length) return false;

    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);

    return crypto.timingSafeEqual(bufA, bufB);
  }

  encryptSecret(secret: string): string {
    const key = process.env.TWO_FACTOR_ENCRYPTION_KEY || process.env.JWT_ACCESS_SECRET || 'default-key';
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', crypto.scryptSync(key, 'salt', 32), iv);

    let encrypted = cipher.update(secret, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    return iv.toString('hex') + ':' + encrypted;
  }

  decryptSecret(encrypted: string): string {
    // Backward-compatible: if secret isn't in "iv:ciphertext" format, treat it as plain.
    if (!encrypted.includes(':')) return encrypted;

    const key = process.env.TWO_FACTOR_ENCRYPTION_KEY || process.env.JWT_ACCESS_SECRET || 'default-key';
    const [ivHex, encryptedData] = encrypted.split(':');
    if (!ivHex || !encryptedData) return encrypted;
    const iv = Buffer.from(ivHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-cbc', crypto.scryptSync(key, 'salt', 32), iv);

    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }
}

export const twoFactorService = new TwoFactorService();
