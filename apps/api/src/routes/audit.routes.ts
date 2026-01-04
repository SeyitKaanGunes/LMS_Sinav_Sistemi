import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// GET /api/audit - Get audit logs (admin only)
router.get(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { action, userId, limit = '50', offset = '0' } = req.query;

      const logs = await prisma.auditLog.findMany({
        where: {
          ...(action && { action: action as string }),
          ...(userId && { userId: userId as string }),
        },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: parseInt(limit as string),
        skip: parseInt(offset as string),
      });

      const total = await prisma.auditLog.count({
        where: {
          ...(action && { action: action as string }),
          ...(userId && { userId: userId as string }),
        },
      });

      res.json({
        logs: logs.map(log => ({
          ...log,
          meta: log.metaJson ? JSON.parse(log.metaJson) : null,
        })),
        total,
        limit: parseInt(limit as string),
        offset: parseInt(offset as string),
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
