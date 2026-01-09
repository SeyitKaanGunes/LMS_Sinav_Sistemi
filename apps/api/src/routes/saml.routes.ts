import { Router, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import { samlService } from '../services/saml.service';
import { generateAccessToken, generateRefreshToken, getRefreshTokenExpiry } from '../lib/jwt';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// GET /api/auth/saml/:configId/login - Initiate SAML SSO login
router.get('/:configId/login', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { configId } = req.params;

        // Load config to verify it's enabled
        const config = await prisma.samlConfig.findUnique({
            where: { id: configId },
        });

        if (!config) {
            throw new AppError(404, 'SAML configuration not found');
        }

        if (!config.enabled) {
            throw new AppError(403, 'SAML configuration is disabled');
        }

        // Get SAML strategy
        const strategy = await samlService.getStrategy(configId);

        // Create passport authenticate with this strategy
        const authenticate = passport.authenticate(strategy as any, {
            failureRedirect: `${process.env.WEB_URL || 'http://localhost:3000'}/login?error=saml_init_failed`,
        });

        authenticate(req, res, next);
    } catch (error) {
        next(error);
    }
});

// POST /api/auth/saml/callback - SAML Assertion Consumer Service (ACS)
router.post('/callback', async (req: Request, res: Response, next: NextFunction) => {
    try {
        // Extract RelayState to determine config (if set during login)
        const relayState = req.body.RelayState;

        // For now, assume single config or extract from assertion
        // In production, use RelayState to track configId
        const configs = await prisma.samlConfig.findMany({
            where: { enabled: true },
            take: 1,
        });

        if (configs.length === 0) {
            throw new AppError(500, 'No active SAML configuration found');
        }

        const configId = configs[0].id;
        const strategy = await samlService.getStrategy(configId);

        // Authenticate with SAML strategy
        const authenticate = passport.authenticate(
            strategy as any,
            {
                failureRedirect: `${process.env.WEB_URL || 'http://localhost:3000'}/login?error=saml_auth_failed`,
                session: false,
            },
            async (err: any, user: any, info: any) => {
                if (err || !user) {
                    console.error('SAML authentication error:', err || info);
                    return res.redirect(
                        `${process.env.WEB_URL || 'http://localhost:3000'}/login?error=saml_failed`
                    );
                }

                try {
                    // Generate JWT tokens
                    const payload = { userId: user.id, email: user.email, role: user.role };
                    const accessToken = generateAccessToken(payload);
                    const refreshToken = generateRefreshToken(payload);

                    // Store refresh token
                    await prisma.refreshToken.create({
                        data: {
                            token: refreshToken,
                            userId: user.id,
                            expiresAt: getRefreshTokenExpiry(),
                        },
                    });

                    await logAudit('USER_LOGIN_SAML', user.id, {
                        email: user.email,
                        configId,
                        samlNameId: user.samlNameId,
                    });

                    // Redirect to frontend with tokens
                    const redirectUrl = `${process.env.WEB_URL || 'http://localhost:3000'
                        }/auth/callback?token=${accessToken}&refresh=${refreshToken}`;

                    res.redirect(redirectUrl);
                } catch (error) {
                    console.error('Token generation error:', error);
                    res.redirect(
                        `${process.env.WEB_URL || 'http://localhost:3000'}/login?error=token_failed`
                    );
                }
            }
        );

        authenticate(req, res, next);
    } catch (error) {
        next(error);
    }
});

// GET /api/auth/saml/:configId/metadata - Get SP metadata XML
router.get('/:configId/metadata', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { configId } = req.params;

        const metadata = await samlService.generateMetadata(configId);

        res.type('application/xml');
        res.send(metadata);
    } catch (error) {
        next(error);
    }
});

export default router;
