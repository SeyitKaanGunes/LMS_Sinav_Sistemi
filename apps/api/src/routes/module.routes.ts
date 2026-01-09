import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { upload } from '../middleware/upload';
import { createModuleSchema, createContentSchema } from '../validators/course.validator';
import { mattermostService } from '../services/mattermost.service';

const router = Router();

// POST /api/modules - Create module for a course
router.post(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId, ...moduleData } = req.body;
      const data = createModuleSchema.parse(moduleData);

      // Check course access
      if (req.user!.role === 'INSTRUCTOR') {
        const course = await prisma.course.findUnique({ where: { id: courseId } });
        if (course?.ownerId !== req.user!.userId) {
          throw new AppError(403, 'Not your course');
        }
      } else if (req.user!.role === 'ASSISTANT') {
        // ASSISTANT must be enrolled in the course
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      // Get max order
      const maxOrder = await prisma.module.aggregate({
        where: { courseId },
        _max: { order: true },
      });

      const module = await prisma.module.create({
        data: {
          ...data,
          courseId,
          order: data.order ?? (maxOrder._max.order ?? 0) + 1,
        },
      });

      await logAudit('MODULE_CREATED', req.user?.userId, { moduleId: module.id, courseId });

      res.status(201).json({ module });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/modules/:id
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const module = await prisma.module.findUnique({
        where: { id },
        include: {
          course: { select: { id: true, title: true, ownerId: true } },
          contents: { orderBy: { order: 'asc' } },
          quizzes: true,
          h5pContents: { orderBy: { createdAt: 'desc' } },
        },
      });

      if (!module) {
        throw new AppError(404, 'Module not found');
      }

      res.json({ module });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/modules/:id
router.patch(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = createModuleSchema.partial().parse(req.body);

      const module = await prisma.module.findUnique({
        where: { id },
        include: { course: true },
      });

      if (!module) {
        throw new AppError(404, 'Module not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      const updated = await prisma.module.update({
        where: { id },
        data,
      });

      await logAudit('MODULE_UPDATED', req.user?.userId, { moduleId: id });

      res.json({ module: updated });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/modules/:id
router.delete(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const module = await prisma.module.findUnique({
        where: { id },
        include: { course: true },
      });

      if (!module) {
        throw new AppError(404, 'Module not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      await prisma.module.delete({ where: { id } });
      await logAudit('MODULE_DELETED', req.user?.userId, { moduleId: id });

      res.json({ message: 'Module deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/modules/:id/contents - Add content (with file upload)
router.post(
  '/:id/contents',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  upload.single('file'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = createContentSchema.parse(req.body);

      const module = await prisma.module.findUnique({
        where: { id },
        include: { course: true },
      });

      if (!module) {
        throw new AppError(404, 'Module not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      // Get max order
      const maxOrder = await prisma.content.aggregate({
        where: { moduleId: id },
        _max: { order: true },
      });

      const content = await prisma.content.create({
        data: {
          moduleId: id,
          title: data.title,
          type: data.type,
          url: data.url,
          filePath: req.file ? `/uploads/${req.file.filename}` : null,
          order: data.order ?? (maxOrder._max.order ?? 0) + 1,
        },
      });

      await logAudit('CONTENT_UPLOADED', req.user?.userId, {
        contentId: content.id,
        moduleId: id,
        type: data.type,
      });

      // Send Mattermost notification (non-blocking)
      mattermostService.getCourseChannelId(module.courseId).then(channelId => {
        if (channelId) {
          mattermostService.sendContentAddedNotification(
            channelId,
            content.title,
            module.title,
            module.course.title
          ).catch(err => console.error('[Mattermost] Content added notification failed:', err));
        }
      });

      res.status(201).json({ content });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/modules/:id/contents
router.get(
  '/:id/contents',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const contents = await prisma.content.findMany({
        where: { moduleId: id },
        orderBy: { order: 'asc' },
      });

      res.json({ contents });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/modules/:moduleId/contents/:contentId
router.delete(
  '/:moduleId/contents/:contentId',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { moduleId, contentId } = req.params;

      const content = await prisma.content.findFirst({
        where: { id: contentId, moduleId },
        include: { module: { include: { course: true } } },
      });

      if (!content) {
        throw new AppError(404, 'Content not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && content.module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: content.module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      await prisma.content.delete({ where: { id: contentId } });

      res.json({ message: 'Content deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/modules/reorder - Reorder modules within a course
router.post(
  '/reorder',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId, moduleIds } = req.body;

      if (!courseId || !Array.isArray(moduleIds)) {
        throw new AppError(400, 'courseId and moduleIds array required');
      }

      // Check course access
      const course = await prisma.course.findUnique({ where: { id: courseId } });
      if (!course) {
        throw new AppError(404, 'Course not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      // Update order for each module
      await prisma.$transaction(
        moduleIds.map((moduleId: string, index: number) =>
          prisma.module.update({
            where: { id: moduleId },
            data: { order: index },
          })
        )
      );

      await logAudit('MODULES_REORDERED', req.user?.userId, { courseId });

      res.json({ message: 'Modules reordered' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/modules/:id/contents/reorder - Reorder contents within a module
router.post(
  '/:id/contents/reorder',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { contentIds } = req.body;

      if (!Array.isArray(contentIds)) {
        throw new AppError(400, 'contentIds array required');
      }

      const module = await prisma.module.findUnique({
        where: { id },
        include: { course: true },
      });

      if (!module) {
        throw new AppError(404, 'Module not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      // Update order for each content
      await prisma.$transaction(
        contentIds.map((contentId: string, index: number) =>
          prisma.content.update({
            where: { id: contentId },
            data: { order: index },
          })
        )
      );

      await logAudit('CONTENTS_REORDERED', req.user?.userId, { moduleId: id });

      res.json({ message: 'Contents reordered' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
