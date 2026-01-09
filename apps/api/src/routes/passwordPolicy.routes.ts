import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { authenticate } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { logAudit } from '../lib/audit';
import {
    DEFAULT_PASSWORD_POLICY,
    validatePasswordPolicy,
    calculatePasswordStrength,
    isPasswordInHistory,
    isPasswordExpired,
    getPasswordExpirationDate,
} from '../lib/passwordPolicy';

const router = Router();

/**
 * GET /api/password-policy - Get password policy
 */
router.get('/', (req: Request, res: Response) => {
    res.json(DEFAULT_PASSWORD_POLICY);
});

/**
 * POST /api/password-policy/validate - Validate password
 */
router.post('/validate', (req: Request, res: Response, next: NextFunction) => {
    try {
        const { password } = req.body;

        if (!password) {
            throw new AppError(400, 'Password is required');
        }

        const validation = validatePasswordPolicy(password);
        const strength = calculatePasswordStrength(password);

        res.json({
            valid: validation.valid,
            errors: validation.errors,
            strength,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/password-policy/change - Change password
 */
router.post('/change', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;
        const { currentPassword, newPassword } = req.body;

        if (!currentPassword || !newPassword) {
            throw new AppError(400, 'Current and new password are required');
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new AppError(404, 'User not found');
        }

        // Verify current password
        const validPassword = await bcrypt.compare(currentPassword, user.passwordHash || '');
        if (!validPassword) {
            throw new AppError(401, 'Current password is incorrect');
        }

        // Validate new password
        const validation = validatePasswordPolicy(newPassword);
        if (!validation.valid) {
            throw new AppError(400, validation.errors.join(', '));
        }

        // Check password history
        const inHistory = await isPasswordInHistory(
            newPassword,
            user.passwordHistory || [],
            bcrypt.compare
        );

        if (inHistory) {
            throw new AppError(
                400,
                `Cannot reuse one of your last ${DEFAULT_PASSWORD_POLICY.historyCount} passwords`
            );
        }

        // Hash new password
        const newPasswordHash = await bcrypt.hash(newPassword, 10);

        // Update password history
        const updatedHistory = [newPasswordHash, ...(user.passwordHistory || [])].slice(
            0,
            DEFAULT_PASSWORD_POLICY.historyCount
        );

        // Calculate expiration date
        const passwordChangedAt = new Date();
        const passwordExpiresAt = getPasswordExpirationDate(
            passwordChangedAt,
            DEFAULT_PASSWORD_POLICY.expirationDays
        );

        // Update user
        await prisma.user.update({
            where: { id: userId },
            data: {
                passwordHash: newPasswordHash,
                passwordHistory: updatedHistory,
                passwordChangedAt,
                passwordExpiresAt,
            },
        });

        await logAudit('PASSWORD_CHANGED', userId, {});

        res.json({
            message: 'Password changed successfully',
            expiresAt: passwordExpiresAt,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/password-policy/status - Get password status
 */
router.get('/status', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                passwordChangedAt: true,
                passwordExpiresAt: true,
            },
        });

        const expired = user?.passwordChangedAt
            ? isPasswordExpired(user.passwordChangedAt, DEFAULT_PASSWORD_POLICY.expirationDays)
            : false;

        const daysUntilExpiration = user?.passwordExpiresAt
            ? Math.ceil((user.passwordExpiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
            : null;

        res.json({
            passwordChangedAt: user?.passwordChangedAt,
            passwordExpiresAt: user?.passwordExpiresAt,
            expired,
            daysUntilExpiration,
            expirationPolicy: DEFAULT_PASSWORD_POLICY.expirationDays,
        });
    } catch (error) {
        next(error);
    }
});

export default router;
