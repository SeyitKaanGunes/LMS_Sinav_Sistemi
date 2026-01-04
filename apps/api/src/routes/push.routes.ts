import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

const registerSchema = z.object({
  token: z.string().min(1),
  platform: z.enum(['ios', 'android', 'web']),
});

// POST /api/push/register - Register push token
router.post(
  '/register',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.user!;
      const data = registerSchema.parse(req.body);

      // Upsert token
      await prisma.pushToken.upsert({
        where: { token: data.token },
        create: {
          userId,
          token: data.token,
          platform: data.platform,
        },
        update: {
          userId, // Update user if token was registered by another user
        },
      });

      res.json({ message: 'Push token registered' });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/push/unregister - Unregister push token
router.delete(
  '/unregister',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.user!;
      const { token } = req.body;

      if (token) {
        // Delete specific token
        await prisma.pushToken.deleteMany({
          where: { token, userId },
        });
      } else {
        // Delete all tokens for user
        await prisma.pushToken.deleteMany({
          where: { userId },
        });
      }

      res.json({ message: 'Push token unregistered' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/push/test - Test push notification (admin only)
router.post(
  '/test',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role } = req.user!;

      if (!['SUPER_ADMIN', 'ADMIN'].includes(role)) {
        throw new AppError(403, 'Admin only');
      }

      const { userId, title, body, data } = req.body;

      if (!userId || !title || !body) {
        throw new AppError(400, 'userId, title, and body are required');
      }

      const { pushService } = await import('../services/push-notification.service');

      await pushService.sendToUser(userId, { title, body, data });

      res.json({ message: 'Test notification sent' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
