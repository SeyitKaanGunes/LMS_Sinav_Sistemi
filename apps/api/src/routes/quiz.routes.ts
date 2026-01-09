import { Router, Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { createQuizSchema, createQuestionSchema } from '../validators/quiz.validator';
import { mattermostService } from '../services/mattermost.service';

const router = Router();

// POST /api/quizzes - Create quiz for a module
router.post(
  '/',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { moduleId, ...quizData } = req.body;
      const data = createQuizSchema.parse(quizData);

      const module = await prisma.module.findUnique({
        where: { id: moduleId },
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

      const quiz = await prisma.quiz.create({
        data: {
          ...data,
          moduleId,
          examKey: data.sebRequired ? uuidv4() : null,
        },
      });

      await logAudit('QUIZ_CREATED', req.user?.userId, { quizId: quiz.id, moduleId });

      // Send Mattermost notification (non-blocking)
      mattermostService.getCourseChannelId(module.courseId).then(channelId => {
        if (channelId) {
          mattermostService.sendQuizCreatedNotification(
            channelId,
            quiz.title,
            module.course.title
          ).catch(err => console.error('[Mattermost] Quiz created notification failed:', err));
        }
      });

      res.status(201).json({ quiz });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/quizzes/:id
router.get(
  '/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { role, userId } = req.user!;

      const quiz = await prisma.quiz.findUnique({
        where: { id },
        include: {
          module: {
            include: {
              course: {
                include: {
                  enrollments: true,
                },
              },
            },
          },
          questions: {
            orderBy: { order: 'asc' },
          },
          _count: { select: { attempts: true } },
        },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      // For students, hide correct answers
      let questions = quiz.questions;
      if (role === 'STUDENT') {
        const isEnrolled = quiz.module.course.enrollments.some(e => e.userId === userId);
        if (!isEnrolled) {
          throw new AppError(403, 'Not enrolled in this course');
        }
        // Hide answers from students
        questions = quiz.questions.map(q => ({
          ...q,
          answerJson: undefined,
        })) as any;
      }

      res.json({
        quiz: {
          ...quiz,
          questions,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/quizzes/:id
router.patch(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = createQuizSchema.partial().parse(req.body);

      const quiz = await prisma.quiz.findUnique({
        where: { id },
        include: { module: { include: { course: true } } },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && quiz.module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: quiz.module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      // Generate exam key if sebRequired is being enabled
      let examKey = quiz.examKey;
      if (data.sebRequired && !quiz.sebRequired) {
        examKey = uuidv4();
      } else if (data.sebRequired === false) {
        examKey = null;
      }

      const updated = await prisma.quiz.update({
        where: { id },
        data: {
          ...data,
          examKey,
        },
      });

      await logAudit('QUIZ_UPDATED', req.user?.userId, { quizId: id });

      res.json({ quiz: updated });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/quizzes/:id
router.delete(
  '/:id',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const quiz = await prisma.quiz.findUnique({
        where: { id },
        include: { module: { include: { course: true } } },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && quiz.module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: quiz.module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      await prisma.quiz.delete({ where: { id } });
      await logAudit('QUIZ_DELETED', req.user?.userId, { quizId: id });

      res.json({ message: 'Quiz deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/quizzes/:id/questions
router.post(
  '/:id/questions',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const data = createQuestionSchema.parse(req.body);

      const quiz = await prisma.quiz.findUnique({
        where: { id },
        include: { module: { include: { course: true } } },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && quiz.module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: quiz.module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      // Get max order
      const maxOrder = await prisma.question.aggregate({
        where: { quizId: id },
        _max: { order: true },
      });

      const question = await prisma.question.create({
        data: {
          quizId: id,
          type: data.type,
          prompt: data.prompt,
          optionsJson: data.options ? JSON.stringify(data.options) : null,
          answerJson: JSON.stringify(data.answer),
          points: data.points,
          order: data.order ?? (maxOrder._max.order ?? 0) + 1,
        },
      });

      res.status(201).json({ question });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/quizzes/:quizId/questions/:questionId
router.delete(
  '/:quizId/questions/:questionId',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { quizId, questionId } = req.params;

      const question = await prisma.question.findFirst({
        where: { id: questionId, quizId },
        include: { quiz: { include: { module: { include: { course: true } } } } },
      });

      if (!question) {
        throw new AppError(404, 'Question not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && question.quiz.module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: question.quiz.module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      await prisma.question.delete({ where: { id: questionId } });

      res.json({ message: 'Question deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/quizzes/:id/seb-config - Download SEB config
router.get(
  '/:id/seb-config',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const quiz = await prisma.quiz.findUnique({
        where: { id },
        include: {
          module: {
            include: { course: true },
          },
        },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      const baseUrl = process.env.WEB_URL || 'http://localhost:3000';
      const startURL = `${baseUrl}/quizzes/${id}/attempt`;

      // Generate proper SEB config in XML plist format
      const sebConfigXml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>startURL</key>
    <string>${startURL}</string>
    <key>startURLAllowDeepLink</key>
    <true/>
    <key>sebConfigPurpose</key>
    <integer>0</integer>
    <key>allowQuit</key>
    <true/>
    <key>ignoreExitKeys</key>
    <false/>
    <key>hashedQuitPassword</key>
    <string></string>
    <key>exitKey1</key>
    <integer>81</integer>
    <key>exitKey2</key>
    <integer>0</integer>
    <key>exitKey3</key>
    <integer>0</integer>
    <key>sendBrowserExamKey</key>
    <true/>
    <key>examSessionClearCookiesOnStart</key>
    <true/>
    <key>browserWindowAllowReload</key>
    <true/>
    <key>browserWindowShowURL</key>
    <integer>0</integer>
    <key>newBrowserWindowAllowReload</key>
    <true/>
    <key>showTaskBar</key>
    <true/>
    <key>showReloadButton</key>
    <true/>
    <key>showTime</key>
    <true/>
    <key>showInputLanguage</key>
    <true/>
    <key>enableBrowserWindowToolbar</key>
    <false/>
    <key>enableAudioControl</key>
    <false/>
    <key>allowSpellCheck</key>
    <false/>
    <key>URLFilterEnable</key>
    <false/>
    <key>URLFilterEnableContentFilter</key>
    <false/>
    <key>originatorVersion</key>
    <string>Mini-LMS 1.0</string>
</dict>
</plist>`;

      res.setHeader('Content-Type', 'application/seb');
      res.setHeader('Content-Disposition', `attachment; filename="quiz-${id}.seb"`);
      res.send(sebConfigXml);
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/quizzes/:id/results - Quiz results for instructor
router.get(
  '/:id/results',
  authenticate,
  authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR', 'ASSISTANT'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const quiz = await prisma.quiz.findUnique({
        where: { id },
        include: {
          module: { include: { course: true } },
          questions: true,
        },
      });

      if (!quiz) {
        throw new AppError(404, 'Quiz not found');
      }

      if (req.user!.role === 'INSTRUCTOR' && quiz.module.course.ownerId !== req.user!.userId) {
        throw new AppError(403, 'Not your course');
      } else if (req.user!.role === 'ASSISTANT') {
        const enrollment = await prisma.enrollment.findUnique({
          where: { courseId_userId: { courseId: quiz.module.courseId, userId: req.user!.userId } },
        });
        if (!enrollment) {
          throw new AppError(403, 'Not enrolled in this course');
        }
      }

      const attempts = await prisma.attempt.findMany({
        where: { quizId: id, submittedAt: { not: null } },
        include: {
          user: { select: { id: true, name: true, email: true } },
          answers: {
            include: { question: true },
          },
        },
        orderBy: { submittedAt: 'desc' },
      });

      // Calculate max possible score
      const maxScore = quiz.questions.reduce((sum, q) => sum + q.points, 0);

      await logAudit('QUIZ_RESULTS_VIEWED', req.user?.userId, { quizId: id });

      res.json({
        quiz: {
          id: quiz.id,
          title: quiz.title,
          maxScore,
          questionCount: quiz.questions.length,
        },
        attempts: attempts.map(a => ({
          id: a.id,
          user: a.user,
          startedAt: a.startedAt,
          submittedAt: a.submittedAt,
          durationSeconds: a.durationSeconds,
          scoreTotal: a.scoreTotal,
          scorePercentage: maxScore > 0 ? ((a.scoreTotal || 0) / maxScore * 100).toFixed(1) : 0,
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
