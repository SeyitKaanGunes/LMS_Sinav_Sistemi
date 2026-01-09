import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { twoFactorService } from '../services/twoFactor.service';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { logAudit } from '../lib/audit';

const router = Router();

/**
 * POST /api/2fa/enable - Enable 2FA for user
 */
router.post('/enable', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new AppError(404, 'User not found');
        }

        if (user.twoFactorEnabled) {
            throw new AppError(400, '2FA is already enabled');
        }

        // Generate secret and QR code
        const result = await twoFactorService.generateSecretWithQR(user.email);

        // Save secret (encrypted, not activated yet - requires verification)
        const encryptedSecret = twoFactorService.encryptSecret(result.secret);
        await prisma.user.update({
            where: { id: userId },
            data: {
                twoFactorSecret: encryptedSecret,
            },
        });

        res.json({
            secret: result.secret,
            qrCode: result.qrCode,
            backupCodes: result.backupCodes,
            message: 'Scan the QR code with your authenticator app and verify to enable 2FA',
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/2fa/verify - Verify and activate 2FA
 */
router.post('/verify', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;
        const { token, backupCodes } = req.body;

        if (!token) {
            throw new AppError(400, 'Verification token is required');
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.twoFactorSecret) {
            throw new AppError(400, '2FA setup not initiated');
        }

        // Verify token
        const secret = twoFactorService.decryptSecret(user.twoFactorSecret);
        const isValid = twoFactorService.verifyToken(secret, token);
        if (!isValid) {
            throw new AppError(400, 'Invalid verification token');
        }

        // Activate 2FA
        await prisma.user.update({
            where: { id: userId },
            data: {
                twoFactorEnabled: true,
                backupCodes: backupCodes || [],
            },
        });

        await logAudit('2FA_ENABLED', userId, {});

        res.json({
            message: '2FA successfully enabled',
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/2fa/disable - Disable 2FA
 */
router.post('/disable', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;
        const { password, token } = req.body;

        if (!password) {
            throw new AppError(400, 'Password is required to disable 2FA');
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user) {
            throw new AppError(404, 'User not found');
        }

        // Verify password
        const bcrypt = await import('bcryptjs');
        const validPassword = await bcrypt.compare(password, user.passwordHash || '');
        if (!validPassword) {
            throw new AppError(401, 'Invalid password');
        }

        // If 2FA is enabled, require token
        if (user.twoFactorEnabled && user.twoFactorSecret) {
            if (!token) {
                throw new AppError(400, '2FA token is required');
            }

            const secret = twoFactorService.decryptSecret(user.twoFactorSecret);
            const isValid = twoFactorService.verifyToken(secret, token);
            if (!isValid) {
                throw new AppError(400, 'Invalid 2FA token');
            }
        }

        // Disable 2FA
        await prisma.user.update({
            where: { id: userId },
            data: {
                twoFactorEnabled: false,
                twoFactorSecret: null,
                backupCodes: [],
            },
        });

        await logAudit('2FA_DISABLED', userId, {});

        res.json({
            message: '2FA successfully disabled',
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/2fa/verify-login - Verify 2FA token during login
 */
router.post('/verify-login', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { token, userId } = req.body;

        if (!token || !userId) {
            throw new AppError(400, 'Token and userId are required');
        }

        const user = await prisma.user.findUnique({ where: { id: userId } });
        if (!user || !user.twoFactorSecret || !user.twoFactorEnabled) {
            throw new AppError(400, '2FA not enabled for this user');
        }

        // Verify token or backup code
        const secret = twoFactorService.decryptSecret(user.twoFactorSecret);
        let isValid = twoFactorService.verifyToken(secret, token);

        if (!isValid && user.backupCodes.includes(token)) {
            // Valid backup code - remove it
            isValid = true;
            await prisma.user.update({
                where: { id: userId },
                data: {
                    backupCodes: user.backupCodes.filter(code => code !== token),
                },
            });
        }

        if (!isValid) {
            throw new AppError(401, 'Invalid 2FA token');
        }

        res.json({
            valid: true,
            message: '2FA verification successful',
        });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/2fa/status - Get 2FA status
 */
router.get('/status', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                twoFactorEnabled: true,
                backupCodes: true,
            },
        });

        res.json({
            enabled: user?.twoFactorEnabled || false,
            backupCodesCount: user?.backupCodes?.length || 0,
        });
    } catch (error) {
        next(error);
    }
});

export default router;
