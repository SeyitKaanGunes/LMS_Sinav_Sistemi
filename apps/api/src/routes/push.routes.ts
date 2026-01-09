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

const testSelfSchema = z.object({
  type: z.enum(['quiz_result', 'live_session']),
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

// POST /api/push/test-self - Send a test push notification to yourself
router.post(
  '/test-self',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.user!;
      const { type } = testSelfSchema.parse(req.body);

      const { pushService } = await import('../services/push-notification.service');

      if (type === 'quiz_result') {
        const lastAttempt = await prisma.attempt.findFirst({
          where: {
            userId,
            submittedAt: { not: null },
          },
          orderBy: { submittedAt: 'desc' },
          include: {
            quiz: { include: { questions: { select: { points: true } } } },
          },
        });

        if (lastAttempt) {
          const score = lastAttempt.scoreTotal ?? 0;
          const maxScore = lastAttempt.quiz.questions.reduce((sum, q) => sum + q.points, 0);
          await pushService.sendToUser(
            userId,
            pushService.templates.quizResult(lastAttempt.quiz.title, score, maxScore, lastAttempt.quizId, lastAttempt.id)
          );
        } else {
          await pushService.sendToUser(userId, {
            title: 'Test: Quiz sonucu',
            body: 'Ornek quiz sonucu bildirimi.',
            data: { type: 'quiz_result', screen: '/quizzes' },
          });
        }
      }

      if (type === 'live_session') {
        const enrollments = await prisma.enrollment.findMany({
          where: { userId },
          select: { courseId: true },
        });
        const courseIds = enrollments.map(e => e.courseId);

        const nextSession = courseIds.length
          ? await prisma.liveSession.findFirst({
            where: {
              status: 'SCHEDULED',
              courseId: { in: courseIds },
              startTime: { gt: new Date() },
            },
            orderBy: { startTime: 'asc' },
          })
          : null;

        if (nextSession) {
          await pushService.sendToUser(userId, pushService.templates.liveSessionStarting(nextSession.title, nextSession.id));
        } else {
          await pushService.sendToUser(userId, {
            title: 'Test: Canli ders',
            body: 'Ornek canli ders hatirlatma bildirimi.',
            data: { type: 'live_session', screen: '/live-session' },
          });
        }
      }

      res.json({ message: 'Test notification sent', type });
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

// POST /api/push/web-subscribe - Subscribe to web push notifications
router.post(
  '/web-subscribe',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.user!;
      const subscription = req.body;

      if (!subscription || !subscription.endpoint) {
        throw new AppError(400, 'Invalid subscription');
      }

      // Save subscription in user metadata
      const user = await prisma.user.findUnique({ where: { id: userId } });
      const currentMetadata = (user?.metadata as any) || {};

      await prisma.user.update({
        where: { id: userId },
        data: {
          metadata: {
            ...currentMetadata,
            pushSubscription: subscription,
          },
        },
      });

      res.json({ message: 'Web push subscription saved' });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/push/web-subscribe - Unsubscribe from web push
router.delete(
  '/web-subscribe',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId } = req.user!;

      const user = await prisma.user.findUnique({ where: { id: userId } });
      const currentMetadata = (user?.metadata as any) || {};
      delete currentMetadata.pushSubscription;

      await prisma.user.update({
        where: { id: userId },
        data: {
          metadata: currentMetadata,
        },
      });

      res.json({ message: 'Web push subscription removed' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
