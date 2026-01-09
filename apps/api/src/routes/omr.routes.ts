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
import { omrService, Point } from '../services/omr.service';

const router = Router();

// Validation schema for process-image endpoint (Base64 image processing)
const processImageSchema = z.object({
    imageBase64: z.string().min(100, 'Image data required'),
    templateId: z.string().optional().default('standard-52q'),
    perspectiveCorners: z.array(z.object({
        x: z.number(),
        y: z.number(),
    })).length(4).optional(),
    calibration: z.object({
        calculatedGrid: z.object({
            columns: z.array(z.object({
                startX: z.number(),
                questions: z.number(),
            })),
            startY: z.number(),
            bubbleSize: z.number(),
            verticalSpacing: z.number(),
            horizontalSpacing: z.number(),
            skewPerRow: z.number(),
            bookletPosition: z.object({
                x: z.number(),
                y: z.number(),
            }),
        }),
    }).optional(),
});

// Validation schema for existing process endpoint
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
 * POST /api/omr/process-image
 * Process Base64 image and detect filled bubbles (for mobile app)
 * This endpoint handles the actual OMR processing on the backend
 */
router.post('/process-image', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        console.log('[OMR] Processing image request received');

        const data = processImageSchema.parse(req.body);
        const userId = req.user!.userId;

        // Set perspective corners if provided
        if (data.perspectiveCorners) {
            omrService.setPerspectiveCorners(data.perspectiveCorners as Point[]);
        } else {
            omrService.setPerspectiveCorners(null);
        }

        // Set calibration if provided
        if (data.calibration) {
            omrService.setCalibration(data.calibration as any);
        } else {
            omrService.setCalibration(null);
        }

        // Process the image
        const result = await omrService.processImageFromBase64(data.imageBase64);

        console.log('[OMR] Image processed successfully, found', result.answers.length, 'answers');

        await logAudit('OMR_IMAGE_PROCESSED', userId, {
            templateId: data.templateId,
            answerCount: result.answers.length,
            quality: result.quality.overall,
        });

        res.json({
            message: 'Image processed successfully',
            result: {
                booklet: result.booklet,
                classNumber: result.classNumber,
                studentNumber: result.studentNumber,
                answers: result.answers,
                quality: result.quality,
            },
        });
    } catch (error) {
        console.error('[OMR] Error processing image:', error);
        next(error);
    }
});

/**
 * POST /api/omr/perspective-correct
 * Apply perspective correction to image
 */
router.post('/perspective-correct', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { imageBase64, corners } = req.body;

        if (!imageBase64 || typeof imageBase64 !== 'string') {
            throw new AppError(400, 'imageBase64 is required');
        }

        if (!corners || !Array.isArray(corners) || corners.length !== 4) {
            throw new AppError(400, 'corners array with 4 points is required');
        }

        const base64Clean = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const imageBuffer = Buffer.from(base64Clean, 'base64');

        const correctedResult = await omrService.applyPerspectiveCorrection(imageBuffer, corners);

        res.json({
            success: true,
            correctedImageBase64: correctedResult.base64,
            width: correctedResult.width,
            height: correctedResult.height,
        });
    } catch (error) {
        console.error('[OMR] Error applying perspective correction:', error);
        next(error);
    }
});

/**
 * POST /api/omr/detect-corners
 * Auto-detect corner markers in the image
 */
router.post('/detect-corners', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { imageBase64 } = req.body;

        if (!imageBase64 || typeof imageBase64 !== 'string') {
            throw new AppError(400, 'imageBase64 is required');
        }

        const base64Clean = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const imageBuffer = Buffer.from(base64Clean, 'base64');

        const corners = await omrService.detectCorners(imageBuffer);

        res.json({
            success: !!corners,
            corners: corners || null,
        });
    } catch (error) {
        console.error('[OMR] Error detecting corners:', error);
        next(error);
    }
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

/**
 * GET /api/omr/scans/:id/export/json
 * Export single OMR scan as JSON
 */
router.get('/scans/:id/export/json', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const scan = await prisma.oMRScan.findUnique({
            where: { id },
            include: {
                user: { select: { id: true, name: true, email: true } },
                quiz: { select: { id: true, title: true } },
            },
        });

        if (!scan) {
            throw new AppError(404, 'Scan not found');
        }

        if (scan.userId !== userId && !['ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR'].includes(req.user!.role)) {
            throw new AppError(403, 'Access denied');
        }

        const exportData = {
            exportedAt: new Date().toISOString(),
            scanId: scan.id,
            quiz: scan.quiz,
            user: scan.user,
            template: scan.templateId,
            status: scan.status,
            processedAt: scan.processedAt,
            scanData: scan.scanData,
        };

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="omr-scan-${scan.id}.json"`);
        res.json(exportData);
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/omr/scans/:id/export/csv
 * Export single OMR scan as CSV
 */
router.get('/scans/:id/export/csv', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const scan = await prisma.oMRScan.findUnique({
            where: { id },
            include: {
                user: { select: { name: true } },
                quiz: { select: { title: true } },
            },
        });

        if (!scan) {
            throw new AppError(404, 'Scan not found');
        }

        if (scan.userId !== userId && !['ADMIN', 'SUPER_ADMIN', 'INSTRUCTOR'].includes(req.user!.role)) {
            throw new AppError(403, 'Access denied');
        }

        const scanData = scan.scanData as any;
        const answers = scanData?.answers || [];

        // CSV header
        let csv = 'Question,Answer,Confidence\n';

        // CSV rows
        for (const ans of answers) {
            csv += `${ans.question},${ans.answer || ''},${(ans.confidence * 100).toFixed(1)}%\n`;
        }

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="omr-scan-${scan.id}.csv"`);
        res.send(csv);
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/omr/export/batch
 * Export multiple OMR scans as JSON (for quiz grading)
 */
router.post('/export/batch', authenticate, authorize('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'), async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { quizId, scanIds } = req.body;

        let where: any = {};

        if (scanIds && scanIds.length > 0) {
            where.id = { in: scanIds };
        } else if (quizId) {
            where.quizId = quizId;
        } else {
            throw new AppError(400, 'Either quizId or scanIds required');
        }

        const scans = await prisma.oMRScan.findMany({
            where,
            include: {
                user: { select: { id: true, name: true, email: true } },
                quiz: { select: { id: true, title: true } },
            },
            orderBy: { createdAt: 'desc' },
        });

        const exportData = {
            exportedAt: new Date().toISOString(),
            totalScans: scans.length,
            quizId,
            scans: scans.map(scan => ({
                scanId: scan.id,
                user: scan.user,
                status: scan.status,
                processedAt: scan.processedAt,
                scanData: scan.scanData,
            })),
        };

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="omr-batch-export-${quizId || 'all'}.json"`);
        res.json(exportData);
    } catch (error) {
        next(error);
    }
});

export default router;
