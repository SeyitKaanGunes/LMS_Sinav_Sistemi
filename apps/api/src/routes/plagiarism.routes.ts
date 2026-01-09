import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { plagiarismService } from '../services/plagiarism.service';
import { logAudit } from '../lib/audit';

const router = Router();

/**
 * POST /api/plagiarism/check - Check text for plagiarism
 */
router.post('/check', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId, role } = req.user!;
        const { text, questionId, attemptId } = req.body;

        if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
            throw new AppError(403, 'Instructor access required');
        }

        if (!text || text.trim().length < 50) {
            throw new AppError(400, 'Text must be at least 50 characters');
        }

        // Get previous submissions for comparison
        let previousSubmissions: Array<{ id: string; text: string; userId: string; userName: string }> = [];

        if (questionId) {
            const answers = await prisma.attemptAnswer.findMany({
                where: {
                    questionId,
                    answerJson: { not: null },
                },
                include: {
                    attempt: {
                        include: { user: true },
                    },
                },
                take: 100, // Limit for performance
            });

            previousSubmissions = answers
                .filter(a => a.answerJson && a.attempt.id !== attemptId)
                .map(a => ({
                    id: a.id,
                    text: typeof a.answerJson === 'string' ? a.answerJson : JSON.stringify(a.answerJson),
                    userId: a.attempt.userId,
                    userName: a.attempt.user.name,
                }));
        }

        const result = await plagiarismService.checkAgainstQuizSubmissions(text, previousSubmissions);

        // Log high similarity
        if (result.overallScore >= 50) {
            await logAudit('PLAGIARISM_DETECTED', userId, {
                attemptId,
                questionId,
                similarity: result.overallScore,
            });
        }

        res.json(result);
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/plagiarism/compare - Compare two texts
 */
router.post('/compare', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { role } = req.user!;
        const { text1, text2 } = req.body;

        if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
            throw new AppError(403, 'Instructor access required');
        }

        if (!text1 || !text2) {
            throw new AppError(400, 'Both texts are required');
        }

        const result = await plagiarismService.compareSubmissions(text1, text2);

        res.json(result);
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/plagiarism/batch-check - Check multiple submissions
 */
router.post('/batch-check', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { role } = req.user!;
        const { questionId } = req.body;

        if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
            throw new AppError(403, 'Instructor access required');
        }

        if (!questionId) {
            throw new AppError(400, 'questionId is required');
        }

        // Get all submissions for this question
        const answers = await prisma.attemptAnswer.findMany({
            where: {
                questionId,
                answerJson: { not: null },
            },
            include: {
                attempt: {
                    include: { user: true },
                },
            },
        });

        const results: Array<{
            answerId: string;
            userName: string;
            similarity: number;
            flagged: boolean;
        }> = [];

        // Compare each submission against all others
        for (let i = 0; i < answers.length; i++) {
            const current = answers[i];
            const others = answers.filter((_, idx) => idx !== i);

            const currentText = typeof current.answerJson === 'string'
                ? current.answerJson
                : JSON.stringify(current.answerJson);

            const otherTexts = others.map(a => ({
                id: a.id,
                text: typeof a.answerJson === 'string' ? a.answerJson : JSON.stringify(a.answerJson),
                userId: a.attempt.userId,
                userName: a.attempt.user.name,
            }));

            const result = await plagiarismService.checkAgainstQuizSubmissions(currentText, otherTexts);

            results.push({
                answerId: current.id,
                userName: current.attempt.user.name,
                similarity: result.overallScore,
                flagged: result.overallScore >= 50,
            });
        }

        // Sort by similarity
        results.sort((a, b) => b.similarity - a.similarity);

        const flaggedCount = results.filter(r => r.flagged).length;

        res.json({
            totalChecked: results.length,
            flaggedCount,
            results,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/plagiarism/report/:attemptId - Get plagiarism report for attempt
 */
router.get('/report/:attemptId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { role } = req.user!;
        const { attemptId } = req.params;

        if (!['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role)) {
            throw new AppError(403, 'Instructor access required');
        }

        const attempt = await prisma.attempt.findUnique({
            where: { id: attemptId },
            include: {
                user: true,
                quiz: true,
                answers: {
                    include: { question: true },
                },
            },
        });

        if (!attempt) {
            throw new AppError(404, 'Attempt not found');
        }

        // Check text-based answers
        const textAnswers = attempt.answers.filter(a =>
            a.question.type === 'LONG_ANSWER' ||
            a.question.type === 'SHORT_ANSWER' ||
            a.question.type === 'CODE_EXECUTION'
        );

        const reports = [];

        for (const answer of textAnswers) {
            if (!answer.answerJson) continue;

            const text = typeof answer.answerJson === 'string'
                ? answer.answerJson
                : JSON.stringify(answer.answerJson);

            // Get other submissions
            const others = await prisma.attemptAnswer.findMany({
                where: {
                    questionId: answer.questionId,
                    id: { not: answer.id },
                    answerJson: { not: null },
                },
                include: {
                    attempt: { include: { user: true } },
                },
                take: 50,
            });

            const otherTexts = others.map(a => ({
                id: a.id,
                text: typeof a.answerJson === 'string' ? a.answerJson : JSON.stringify(a.answerJson),
                userId: a.attempt.userId,
                userName: a.attempt.user.name,
            }));

            const result = await plagiarismService.checkAgainstQuizSubmissions(text, otherTexts);

            reports.push({
                questionId: answer.questionId,
                questionPrompt: answer.question.prompt.substring(0, 100) + '...',
                ...result,
            });
        }

        res.json({
            attemptId,
            studentName: attempt.user.name,
            quizTitle: attempt.quiz.title,
            reports,
            overallFlagged: reports.some(r => r.overallScore >= 50),
        });
    } catch (error) {
        next(error);
    }
});

export default router;
