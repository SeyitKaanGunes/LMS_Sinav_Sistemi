import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { codeExecutionService } from '../services/code-execution.service';
import { AppError } from '../middleware/errorHandler';
import { prisma } from '../lib/prisma';

const router = Router();

/**
 * POST /api/code-execution/run - Execute code (test run)
 */
router.post('/run', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { code, language, input } = req.body;

        if (!code || !language) {
            throw new AppError(400, 'Code and language are required');
        }

        const result = await codeExecutionService.executeCode(code, language, input);

        res.json({ result });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/code-execution/test - Run code against test cases
 */
router.post('/test', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { code, language, testCases, timeLimit, memoryLimit } = req.body;

        if (!code || !language || !testCases) {
            throw new AppError(400, 'Code, language, and test cases are required');
        }

        const results = await codeExecutionService.runTestCases(
            code,
            language,
            testCases,
            timeLimit,
            memoryLimit
        );

        res.json(results);
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/code-execution/languages - Get supported languages
 */
router.get('/languages', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const languages = codeExecutionService.getSupportedLanguages();
        res.json({ languages });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/code-execution/submit - Submit code for grading
 */
router.post('/submit', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId } = req.user!;
        const { attemptId, questionId, code, language } = req.body;

        if (!attemptId || !questionId || !code || !language) {
            throw new AppError(400, 'Missing required fields');
        }

        // Get question
        const question = await prisma.question.findUnique({
            where: { id: questionId },
            include: { quiz: true },
        });

        if (!question) {
            throw new AppError(404, 'Question not found');
        }

        if (question.type !== 'CODE_EXECUTION') {
            throw new AppError(400, 'Not a code execution question');
        }

        // Parse question data
        const questionData = JSON.parse(question.codeDataJson || '{}');
        const testCases = questionData.testCases || [];

        // Run code against test cases
        const results = await codeExecutionService.runTestCases(
            code,
            language,
            testCases,
            questionData.timeLimit,
            questionData.memoryLimit
        );

        // Calculate score
        const pointsEarned = results.score * question.points;

        // Save answer
        await prisma.attemptAnswer.upsert({
            where: {
                attemptId_questionId: {
                    attemptId,
                    questionId,
                },
            },
            create: {
                attemptId,
                questionId,
                answerText: code,
                answerJson: JSON.stringify({
                    language,
                    results: results.results,
                }),
                pointsEarned,
                isCorrect: results.allPassed,
            },
            update: {
                answerText: code,
                answerJson: JSON.stringify({
                    language,
                    results: results.results,
                }),
                pointsEarned,
                isCorrect: results.allPassed,
            },
        });

        res.json({
            results,
            pointsEarned,
            maxPoints: question.points,
        });
    } catch (error) {
        next(error);
    }
});

export default router;
