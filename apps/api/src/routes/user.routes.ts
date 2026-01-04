import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';

const router = Router();

// GET /api/users - Admin only
router.get(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role, search } = req.query;

      const users = await prisma.user.findMany({
        where: {
          ...(role && { role: role as any }),
          ...(search && {
            OR: [
              { name: { contains: search as string, mode: 'insensitive' } },
              { email: { contains: search as string, mode: 'insensitive' } },
            ],
          }),
        },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ users });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/users/:id
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      // Users can only view their own profile unless admin
      if (req.user!.userId !== id && !['SUPER_ADMIN', 'ADMIN'].includes(req.user!.role)) {
        throw new AppError(403, 'Cannot view other users');
      }

      const user = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          createdAt: true,
          enrollments: {
            include: {
              course: {
                select: { id: true, title: true },
              },
            },
          },
        },
      });

      if (!user) {
        throw new AppError(404, 'User not found');
      }

      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/users/:id
router.patch(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const schema = z.object({
        name: z.string().min(2).optional(),
        role: z.enum(['ADMIN', 'INSTRUCTOR', 'ASSISTANT', 'STUDENT', 'GUEST']).optional(),
      });
      const data = schema.parse(req.body);

      const user = await prisma.user.update({
        where: { id },
        data,
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
        },
      });

      await logAudit('USER_UPDATED', req.user?.userId, { targetUserId: id, changes: data });

      res.json({ user });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/users/:id
router.delete(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      await prisma.user.delete({ where: { id } });
      await logAudit('USER_DELETED', req.user?.userId, { deletedUserId: id });

      res.json({ message: 'User deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
