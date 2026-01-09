import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { createCourseSchema, updateCourseSchema } from '../validators/course.validator';
import { emailService } from '../services/email.service';
import { pushService } from '../services/push-notification.service';
import { webhookService } from '../services/webhook.service';
import { mattermostService } from '../services/mattermost.service';

const router = Router();

// POST /api/courses
router.post(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = createCourseSchema.parse(req.body);

      const course = await prisma.course.create({
        data: {
          ...data,
          ownerId: req.user!.userId,
        },
      });

      await logAudit('COURSE_CREATED', req.user?.userId, { courseId: course.id, title: course.title });

      res.status(201).json({ course });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses
router.get(
  '/',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { role, userId } = req.user!;

      let courses;

      if (['SUPER_ADMIN', 'ADMIN'].includes(role)) {
        // Admin sees all courses
        courses = await prisma.course.findMany({
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { enrollments: true, modules: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
      } else if (role === 'INSTRUCTOR') {
        // Instructor sees own courses
        courses = await prisma.course.findMany({
          where: { ownerId: userId },
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { enrollments: true, modules: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
      } else {
        // STUDENT, ASSISTANT, GUEST: see enrolled courses only
        courses = await prisma.course.findMany({
          where: {
            enrollments: { some: { userId } },
          },
          include: {
            owner: { select: { id: true, name: true, email: true } },
            _count: { select: { modules: true } },
          },
          orderBy: { createdAt: 'desc' },
        });
      }

      res.json({ courses });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/available - Courses available for enrollment
router.get(
  '/available',
  authenticate,
  authorize('STUDENT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courses = await prisma.course.findMany({
        where: {
          enrollments: {
            none: { userId: req.user!.userId },
          },
        },
        include: {
          owner: { select: { id: true, name: true } },
          _count: { select: { modules: true, enrollments: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ courses });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/:id
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { role, userId } = req.user!;

      const course = await prisma.course.findUnique({
        where: { id },
        include: {
          owner: { select: { id: true, name: true, email: true } },
          modules: {
            include: {
              contents: { orderBy: { order: 'asc' } },
              quizzes: true,
              h5pContents: { orderBy: { createdAt: 'desc' } },
            },
            orderBy: { order: 'asc' },
          },
          enrollments: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          _count: { select: { enrollments: true } },
        },
      });

      if (!course) {
        throw new AppError(404, 'Course not found');
      }

      // Check access
      if (role === 'STUDENT') {
        const isEnrolled = course.enrollments.some(e => e.userId === userId);
        if (!isEnrolled) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      } else if (role === 'INSTRUCTOR' && course.ownerId !== userId) {
        throw new AppError(403, 'Not your course');
      }

      res.json({ course });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/courses/:id
router.patch(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = updateCourseSchema.parse(req.body);

      // Check ownership for instructors
      if (req.user!.role === 'INSTRUCTOR') {
        const course = await prisma.course.findUnique({ where: { id } });
        if (course?.ownerId !== req.user!.userId) {
          throw new AppError(403, 'Not your course');
        }
      }

      const course = await prisma.course.update({
        where: { id },
        data,
      });

      await logAudit('COURSE_UPDATED', req.user?.userId, { courseId: id, changes: data });

      res.json({ course });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/courses/:id
router.delete(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      if (req.user!.role === 'INSTRUCTOR') {
        const course = await prisma.course.findUnique({ where: { id } });
        if (course?.ownerId !== req.user!.userId) {
          throw new AppError(403, 'Not your course');
        }
      }

      await prisma.course.delete({ where: { id } });
      await logAudit('COURSE_DELETED', req.user?.userId, { courseId: id });

      res.json({ message: 'Course deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/courses/:id/enroll
router.post(
  '/:id/enroll',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId: targetUserId } = req.body;
      const { role, userId } = req.user!;

      // Determine who to enroll
      const enrollUserId = ['SUPER_ADMIN', 'ADMIN'].includes(role) && targetUserId
        ? targetUserId
        : userId;

      // Students can only enroll themselves
      if (role === 'STUDENT' && targetUserId && targetUserId !== userId) {
        throw new AppError(403, 'Cannot enroll other users');
      }

      // Check if course exists
      const course = await prisma.course.findUnique({
        where: { id },
        include: { _count: { select: { enrollments: true } } },
      });
      if (!course) {
        throw new AppError(404, 'Course not found');
      }

      // Access Control Checks (for student self-enrollment)
      if (role === 'STUDENT') {
        // Check self-enrollment allowed
        if (!course.selfEnrollment) {
          throw new AppError(403, 'Self-enrollment is disabled for this course');
        }

        // Check date restrictions
        const now = new Date();
        if (course.startDate && now < course.startDate) {
          throw new AppError(403, `Course enrollment starts on ${course.startDate.toLocaleDateString()}`);
        }
        if (course.endDate && now > course.endDate) {
          throw new AppError(403, 'Course enrollment period has ended');
        }

        // Check password if required
        if (course.accessPassword) {
          const { password } = req.body;
          if (!password || password !== course.accessPassword) {
            throw new AppError(403, 'Invalid course password');
          }
        }

        // Check max enrollments
        if (course.maxEnrollments && course._count.enrollments >= course.maxEnrollments) {
          throw new AppError(403, 'Course is full');
        }
      }

      // Check if already enrolled
      const existing = await prisma.enrollment.findUnique({
        where: {
          courseId_userId: { courseId: id, userId: enrollUserId },
        },
      });

      if (existing) {
        throw new AppError(400, 'Already enrolled');
      }

      const enrollment = await prisma.enrollment.create({
        data: {
          courseId: id,
          userId: enrollUserId,
        },
        include: {
          course: { select: { id: true, title: true } },
          user: { select: { id: true, name: true, email: true } },
        },
      });

      await logAudit('COURSE_ENROLLMENT', req.user?.userId, {
        courseId: id,
        enrolledUserId: enrollUserId,
      });

      // Send enrollment email notification (non-blocking)
      emailService.sendEnrollmentNotification(
        enrollment.user.email,
        enrollment.user.name,
        enrollment.course.title
      ).catch(err => console.error('[Email] Enrollment notification failed:', err));

      // Send push notification (non-blocking)
      pushService.sendToUser(
        enrollUserId,
        pushService.templates.enrollment(enrollment.course.title, enrollment.course.id)
      ).catch(err => console.error('[Push] Enrollment notification failed:', err));

      // Send webhook notification (non-blocking)
      webhookService.sendEnrollmentNotification(
        enrollment.user.name,
        enrollment.course.title
      ).catch(err => console.error('[Webhook] Enrollment notification failed:', err));

      // Send Mattermost notification (non-blocking)
      mattermostService.getCourseChannelId(id).then(channelId => {
        if (channelId) {
          mattermostService.sendEnrollmentNotification(
            channelId,
            enrollment.user.name,
            enrollment.course.title
          ).catch(err => console.error('[Mattermost] Enrollment notification failed:', err));
        }
      });

      res.status(201).json({ enrollment });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/courses/:id/enroll/:userId
router.delete(
  '/:id/enroll/:userId',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id, userId } = req.params;

      await prisma.enrollment.delete({
        where: {
          courseId_userId: { courseId: id, userId },
        },
      });

      await logAudit('COURSE_UNENROLLMENT', req.user?.userId, {
        courseId: id,
        unenrolledUserId: userId,
      });

      res.json({ message: 'Unenrolled successfully' });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/:id/stats - Course statistics for instructor
router.get(
  '/:id/stats',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const course = await prisma.course.findUnique({
        where: { id },
        include: {
          _count: { select: { enrollments: true } },
          modules: {
            include: {
              quizzes: {
                include: {
                  attempts: {
                    where: { submittedAt: { not: null } },
                    select: { scoreTotal: true },
                  },
                },
              },
            },
          },
        },
      });

      if (!course) {
        throw new AppError(404, 'Course not found');
      }

      // Calculate stats
      let totalQuizzes = 0;
      let totalAttempts = 0;
      let totalScore = 0;

      course.modules.forEach(module => {
        module.quizzes.forEach(quiz => {
          totalQuizzes++;
          quiz.attempts.forEach(attempt => {
            totalAttempts++;
            totalScore += attempt.scoreTotal || 0;
          });
        });
      });

      res.json({
        stats: {
          enrollmentCount: course._count.enrollments,
          quizCount: totalQuizzes,
          attemptCount: totalAttempts,
          averageScore: totalAttempts > 0 ? (totalScore / totalAttempts).toFixed(2) : 0,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/templates - Get template courses
router.get(
  '/templates/list',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const templates = await prisma.course.findMany({
        where: { isTemplate: true },
        include: {
          owner: { select: { id: true, name: true } },
          _count: { select: { modules: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ templates });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/courses/:id/duplicate - Duplicate a course
router.post(
  '/:id/duplicate',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { title } = req.body;
      const userId = req.user!.userId;

      const sourceCourse = await prisma.course.findUnique({
        where: { id },
        include: {
          modules: {
            include: {
              contents: true,
              quizzes: {
                include: { questions: true },
              },
            },
            orderBy: { order: 'asc' },
          },
        },
      });

      if (!sourceCourse) {
        throw new AppError(404, 'Course not found');
      }

      // Check ownership for instructors
      if (req.user!.role === 'INSTRUCTOR' && sourceCourse.ownerId !== userId && !sourceCourse.isTemplate) {
        throw new AppError(403, 'Can only duplicate your own courses or templates');
      }

      // Create new course with duplicated content
      const newCourse = await prisma.course.create({
        data: {
          title: title || `${sourceCourse.title} (Copy)`,
          description: sourceCourse.description,
          ownerId: userId,
          isTemplate: false,
          modules: {
            create: sourceCourse.modules.map(module => ({
              title: module.title,
              order: module.order,
              contents: {
                create: module.contents.map(content => ({
                  type: content.type,
                  title: content.title,
                  url: content.url,
                  filePath: content.filePath,
                  order: content.order,
                })),
              },
              quizzes: {
                create: module.quizzes.map(quiz => ({
                  title: quiz.title,
                  durationMinutes: quiz.durationMinutes,
                  sebRequired: quiz.sebRequired,
                  examKey: quiz.examKey,
                  questions: {
                    create: quiz.questions.map(q => ({
                      type: q.type,
                      prompt: q.prompt,
                      optionsJson: q.optionsJson,
                      answerJson: q.answerJson,
                      points: q.points,
                      order: q.order,
                    })),
                  },
                })),
              },
            })),
          },
        },
        include: {
          owner: { select: { id: true, name: true } },
          _count: { select: { modules: true } },
        },
      });

      await logAudit('COURSE_DUPLICATED', userId, { sourceCourseId: id, newCourseId: newCourse.id });

      res.status(201).json({ course: newCourse });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/courses/:id/make-template - Toggle template status
router.post(
  '/:id/make-template',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { isTemplate } = req.body;

      const course = await prisma.course.update({
        where: { id },
        data: { isTemplate: isTemplate ?? true },
      });

      await logAudit('COURSE_TEMPLATE_TOGGLED', req.user?.userId, { courseId: id, isTemplate: course.isTemplate });

      res.json({ course });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/:id/prerequisites - Get course prerequisites
router.get(
  '/:id/prerequisites',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const prerequisites = await prisma.coursePrerequisite.findMany({
        where: { courseId: id },
        include: {
          prerequisiteCourse: {
            select: { id: true, title: true, description: true },
          },
        },
      });

      res.json({ prerequisites: prerequisites.map(p => p.prerequisiteCourse) });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/courses/:id/prerequisites - Add prerequisite
router.post(
  '/:id/prerequisites',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { prerequisiteCourseId } = req.body;
      const userId = req.user!.userId;

      // Check ownership for instructors
      if (req.user!.role === 'INSTRUCTOR') {
        const course = await prisma.course.findUnique({ where: { id } });
        if (course?.ownerId !== userId) {
          throw new AppError(403, 'Not your course');
        }
      }

      // Prevent self-reference
      if (id === prerequisiteCourseId) {
        throw new AppError(400, 'Course cannot be its own prerequisite');
      }

      // Check if prerequisite course exists
      const prereqCourse = await prisma.course.findUnique({
        where: { id: prerequisiteCourseId },
      });
      if (!prereqCourse) {
        throw new AppError(404, 'Prerequisite course not found');
      }

      // Check for circular dependency
      const existingPrereqs = await prisma.coursePrerequisite.findMany({
        where: { courseId: prerequisiteCourseId },
      });
      if (existingPrereqs.some(p => p.prerequisiteCourseId === id)) {
        throw new AppError(400, 'Circular dependency detected');
      }

      const prerequisite = await prisma.coursePrerequisite.create({
        data: {
          courseId: id,
          prerequisiteCourseId,
        },
        include: {
          prerequisiteCourse: {
            select: { id: true, title: true },
          },
        },
      });

      await logAudit('PREREQUISITE_ADDED', userId, { courseId: id, prerequisiteCourseId });

      res.status(201).json({ prerequisite: prerequisite.prerequisiteCourse });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/courses/:id/prerequisites/:prereqCourseId - Remove prerequisite
router.delete(
  '/:id/prerequisites/:prereqCourseId',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id, prereqCourseId } = req.params;
      const userId = req.user!.userId;

      // Check ownership for instructors
      if (req.user!.role === 'INSTRUCTOR') {
        const course = await prisma.course.findUnique({ where: { id } });
        if (course?.ownerId !== userId) {
          throw new AppError(403, 'Not your course');
        }
      }

      await prisma.coursePrerequisite.delete({
        where: {
          courseId_prerequisiteCourseId: { courseId: id, prerequisiteCourseId: prereqCourseId },
        },
      });

      await logAudit('PREREQUISITE_REMOVED', userId, { courseId: id, prerequisiteCourseId: prereqCourseId });

      res.json({ message: 'Prerequisite removed' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/courses/:id/check-prerequisites - Check if user has completed prerequisites
router.post(
  '/:id/check-prerequisites',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;

      const prerequisites = await prisma.coursePrerequisite.findMany({
        where: { courseId: id },
        include: {
          prerequisiteCourse: {
            select: { id: true, title: true },
          },
        },
      });

      if (prerequisites.length === 0) {
        return res.json({ canEnroll: true, missingPrerequisites: [] });
      }

      // Check if user has completed all prerequisites
      const completedEnrollments = await prisma.enrollment.findMany({
        where: {
          userId,
          courseId: { in: prerequisites.map(p => p.prerequisiteCourseId) },
          completedAt: { not: null },
        },
      });

      const completedCourseIds = new Set(completedEnrollments.map(e => e.courseId));
      const missingPrerequisites = prerequisites
        .filter(p => !completedCourseIds.has(p.prerequisiteCourseId))
        .map(p => p.prerequisiteCourse);

      res.json({
        canEnroll: missingPrerequisites.length === 0,
        missingPrerequisites,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
