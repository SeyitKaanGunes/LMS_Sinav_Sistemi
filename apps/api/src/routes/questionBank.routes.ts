import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

// Validators
const createBankSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
});

const createQuestionSchema = z.object({
  type: z.enum(['SINGLE_CHOICE', 'MULTI_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'MATCHING', 'ORDERING', 'LONG_ANSWER']),
  prompt: z.string().min(1),
  options: z.any().optional(),
  answer: z.any(),
  points: z.number().min(1).default(1),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).default('MEDIUM'),
  categoryId: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

const createCategorySchema = z.object({
  name: z.string().min(1),
});

// Helper: Check course access
async function checkCourseAccess(courseId: string, userId: string, role: string) {
  const course = await prisma.course.findUnique({
    where: { id: courseId },
    select: { ownerId: true },
  });

  if (!course) throw new AppError(404, 'Course not found');

  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
  const isOwner = course.ownerId === userId;
  const isInstructor = role === 'INSTRUCTOR' && isOwner;

  if (!isAdmin && !isInstructor) {
    throw new AppError(403, 'Access denied');
  }

  return course;
}

// POST /api/courses/:courseId/banks - Create question bank
router.post(
  '/courses/:courseId/banks',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const { userId, role } = req.user!;
      const data = createBankSchema.parse(req.body);

      await checkCourseAccess(courseId, userId, role);

      const bank = await prisma.questionBank.create({
        data: {
          courseId,
          name: data.name,
          description: data.description,
        },
      });

      await logAudit('QUESTION_BANK_CREATED', userId, { bankId: bank.id, courseId });

      res.status(201).json({ bank });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/:courseId/banks - List question banks
router.get(
  '/courses/:courseId/banks',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const { userId, role } = req.user!;

      await checkCourseAccess(courseId, userId, role);

      const banks = await prisma.questionBank.findMany({
        where: { courseId },
        include: {
          _count: { select: { questions: true } },
          categories: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ banks });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/banks/:bankId/questions - Add question to bank
router.post(
  '/banks/:bankId/questions',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { bankId } = req.params;
      const { userId, role } = req.user!;
      const data = createQuestionSchema.parse(req.body);

      const bank = await prisma.questionBank.findUnique({
        where: { id: bankId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!bank) throw new AppError(404, 'Question bank not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = bank.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      // Handle tags
      let tagConnections: { tagId: string }[] = [];
      if (data.tags && data.tags.length > 0) {
        for (const tagName of data.tags) {
          const tag = await prisma.bankQuestionTag.upsert({
            where: { name: tagName },
            create: { name: tagName },
            update: {},
          });
          tagConnections.push({ tagId: tag.id });
        }
      }

      const question = await prisma.bankQuestion.create({
        data: {
          bankId,
          type: data.type,
          prompt: data.prompt,
          optionsJson: data.options ? JSON.stringify(data.options) : null,
          answerJson: JSON.stringify(data.answer),
          points: data.points,
          difficulty: data.difficulty,
          categoryId: data.categoryId,
          tags: {
            create: tagConnections.map(t => ({ tagId: t.tagId })),
          },
        },
        include: {
          tags: { include: { tag: true } },
          category: true,
        },
      });

      await logAudit('BANK_QUESTION_CREATED', userId, { questionId: question.id, bankId });

      res.status(201).json({ question });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/banks/:bankId/questions - List bank questions
router.get(
  '/banks/:bankId/questions',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { bankId } = req.params;
      const { userId, role } = req.user!;
      const { type, difficulty, categoryId, tag } = req.query;

      const bank = await prisma.questionBank.findUnique({
        where: { id: bankId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!bank) throw new AppError(404, 'Question bank not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = bank.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const where: any = { bankId };
      if (type) where.type = type;
      if (difficulty) where.difficulty = difficulty;
      if (categoryId) where.categoryId = categoryId;
      if (tag) {
        where.tags = { some: { tag: { name: tag as string } } };
      }

      const questions = await prisma.bankQuestion.findMany({
        where,
        include: {
          tags: { include: { tag: true } },
          category: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({
        questions: questions.map(q => ({
          ...q,
          options: q.optionsJson ? JSON.parse(q.optionsJson) : null,
          answer: JSON.parse(q.answerJson),
          tags: q.tags.map(t => t.tag.name),
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/banks/:bankId/questions/:questionId - Update question
router.patch(
  '/banks/:bankId/questions/:questionId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { bankId, questionId } = req.params;
      const { userId, role } = req.user!;

      const bank = await prisma.questionBank.findUnique({
        where: { id: bankId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!bank) throw new AppError(404, 'Question bank not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = bank.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const { prompt, options, answer, points, difficulty, categoryId } = req.body;

      const question = await prisma.bankQuestion.update({
        where: { id: questionId },
        data: {
          ...(prompt && { prompt }),
          ...(options !== undefined && { optionsJson: JSON.stringify(options) }),
          ...(answer !== undefined && { answerJson: JSON.stringify(answer) }),
          ...(points && { points }),
          ...(difficulty && { difficulty }),
          ...(categoryId !== undefined && { categoryId }),
        },
      });

      await logAudit('BANK_QUESTION_UPDATED', userId, { questionId, bankId });

      res.json({ question });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/banks/:bankId/questions/:questionId - Delete question
router.delete(
  '/banks/:bankId/questions/:questionId',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { bankId, questionId } = req.params;
      const { userId, role } = req.user!;

      const bank = await prisma.questionBank.findUnique({
        where: { id: bankId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!bank) throw new AppError(404, 'Question bank not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = bank.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      await prisma.bankQuestion.delete({ where: { id: questionId } });

      await logAudit('BANK_QUESTION_DELETED', userId, { questionId, bankId });

      res.json({ message: 'Question deleted' });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/banks/:bankId/categories - Create category
router.post(
  '/banks/:bankId/categories',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { bankId } = req.params;
      const { userId, role } = req.user!;
      const data = createCategorySchema.parse(req.body);

      const bank = await prisma.questionBank.findUnique({
        where: { id: bankId },
        include: { course: { select: { ownerId: true } } },
      });

      if (!bank) throw new AppError(404, 'Question bank not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = bank.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const category = await prisma.bankQuestionCategory.create({
        data: { bankId, name: data.name },
      });

      res.status(201).json({ category });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/tags - List all tags
router.get(
  '/tags',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tags = await prisma.bankQuestionTag.findMany({
        orderBy: { name: 'asc' },
      });

      res.json({ tags: tags.map(t => t.name) });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
