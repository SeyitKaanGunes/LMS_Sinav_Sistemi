/**
 * OMR (Optical Mark Reader) Routes
 * Handle optical form scanning and processing
 */

import { Router, Request, Response, NextFunction } from 'express';
import { AppError } from '../middleware/errorHandler';
import { authenticate, authorize } from '../middleware/auth';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { z } from 'zod';

const router = Router();

// Validation schema
const processOMRSchema = z.object({
    imageUri: z.string().optional(),
    imageBase64: z.string().optional(),
    templateId: z.string().default('standard-52q'),
    quizId: z.string().optional(),
    scanData: z.object({
        booklet: z.string().optional(),
        classNumber: z.string().optional(),
        studentNumber: z.string().optional(),
        answers: z.array(z.object({
            question: z.number(),
            answer: z.string(),
            confidence: z.number(),
        })),
        quality: z.object({
            overall: z.number(),
            alignment: z.number(),
            clarity: z.number(),
        }),
    }),
});

/**
 * POST /api/omr/process
 * Submit OMR scan for processing/validation
 */
router.post('/process', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        console.log('[OMR] Received request:', { body: JSON.stringify(req.body).substring(0, 200) });

        const data = processOMRSchema.parse(req.body);
        const userId = req.user!.userId;

        console.log('[OMR] Data validated, creating scan for user:', userId);

        // Create OMR scan record
        const createData: any = {
            user: {
                connect: { id: userId }
            },
            templateId: data.templateId,
            scanData: data.scanData as any, // JSON field
            imageUri: data.imageUri,
            imageBase64: data.imageBase64,
            status: 'PROCESSED',
            processedAt: new Date(),
        };

        if (data.quizId) {
            createData.quiz = { connect: { id: data.quizId } };
        }

        const omrScan = await prisma.oMRScan.create({
            data: createData,
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                quiz: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
        });

        console.log('[OMR] Scan created successfully:', omrScan.id);

        await logAudit('OMR_SCAN', userId, {
            scanId: omrScan.id,
            quizId: data.quizId,
            quality: data.scanData.quality.overall,
        });

        res.json({
            message: 'OMR scan processed successfully',
            scan: omrScan,
        });
    } catch (error) {
        console.error('[OMR] Error processing scan:', error);
        console.error('[OMR] Error details:', {
            name: (error as any).name,
            message: (error as any).message,
            stack: (error as any).stack
        });
        next(error);
    }
});

/**
 * GET /api/omr/scans
 * Get user's OMR scan history
 */
router.get('/scans', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.user!.userId;
        const { quizId } = req.query;

        const where: any = { userId };
        if (quizId) {
            where.quizId = quizId;
        }

        const scans = await prisma.oMRScan.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 50,
            include: {
                quiz: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
        });

        res.json({ scans });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/omr/scans/:id
 * Get specific OMR scan details
 */
router.get('/scans/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const scan = await prisma.oMRScan.findUnique({
            where: { id },
            include: {
                user: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                quiz: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
        });

        if (!scan) {
            throw new AppError(404, 'Scan not found');
        }

        // Check permissions
        if (scan.userId !== userId && !['ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR'].includes(req.user!.role)) {
            throw new AppError(403, 'Access denied');
        }

        res.json({ scan });
    } catch (error) {
        next(error);
    }
});

/**
 * DELETE /api/omr/scans/:id
 * Delete an OMR scan
 */
router.delete('/scans/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const scan = await prisma.oMRScan.findUnique({
            where: { id },
        });

        if (!scan) {
            throw new AppError(404, 'Scan not found');
        }

        // Only owner or admin can delete
        if (scan.userId !== userId && !['ADMIN', 'SUPER_ADMIN'].includes(req.user!.role)) {
            throw new AppError(403, 'Access denied');
        }

        await prisma.oMRScan.delete({ where: { id } });

        await logAudit('OMR_SCAN_DELETED', userId, { scanId: id });

        res.json({ message: 'Scan deleted successfully' });
    } catch (error) {
        next(error);
    }
});

export default router;
