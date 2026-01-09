import crypto from 'crypto';

const ALGORITHM = 'aes-256-cbc';
const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');
const IV_LENGTH = 16;

/**
 * Generate encryption key (run once, store in .env)
 */
export function generateEncryptionKey(): string {
    return crypto.randomBytes(32).toString('hex');
}

/**
 * Encrypt sensitive data using AES-256-CBC
 */
export function encrypt(text: string): string {
    if (!text) return text;

    try {
        const key = Buffer.from(ENCRYPTION_KEY, 'hex');
        const iv = crypto.randomBytes(IV_LENGTH);
        const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

        let encrypted = cipher.update(text, 'utf8', 'hex');
        encrypted += cipher.final('hex');

        // Return IV + encrypted data (IV needed for decryption)
        return iv.toString('hex') + ':' + encrypted;
    } catch (error) {
        console.error('Encryption error:', error);
        throw new Error('Failed to encrypt data');
    }
}

/**
 * Decrypt sensitive data using AES-256-CBC
 */
export function decrypt(text: string): string {
    if (!text || !text.includes(':')) return text;

    try {
        const key = Buffer.from(ENCRYPTION_KEY, 'hex');
        const textParts = text.split(':');
        const iv = Buffer.from(textParts[0], 'hex');
        const encryptedText = textParts[1];

        const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);

        let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
        decrypted += decipher.final('utf8');

        return decrypted;
    } catch (error) {
        console.error('Decryption error:', error);
        throw new Error('Failed to decrypt data');
    }
}

/**
 * Hash sensitive data (one-way, for comparison)
 */
export function hash(text: string): string {
    return crypto
        .createHash('sha256')
        .update(text)
        .digest('hex');
}

/**
 * Encrypt object fields (selective encryption)
 */
export function encryptFields<T extends Record<string, any>>(
    obj: T,
    fields: (keyof T)[]
): T {
    const encrypted = { ...obj };

    for (const field of fields) {
        if (encrypted[field] && typeof encrypted[field] === 'string') {
            encrypted[field] = encrypt(encrypted[field] as string) as any;
        }
    }

    return encrypted;
}

/**
 * Decrypt object fields
 */
export function decryptFields<T extends Record<string, any>>(
    obj: T,
    fields: (keyof T)[]
): T {
    const decrypted = { ...obj };

    for (const field of fields) {
        if (decrypted[field] && typeof decrypted[field] === 'string') {
            decrypted[field] = decrypt(decrypted[field] as string) as any;
        }
    }

    return decrypted;
}

/**
 * Validate encryption key
 */
export function validateEncryptionKey(): boolean {
    if (!process.env.ENCRYPTION_KEY) {
        console.warn('⚠️  ENCRYPTION_KEY not set in .env. Using temporary key.');
        console.warn('   Run: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
        return false;
    }

    const key = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');
    if (key.length !== 32) {
        console.error('❌ ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
        return false;
    }

    return true;
}
