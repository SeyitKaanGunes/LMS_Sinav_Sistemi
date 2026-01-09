import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { testBbbConnection } from '../services/bbb.service';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * GET /api/bbb/configs - List all BBB configurations
 */
router.get(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const configs = await prisma.bbbConfig.findMany({
                select: {
                    id: true,
                    name: true,
                    serverUrl: true,
                    enabled: true,
                    createdAt: true,
                    updatedAt: true,
                    // Don't expose secret
                },
                orderBy: {
                    createdAt: 'desc',
                },
            });

            res.json({ configs });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/bbb/configs/:id - Get single config
 */
router.get(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.bbbConfig.findUnique({
                where: { id: req.params.id },
            });

            if (!config) {
                throw new AppError(404, 'BBB configuration not found');
            }

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /api/bbb/configs - Create new BBB configuration
 */
router.post(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { name, serverUrl, secret, enabled } = req.body;

            if (!name || !serverUrl || !secret) {
                throw new AppError(400, 'Name, serverUrl, and secret are required');
            }

            const config = await prisma.bbbConfig.create({
                data: {
                    name,
                    serverUrl,
                    secret,
                    enabled: enabled ?? true,
                },
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PATCH /api/bbb/configs/:id - Update BBB configuration
 */
router.patch(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { name, serverUrl, secret, enabled } = req.body;

            const config = await prisma.bbbConfig.update({
                where: { id: req.params.id },
                data: {
                    ...(name && { name }),
                    ...(serverUrl && { serverUrl }),
                    ...(secret && { secret }),
                    ...(enabled !== undefined && { enabled }),
                },
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /api/bbb/configs/:id - Delete BBB configuration
 */
router.delete(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            await prisma.bbbConfig.delete({
                where: { id: req.params.id },
            });

            res.json({ message: 'BBB configuration deleted successfully' });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /api/bbb/configs/test - Test BBB connection
 */
router.post(
    '/configs/test',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { serverUrl, secret } = req.body;

            if (!serverUrl || !secret) {
                throw new AppError(400, 'serverUrl and secret are required');
            }

            const isValid = await testBbbConnection(serverUrl, secret);

            res.json({ isValid, message: isValid ? 'Connection successful' : 'Connection failed' });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
