import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

const noteSchema = z.object({
  text: z.string().min(1).max(10000),
});

// GET /api/notes/content/:contentId - Get user's note for a content
router.get(
  '/content/:contentId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { contentId } = req.params;
      const userId = req.user!.userId;

      const note = await prisma.note.findUnique({
        where: {
          userId_contentId: { userId, contentId },
        },
      });

      res.json({ note });
    } catch (error) {
      next(error);
    }
  }
);

// PUT /api/notes/content/:contentId - Create or update note for a content
router.put(
  '/content/:contentId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { contentId } = req.params;
      const userId = req.user!.userId;
      const data = noteSchema.parse(req.body);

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
      const isOwner = content.module.course.ownerId === userId;
      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(req.user!.role);

      if (!isEnrolled && !isOwner && !isAdmin) {
        throw new AppError(403, 'Not enrolled in this course');
      }

      const note = await prisma.note.upsert({
        where: {
          userId_contentId: { userId, contentId },
        },
        update: { text: data.text },
        create: {
          userId,
          contentId,
          text: data.text,
        },
      });

      res.json({ note });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/notes/content/:contentId - Delete note for a content
router.delete(
  '/content/:contentId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { contentId } = req.params;
      const userId = req.user!.userId;

      await prisma.note.delete({
        where: {
          userId_contentId: { userId, contentId },
        },
      });

      res.json({ message: 'Note deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/notes - Get all user's notes
router.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;

      const notes = await prisma.note.findMany({
        where: { userId },
        include: {
          content: {
            select: {
              id: true,
              title: true,
              type: true,
              module: {
                select: {
                  id: true,
                  title: true,
                  course: {
                    select: { id: true, title: true },
                  },
                },
              },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      });

      res.json({ notes });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
