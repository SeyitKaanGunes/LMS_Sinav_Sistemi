import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import xss from 'xss';

const router = Router();

/**
 * POST /api/users/me/consent - Record user consent
 */
router.post('/me/consent', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { consentType } = req.body;

        if (!consentType) {
            throw new AppError(400, 'Consent type is required');
        }

        const consent = await prisma.userConsent.create({
            data: {
                userId: (req as any).user!.id,
                consentType,
                consented: true,
                ipAddress: req.ip || null,
                userAgent: req.headers['user-agent'] || null,
            },
        });

        res.json({ consent });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/users/me/data-export - Export user data (GDPR/KVKK)
 */
router.get('/me/data-export', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = (req as any).user!.id;

        const userData = await prisma.user.findUnique({
            where: { id: userId },
            include: {
                enrollments: {
                    include: {
                        course: { select: { id: true, title: true } }
                    }
                },
                attempts: {
                    include: {
                        quiz: { select: { id: true, title: true } },
                        answers: true,
                    }
                },
                notifications: true,
                uploadedSCORMPackages: true,
                scormAttempts: true,
                h5pAttempts: true,
                ltiLaunches: true,
                createdBbbMeetings: true,
                calendarEvents: true,
            },
        });

        if (!userData) {
            throw new AppError(404, 'User not found');
        }

        // Remove sensitive data
        const { passwordHash, verificationToken, ...safeData } = userData;

        res.json({
            message: 'User data export',
            data: safeData,
            exportedAt: new Date().toISOString(),
        });
    } catch (error) {
        next(error);
    }
});

/**
 * DELETE /api/users/me/account - Delete user account (GDPR right to be forgotten)
 */
router.delete('/me/account', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = (req as any).user!.id;
        const { confirmPassword } = req.body;

        if (!confirmPassword) {
            throw new AppError(400, 'Password confirmation required');
        }

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { passwordHash: true },
        });

        const bcrypt = require('bcryptjs');
        const validPassword = await bcrypt.compare(confirmPassword, user?.passwordHash);

        if (!validPassword) {
            throw new AppError(401, 'Invalid password');
        }

        // Anonymize user instead of delete (preserve educational records)
        const anonymousId = `deleted-${Date.now()}`;
        await prisma.user.update({
            where: { id: userId },
            data: {
                email: `${anonymousId}@anonymized.local`,
                name: 'Deleted User',
                passwordHash: '',
                role: 'STUDENT',
                emailVerified: false,
                googleId: null,
                microsoftId: null,
                isSamlUser: false,
                isLdapUser: false,
                googleCalendarToken: null,
            },
        });

        res.json({ message: 'Account deleted successfully' });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/users/me/consents - Get user consents
 */
router.get('/me/consents', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const consents = await prisma.userConsent.findMany({
            where: {
                userId: (req as any).user!.id,
                revokedAt: null,
            },
            orderBy: { consentedAt: 'desc' },
        });

        res.json({ consents });
    } catch (error) {
        next(error);
    }
});

export default router;
