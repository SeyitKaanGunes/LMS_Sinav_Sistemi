import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';
import { z } from 'zod';

const router = Router();

// Validators
const createRubricSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  criteria: z.array(z.object({
    title: z.string().min(1),
    description: z.string().optional(),
    weight: z.number().default(1),
    levels: z.array(z.object({
      label: z.string().min(1),
      points: z.number().min(0),
      description: z.string().optional(),
    })),
  })).optional(),
});

const gradeWithRubricSchema = z.object({
  scores: z.array(z.object({
    criterionId: z.string(),
    levelId: z.string().optional(),
    points: z.number().min(0),
  })),
});

// POST /api/courses/:courseId/rubrics - Create rubric
router.post(
  '/courses/:courseId/rubrics',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const { userId, role } = req.user!;
      const data = createRubricSchema.parse(req.body);

      const course = await prisma.course.findUnique({
        where: { id: courseId },
        select: { ownerId: true },
      });

      if (!course) throw new AppError(404, 'Course not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const rubric = await prisma.rubric.create({
        data: {
          courseId,
          name: data.name,
          description: data.description,
          criteria: data.criteria ? {
            create: data.criteria.map((c, idx) => ({
              title: c.title,
              description: c.description,
              weight: c.weight,
              order: idx,
              levels: {
                create: c.levels.map((l, lidx) => ({
                  label: l.label,
                  points: l.points,
                  description: l.description,
                  order: lidx,
                })),
              },
            })),
          } : undefined,
        },
        include: {
          criteria: {
            include: { levels: { orderBy: { order: 'asc' } } },
            orderBy: { order: 'asc' },
          },
        },
      });

      await logAudit('RUBRIC_CREATED', userId, { rubricId: rubric.id, courseId });

      res.status(201).json({ rubric });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/:courseId/rubrics - List rubrics
router.get(
  '/courses/:courseId/rubrics',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const { userId, role } = req.user!;

      const course = await prisma.course.findUnique({
        where: { id: courseId },
        select: { ownerId: true },
      });

      if (!course) throw new AppError(404, 'Course not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const rubrics = await prisma.rubric.findMany({
        where: { courseId },
        include: {
          criteria: {
            include: { levels: { orderBy: { order: 'asc' } } },
            orderBy: { order: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      res.json({ rubrics });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/rubrics/:id - Get rubric details
router.get(
  '/rubrics/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const rubric = await prisma.rubric.findUnique({
        where: { id },
        include: {
          criteria: {
            include: { levels: { orderBy: { order: 'asc' } } },
            orderBy: { order: 'asc' },
          },
        },
      });

      if (!rubric) throw new AppError(404, 'Rubric not found');

      res.json({ rubric });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/rubrics/:rubricId/criteria - Add criterion
router.post(
  '/rubrics/:rubricId/criteria',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { rubricId } = req.params;
      const { userId, role } = req.user!;
      const { title, description, weight, levels } = req.body;

      const rubric = await prisma.rubric.findUnique({
        where: { id: rubricId },
        include: {
          course: { select: { ownerId: true } },
          criteria: { select: { order: true } },
        },
      });

      if (!rubric) throw new AppError(404, 'Rubric not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = rubric.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const maxOrder = Math.max(...rubric.criteria.map(c => c.order), -1);

      const criterion = await prisma.rubricCriterion.create({
        data: {
          rubricId,
          title,
          description,
          weight: weight || 1,
          order: maxOrder + 1,
          levels: levels ? {
            create: levels.map((l: any, idx: number) => ({
              label: l.label,
              points: l.points,
              description: l.description,
              order: idx,
            })),
          } : undefined,
        },
        include: { levels: { orderBy: { order: 'asc' } } },
      });

      res.status(201).json({ criterion });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/attempt-answers/:id/grade-rubric - Grade with rubric
router.patch(
  '/attempt-answers/:id/grade-rubric',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId, role } = req.user!;
      const data = gradeWithRubricSchema.parse(req.body);

      const answer = await prisma.attemptAnswer.findUnique({
        where: { id },
        include: {
          attempt: {
            include: {
              quiz: {
                include: {
                  module: { include: { course: true } },
                },
              },
            },
          },
          question: true,
        },
      });

      if (!answer) throw new AppError(404, 'Answer not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = answer.attempt.quiz.module.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Only instructors or admins can grade');
      }

      // Delete existing rubric scores for this answer
      await prisma.attemptRubricScore.deleteMany({
        where: { attemptAnswerId: id },
      });

      // Create new rubric scores
      const totalPoints = data.scores.reduce((sum, s) => sum + s.points, 0);

      await prisma.attemptRubricScore.createMany({
        data: data.scores.map(s => ({
          attemptAnswerId: id,
          criterionId: s.criterionId,
          levelId: s.levelId,
          points: s.points,
          gradedById: userId,
        })),
      });

      // Update answer score
      const oldScore = answer.scoreAwarded || 0;
      const scoreDiff = totalPoints - oldScore;

      await prisma.$transaction([
        prisma.attemptAnswer.update({
          where: { id },
          data: { scoreAwarded: totalPoints },
        }),
        prisma.attempt.update({
          where: { id: answer.attemptId },
          data: { scoreTotal: { increment: scoreDiff } },
        }),
      ]);

      await logAudit('ANSWER_GRADED_RUBRIC', userId, {
        answerId: id,
        attemptId: answer.attemptId,
        totalPoints,
      });

      res.json({
        message: 'Graded with rubric',
        scoreAwarded: totalPoints,
      });
    } catch (error) {
      next(error);
    }
  }
);

// DELETE /api/rubrics/:id - Delete rubric
router.delete(
  '/rubrics/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId, role } = req.user!;

      const rubric = await prisma.rubric.findUnique({
        where: { id },
        include: { course: { select: { ownerId: true } } },
      });

      if (!rubric) throw new AppError(404, 'Rubric not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = rubric.course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      await prisma.rubric.delete({ where: { id } });

      await logAudit('RUBRIC_DELETED', userId, { rubricId: id });

      res.json({ message: 'Rubric deleted' });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
