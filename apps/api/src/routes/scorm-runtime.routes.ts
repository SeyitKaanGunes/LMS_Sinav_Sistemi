// SCORM Runtime API endpoints - CMI data management

import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';
import { authenticate } from '../middleware/auth';

const router = Router();

/**
 * Get CMI data value
 * GET /api/scorm/runtime/:attemptId/cmi/:element
 */
router.get('/runtime/:attemptId/cmi/:element(*)', authenticate, async (req, res, next) => {
    try {
        const { attemptId, element } = req.params;

        const attempt = await prisma.sCORMAttempt.findUnique({
            where: { id: attemptId },
        });

        if (!attempt) {
            throw new AppError(404, 'Attempt not found');
        }

        if (attempt.userId !== req.user!.userId) {
            throw new AppError(403, 'Access denied');
        }

        // Map CMI elements to database fields
        let value: any = '';

        switch (element) {
            case 'cmi.core.lesson_status':
            case 'cmi.completion_status': // SCORM 2004
                value = attempt.lessonStatus || 'incomplete';
                break;

            case 'cmi.core.score.raw':
            case 'cmi.score.raw':
                value = attempt.scoreRaw?.toString() || '';
                break;

            case 'cmi.core.score.max':
            case 'cmi.score.max':
                value = attempt.scoreMax?.toString() || '100';
                break;

            case 'cmi.core.score.min':
            case 'cmi.score.min':
                value = attempt.scoreMin?.toString() || '0';
                break;

            case 'cmi.core.total_time':
            case 'cmi.total_time':
                value = attempt.totalTime || '0000:00:00.00';
                break;

            case 'cmi.core.session_time':
            case 'cmi.session_time':
                value = attempt.sessionTime || '0000:00:00.00';
                break;

            case 'cmi.core.lesson_location':
            case 'cmi.location':
                value = attempt.location || '';
                break;

            case 'cmi.suspend_data':
                value = attempt.suspendData || '';
                break;

            case 'cmi.launch_data':
                value = '';
                break;

            case 'cmi.student_id':
            case 'cmi.learner_id':
                value = attempt.userId;
                break;

            default:
                // Check in additional CMI data (JSON)
                const cmiData = attempt.cmiData as any;
                value = cmiData?.[element] || '';
        }

        res.json({ value });
    } catch (error) {
        next(error);
    }
});

/**
 * Set CMI data value
 * POST /api/scorm/runtime/:attemptId/cmi/:element
 */
router.post('/runtime/:attemptId/cmi/:element(*)', authenticate, async (req, res, next) => {
    try {
        const { attemptId, element } = req.params;
        const { value } = req.body;

        const attempt = await prisma.sCORMAttempt.findUnique({
            where: { id: attemptId },
        });

        if (!attempt) {
            throw new AppError(404, 'Attempt not found');
        }

        if (attempt.userId !== req.user!.userId) {
            throw new AppError(403, 'Access denied');
        }

        // Update data based on element
        const updateData: any = {};

        switch (element) {
            case 'cmi.core.lesson_status':
            case 'cmi.completion_status':
                updateData.lessonStatus = value;
                if (value === 'completed' || value === 'passed') {
                    updateData.completedAt = new Date();
                }
                break;

            case 'cmi.core.score.raw':
            case 'cmi.score.raw':
                updateData.scoreRaw = parseFloat(value);
                break;

            case 'cmi.core.score.max':
            case 'cmi.score.max':
                updateData.scoreMax = parseFloat(value);
                break;

            case 'cmi.core.score.min':
            case 'cmi.score.min':
                updateData.scoreMin = parseFloat(value);
                break;

            case 'cmi.core.session_time':
            case 'cmi.session_time':
                updateData.sessionTime = value;
                break;

            case 'cmi.core.total_time':
            case 'cmi.total_time':
                updateData.totalTime = value;
                break;

            case 'cmi.core.lesson_location':
            case 'cmi.location':
                updateData.location = value;
                break;

            case 'cmi.suspend_data':
                updateData.suspendData = value;
                break;

            default:
                // Store in additional CMI data (JSON)
                const cmiData = (attempt.cmiData as any) || {};
                cmiData[element] = value;
                updateData.cmiData = cmiData;
        }

        updateData.lastAccessedAt = new Date();

        await prisma.sCORMAttempt.update({
            where: { id: attemptId },
            data: updateData,
        });

        res.json({ success: true });
    } catch (error) {
        next(error);
    }
});

/**
 * Commit CMI data (save current state)
 * POST /api/scorm/runtime/:attemptId/commit
 */
router.post('/runtime/:attemptId/commit', authenticate, async (req, res, next) => {
    try {
        const { attemptId } = req.params;

        const attempt = await prisma.sCORMAttempt.findUnique({
            where: { id: attemptId },
            select: { userId: true },
        });

        if (!attempt) {
            throw new AppError(404, 'Attempt not found');
        }

        if (attempt.userId !== req.user!.userId) {
            throw new AppError(403, 'Access denied');
        }

        await prisma.sCORMAttempt.update({
            where: { id: attemptId },
            data: {
                lastAccessedAt: new Date(),
            },
        });

        res.json({ success: true });
    } catch (error) {
        next(error);
    }
});

/**
 * Finish attempt
 * POST /api/scorm/runtime/:attemptId/finish
 */
router.post('/runtime/:attemptId/finish', authenticate, async (req, res, next) => {
    try {
        const { attemptId } = req.params;

        const attempt = await prisma.sCORMAttempt.findUnique({
            where: { id: attemptId },
        });

        if (!attempt) {
            throw new AppError(404, 'Attempt not found');
        }

        if (attempt.userId !== req.user!.userId) {
            throw new AppError(403, 'Access denied');
        }

        // Mark as completed if not already
        const updateData: any = {
            lastAccessedAt: new Date(),
        };

        if (!attempt.completedAt && attempt.lessonStatus === 'completed') {
            updateData.completedAt = new Date();
        }

        await prisma.sCORMAttempt.update({
            where: { id: attemptId },
            data: updateData,
        });

        res.json({ success: true });
    } catch (error) {
        next(error);
    }
});

export default router;
