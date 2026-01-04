import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

const progressSchema = z.object({
  progress: z.record(z.any()), // Flexible JSON object for different content types
  completed: z.boolean().optional(),
});

// GET /api/progress/content/:contentId - Get user's progress for a content
router.get(
  '/content/:contentId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { contentId } = req.params;
      const userId = req.user!.userId;

      const progress = await prisma.contentProgress.findUnique({
        where: {
          userId_contentId: { userId, contentId },
        },
      });

      res.json({
        progress: progress
          ? {
              ...progress,
              progressJson: JSON.parse(progress.progressJson),
            }
          : null,
      });
    } catch (error) {
      next(error);
    }
  }
);

// PUT /api/progress/content/:contentId - Update progress for a content
router.put(
  '/content/:contentId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { contentId } = req.params;
      const userId = req.user!.userId;
      const data = progressSchema.parse(req.body);

      // Check if content exists
      const content = await prisma.content.findUnique({
        where: { id: contentId },
        include: {
          module: {
            include: {
              course: {
                include: { enrollments: true },
              },
            },
          },
        },
      });

      if (!content) {
        throw new AppError(404, 'Content not found');
      }

      // Check enrollment
      const isEnrolled = content.module.course.enrollments.some(e => e.userId === userId);
      if (!isEnrolled) {
        throw new AppError(403, 'Not enrolled in this course');
      }

      const progress = await prisma.contentProgress.upsert({
        where: {
          userId_contentId: { userId, contentId },
        },
        update: {
          progressJson: JSON.stringify(data.progress),
          completed: data.completed ?? false,
        },
        create: {
          userId,
          contentId,
          progressJson: JSON.stringify(data.progress),
          completed: data.completed ?? false,
        },
      });

      res.json({
        progress: {
          ...progress,
          progressJson: JSON.parse(progress.progressJson),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/progress/course/:courseId - Get all progress for a course
router.get(
  '/course/:courseId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const userId = req.user!.userId;

      // Get all contents for this course
      const course = await prisma.course.findUnique({
        where: { id: courseId },
        include: {
          modules: {
            include: {
              contents: {
                select: { id: true },
              },
            },
          },
        },
      });

      if (!course) {
        throw new AppError(404, 'Course not found');
      }

      const contentIds = course.modules.flatMap(m => m.contents.map(c => c.id));

      const progressRecords = await prisma.contentProgress.findMany({
        where: {
          userId,
          contentId: { in: contentIds },
        },
        include: {
          content: {
            select: {
              id: true,
              title: true,
              type: true,
              moduleId: true,
            },
          },
        },
      });

      const totalContents = contentIds.length;
      const completedContents = progressRecords.filter(p => p.completed).length;

      res.json({
        progress: progressRecords.map(p => ({
          ...p,
          progressJson: JSON.parse(p.progressJson),
        })),
        summary: {
          totalContents,
          completedContents,
          percentage: totalContents > 0 ? Math.round((completedContents / totalContents) * 100) : 0,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/progress/content/:contentId/complete - Mark content as completed
router.post(
  '/content/:contentId/complete',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { contentId } = req.params;
      const userId = req.user!.userId;

      // Check if content exists and user is enrolled
      const content = await prisma.content.findUnique({
        where: { id: contentId },
        include: {
          module: {
            include: {
              course: {
                include: { enrollments: true },
              },
            },
          },
        },
      });

      if (!content) {
        throw new AppError(404, 'Content not found');
      }

      const isEnrolled = content.module.course.enrollments.some(e => e.userId === userId);
      if (!isEnrolled) {
        throw new AppError(403, 'Not enrolled in this course');
      }

      const progress = await prisma.contentProgress.upsert({
        where: {
          userId_contentId: { userId, contentId },
        },
        update: {
          completed: true,
        },
        create: {
          userId,
          contentId,
          progressJson: JSON.stringify({ completedAt: new Date().toISOString() }),
          completed: true,
        },
      });

      res.json({
        progress: {
          ...progress,
          progressJson: JSON.parse(progress.progressJson),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
