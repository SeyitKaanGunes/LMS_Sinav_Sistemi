import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// GET /api/lti/platforms - List all LTI platforms
router.get(
    '/platforms',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const platforms = await prisma.ltiPlatform.findMany({
                select: {
                    id: true,
                    name: true,
                    url: true,
                    clientId: true,
                    enabled: true,
                    createdAt: true,
                    updatedAt: true,
                },
                orderBy: {
                    createdAt: 'desc',
                },
            });

            res.json({ platforms });
        } catch (error) {
            next(error);
        }
    }
);

// GET /api/lti/platforms/:id - Get single platform
router.get(
    '/platforms/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const platform = await prisma.ltiPlatform.findUnique({
                where: { id: req.params.id },
            });

            if (!platform) {
                throw new AppError(404, 'Platform not found');
            }

            res.json({ platform });
        } catch (error) {
            next(error);
        }
    }
);

// POST /api/lti/platforms - Create new LTI platform
router.post(
    '/platforms',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const platform = await prisma.ltiPlatform.create({
                data: {
                    name: req.body.name,
                    url: req.body.url,
                    clientId: req.body.clientId,
                    authenticationEndpoint: req.body.authenticationEndpoint,
                    accesstokenEndpoint: req.body.accesstokenEndpoint,
                    authorizationServer: req.body.authorizationServer,
                    publicKey: req.body.publicKey,
                    keySetUrl: req.body.keySetUrl,
                    deploymentId: req.body.deploymentId,
                    enabled: req.body.enabled ?? true,
                },
            });

            res.json({ platform });
        } catch (error) {
            next(error);
        }
    }
);

// PATCH /api/lti/platforms/:id - Update platform
router.patch(
    '/platforms/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const platform = await prisma.ltiPlatform.update({
                where: { id: req.params.id },
                data: {
                    ...req.body,
                },
            });

            res.json({ platform });
        } catch (error) {
            next(error);
        }
    }
);

// DELETE /api/lti/platforms/:id - Delete platform
router.delete(
    '/platforms/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            await prisma.ltiPlatform.delete({
                where: { id: req.params.id },
            });

            res.json({ message: 'Platform deleted successfully' });
        } catch (error) {
            next(error);
        }
    }
);

// GET /api/lti/tool-config - Get tool configuration URLs
router.get(
    '/tool-config',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const baseUrl = process.env.API_URL || 'http://localhost:4000';

            const config = {
                loginUrl: `${baseUrl}/api/lti/login`,
                launchUrl: `${baseUrl}/api/lti/launch`,
                jwksUrl: `${baseUrl}/api/lti/keys`,
                deepLinkUrl: `${baseUrl}/api/lti/deeplink`,
            };

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
