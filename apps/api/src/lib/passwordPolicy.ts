/**
 * Password Policy Configuration
 */
export interface PasswordPolicy {
    minLength: number;
    requireUppercase: boolean;
    requireLowercase: boolean;
    requireNumbers: boolean;
    requireSpecial: boolean;
    historyCount: number;
    expirationDays: number;
}

/**
 * Default password policy
 */
export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
    minLength: 8,
    requireUppercase: true,
    requireLowercase: true,
    requireNumbers: true,
    requireSpecial: true,
    historyCount: 5,
    expirationDays: 90,
};

/**
 * Validate password against policy
 */
export function validatePasswordPolicy(
    password: string,
    policy: PasswordPolicy = DEFAULT_PASSWORD_POLICY
): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (password.length < policy.minLength) {
        errors.push(`Password must be at least ${policy.minLength} characters long`);
    }

    if (policy.requireUppercase && !/[A-Z]/.test(password)) {
        errors.push('Password must contain at least one uppercase letter');
    }

    if (policy.requireLowercase && !/[a-z]/.test(password)) {
        errors.push('Password must contain at least one lowercase letter');
    }

    if (policy.requireNumbers && !/[0-9]/.test(password)) {
        errors.push('Password must contain at least one number');
    }

    if (policy.requireSpecial && !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password)) {
        errors.push('Password must contain at least one special character');
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Calculate password strength (0-100)
 */
export function calculatePasswordStrength(password: string): number {
    let strength = 0;

    // Length
    if (password.length >= 8) strength += 20;
    if (password.length >= 12) strength += 10;
    if (password.length >= 16) strength += 10;

    // Character types
    if (/[a-z]/.test(password)) strength += 15;
    if (/[A-Z]/.test(password)) strength += 15;
    if (/[0-9]/.test(password)) strength += 15;
    if (/[!@#$%^&*]/.test(password)) strength += 15;

    return Math.min(strength, 100);
}

/**
 * Check if password is in history
 */
export async function isPasswordInHistory(
    newPassword: string,
    passwordHistory: string[],
    bcryptCompare: (password: string, hash: string) => Promise<boolean>
): Promise<boolean> {
    for (const oldHash of passwordHistory) {
        const matches = await bcryptCompare(newPassword, oldHash);
        if (matches) {
            return true;
        }
    }
    return false;
}

/**
 * Check if password is expired
 */
export function isPasswordExpired(
    passwordChangedAt: Date | null,
    expirationDays: number
): boolean {
    if (!passwordChangedAt) return false;

    const expirationDate = new Date(passwordChangedAt);
    expirationDate.setDate(expirationDate.getDate() + expirationDays);

    return new Date() > expirationDate;
}

/**
 * Get password expiration date
 */
export function getPasswordExpirationDate(
    passwordChangedAt: Date,
    expirationDays: number
): Date {
    const expirationDate = new Date(passwordChangedAt);
    expirationDate.setDate(expirationDate.getDate() + expirationDays);
    return expirationDate;
}
