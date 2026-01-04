import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';

const router = Router();

// GET /api/courses/:courseId/gradebook - Get gradebook
router.get(
  '/courses/:courseId/gradebook',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const { userId, role } = req.user!;

      const course = await prisma.course.findUnique({
        where: { id: courseId },
        include: {
          enrollments: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          modules: {
            include: {
              quizzes: {
                include: {
                  questions: { select: { points: true } },
                },
              },
            },
          },
        },
      });

      if (!course) throw new AppError(404, 'Course not found');

      // Check access
      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      // Get all quizzes
      const quizzes = course.modules.flatMap(m => m.quizzes);

      // Get all attempts for enrolled students
      const studentIds = course.enrollments.map(e => e.userId);
      const attempts = await prisma.attempt.findMany({
        where: {
          userId: { in: studentIds },
          quizId: { in: quizzes.map(q => q.id) },
          submittedAt: { not: null },
        },
        orderBy: { submittedAt: 'desc' },
      });

      // Build gradebook data
      const gradebook = course.enrollments
        .filter(e => e.user.id !== course.ownerId) // Exclude instructor
        .map(enrollment => {
          const student = enrollment.user;
          const studentAttempts = attempts.filter(a => a.userId === student.id);

          const quizScores: Record<string, { score: number | null; maxScore: number; percentage: string | null }> = {};
          let totalEarned = 0;
          let totalPossible = 0;

          for (const quiz of quizzes) {
            const maxScore = quiz.questions.reduce((sum, q) => sum + q.points, 0);
            const quizAttempts = studentAttempts.filter(a => a.quizId === quiz.id);

            // Get best score
            const bestAttempt = quizAttempts.reduce((best, curr) => {
              if (!best) return curr;
              return (curr.scoreTotal || 0) > (best.scoreTotal || 0) ? curr : best;
            }, null as typeof quizAttempts[0] | null);

            const score = bestAttempt?.scoreTotal ?? null;
            quizScores[quiz.id] = {
              score,
              maxScore,
              percentage: score !== null && maxScore > 0
                ? ((score / maxScore) * 100).toFixed(1)
                : null,
            };

            if (score !== null) {
              totalEarned += score;
              totalPossible += maxScore;
            }
          }

          return {
            student: {
              id: student.id,
              name: student.name,
              email: student.email,
            },
            quizScores,
            courseAverage: totalPossible > 0
              ? ((totalEarned / totalPossible) * 100).toFixed(1)
              : null,
            enrolledAt: enrollment.createdAt,
          };
        });

      // Quiz averages
      const quizAverages: Record<string, { average: string | null; attempted: number; total: number }> = {};
      for (const quiz of quizzes) {
        const scores = gradebook
          .map(g => g.quizScores[quiz.id]?.score)
          .filter((s): s is number => s !== null);

        quizAverages[quiz.id] = {
          average: scores.length > 0
            ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1)
            : null,
          attempted: scores.length,
          total: gradebook.length,
        };
      }

      res.json({
        course: {
          id: course.id,
          title: course.title,
        },
        quizzes: quizzes.map(q => ({
          id: q.id,
          title: q.title,
          maxScore: q.questions.reduce((sum, qn) => sum + qn.points, 0),
        })),
        gradebook,
        quizAverages,
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/courses/:courseId/gradebook.csv - Export gradebook as CSV
router.get(
  '/courses/:courseId/gradebook.csv',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId } = req.params;
      const { userId, role } = req.user!;

      const course = await prisma.course.findUnique({
        where: { id: courseId },
        include: {
          enrollments: {
            include: {
              user: { select: { id: true, name: true, email: true } },
            },
          },
          modules: {
            include: {
              quizzes: {
                include: {
                  questions: { select: { points: true } },
                },
              },
            },
          },
        },
      });

      if (!course) throw new AppError(404, 'Course not found');

      const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(role);
      const isOwner = course.ownerId === userId;

      if (!isAdmin && !isOwner) {
        throw new AppError(403, 'Access denied');
      }

      const quizzes = course.modules.flatMap(m => m.quizzes);
      const studentIds = course.enrollments.map(e => e.userId);

      const attempts = await prisma.attempt.findMany({
        where: {
          userId: { in: studentIds },
          quizId: { in: quizzes.map(q => q.id) },
          submittedAt: { not: null },
        },
      });

      // Build CSV
      const headers = ['Student Name', 'Email', ...quizzes.map(q => q.title), 'Course Average'];
      const rows: string[][] = [];

      for (const enrollment of course.enrollments) {
        if (enrollment.userId === course.ownerId) continue;

        const student = enrollment.user;
        const studentAttempts = attempts.filter(a => a.userId === student.id);
        const row: string[] = [student.name, student.email];

        let totalEarned = 0;
        let totalPossible = 0;

        for (const quiz of quizzes) {
          const maxScore = quiz.questions.reduce((sum, q) => sum + q.points, 0);
          const quizAttempts = studentAttempts.filter(a => a.quizId === quiz.id);

          const bestScore = quizAttempts.reduce((best, curr) => {
            return Math.max(best, curr.scoreTotal || 0);
          }, -1);

          if (bestScore >= 0) {
            row.push(`${bestScore}/${maxScore}`);
            totalEarned += bestScore;
            totalPossible += maxScore;
          } else {
            row.push('-');
          }
        }

        const average = totalPossible > 0
          ? ((totalEarned / totalPossible) * 100).toFixed(1) + '%'
          : '-';
        row.push(average);

        rows.push(row);
      }

      // Generate CSV content
      const csvContent = [
        headers.join(','),
        ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="gradebook-${courseId}.csv"`);
      res.send(csvContent);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
