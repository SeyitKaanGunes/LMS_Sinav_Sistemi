import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * GET /api/ms365/admin/configs - List MS365 configs
 */
router.get(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN', 'ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const configs = await prisma.ms365Config.findMany({
                select: {
                    id: true,
                    name: true,
                    tenantId: true,
                    clientId: true,
                    enabled: true,
                    oneDriveEnabled: true,
                    teamsEnabled: true,
                    calendarEnabled: true,
                    createdAt: true,
                    updatedAt: true,
                    // Don't expose clientSecret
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
 * GET /api/ms365/admin/configs/:id - Get single config
 */
router.get(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.ms365Config.findUnique({
                where: { id: req.params.id },
            });

            if (!config) {
                throw new AppError(404, 'MS365 configuration not found');
            }

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /api/ms365/admin/configs - Create MS365 config
 */
router.post(
    '/configs',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { name, tenantId, clientId, clientSecret, enabled, oneDriveEnabled, teamsEnabled, calendarEnabled } = req.body;

            if (!name || !tenantId || !clientId || !clientSecret) {
                throw new AppError(400, 'name, tenantId, clientId, and clientSecret are required');
            }

            const config = await prisma.ms365Config.create({
                data: {
                    name,
                    tenantId,
                    clientId,
                    clientSecret,
                    enabled: enabled ?? true,
                    oneDriveEnabled: oneDriveEnabled ?? false,
                    teamsEnabled: teamsEnabled ?? false,
                    calendarEnabled: calendarEnabled ?? false,
                },
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * PATCH /api/ms365/admin/configs/:id - Update MS365 config
 */
router.patch(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const config = await prisma.ms365Config.update({
                where: { id: req.params.id },
                data: req.body,
            });

            res.json({ config });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /api/ms365/admin/configs/:id - Delete MS365 config
 */
router.delete(
    '/configs/:id',
    authenticate,
    authorize('SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            await prisma.ms365Config.delete({
                where: { id: req.params.id },
            });

            res.json({ message: 'MS365 configuration deleted successfully' });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
