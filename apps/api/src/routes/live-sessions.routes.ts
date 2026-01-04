import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

// Validation schemas
const createSessionSchema = z.object({
    title: z.string().min(1),
    description: z.string().optional(),
    courseId: z.string().optional(),
    quizId: z.string().optional(),
    startTime: z.string().datetime(),
    maxParticipants: z.number().int().positive().optional(),
    password: z.string().optional(),
});

const listSessionsSchema = z.object({
    courseId: z.string().optional(),
    status: z.enum(['SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED']).optional(),
});

/**
 * POST /api/live-sessions
 * Create a new live session
 */
router.post('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const data = createSessionSchema.parse(req.body);
        const userId = req.user!.userId;

        // Generate unique room ID
        const roomId = `lms-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

        // Create live session
        const session = await prisma.liveSession.create({
            data: {
                title: data.title,
                description: data.description,
                courseId: data.courseId,
                quizId: data.quizId,
                roomId,
                password: data.password,
                hostId: userId,
                startTime: new Date(data.startTime),
                maxParticipants: data.maxParticipants,
                status: 'SCHEDULED',
            },
            include: {
                host: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                course: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
            },
        });

        // Generate Jitsi join URL
        const jitsiServer = process.env.JITSI_SERVER || 'https://meet.jit.si';
        const joinUrl = `${jitsiServer}/${roomId}`;

        res.json({
            message: 'Live session created successfully',
            session,
            joinUrl,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/live-sessions
 * List live sessions
 */
router.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const query = listSessionsSchema.parse(req.query);
        const userId = req.user!.userId;

        const where: any = {};

        // Filter by course
        if (query.courseId) {
            where.courseId = query.courseId;
        }

        // Filter by status
        if (query.status) {
            where.status = query.status;
        }

        const sessions = await prisma.liveSession.findMany({
            where,
            include: {
                host: {
                    select: {
                        id: true,
                        name: true,
                    },
                },
                course: {
                    select: {
                        id: true,
                        title: true,
                    },
                },
                _count: {
                    select: {
                        participants: true,
                    },
                },
            },
            orderBy: {
                startTime: 'desc',
            },
        });

        res.json({
            sessions,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/live-sessions/:id
 * Get session details
 */
router.get('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;

        const session = await prisma.liveSession.findUnique({
            where: { id },
            include: {
                host: {
                    select: {
                        id: true,
                        name: true,
                        email: true,
                    },
                },
                course: true,
                participants: {
                    include: {
                        user: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                    },
                },
            },
        });

        if (!session) {
            throw new AppError(404, 'Session not found');
        }

        res.json({ session });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/live-sessions/:id/join
 * Join a live session
 */
router.post('/:id/join', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const session = await prisma.liveSession.findUnique({
            where: { id },
        });

        if (!session) {
            throw new AppError(404, 'Session not found');
        }

        // Check if session is live or scheduled
        if (session.status === 'ENDED' || session.status === 'CANCELLED') {
            throw new AppError(400, 'Session is not available');
        }

        // Update session status to LIVE if it's scheduled
        if (session.status === 'SCHEDULED') {
            await prisma.liveSession.update({
                where: { id },
                data: { status: 'LIVE' },
            });
        }

        // Create or update participant record
        await prisma.sessionParticipant.upsert({
            where: {
                sessionId_userId: {
                    sessionId: id,
                    userId,
                },
            },
            create: {
                sessionId: id,
                userId,
                joinedAt: new Date(),
            },
            update: {
                joinedAt: new Date(),
                leftAt: null,
            },
        });

        // Generate join URL
        const jitsiServer = process.env.JITSI_SERVER || 'https://meet.jit.si';
        const joinUrl = `${jitsiServer}/${session.roomId}`;

        res.json({
            message: 'Joined session successfully',
            joinUrl,
            roomId: session.roomId,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/live-sessions/:id/leave
 * Leave a live session
 */
router.post('/:id/leave', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        await prisma.sessionParticipant.updateMany({
            where: {
                sessionId: id,
                userId,
            },
            data: {
                leftAt: new Date(),
            },
        });

        res.json({
            message: 'Left session successfully',
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/live-sessions/:id/end
 * End a live session (host only)
 */
router.post('/:id/end', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const session = await prisma.liveSession.findUnique({
            where: { id },
        });

        if (!session) {
            throw new AppError(404, 'Session not found');
        }

        if (session.hostId !== userId) {
            throw new AppError(403, 'Only the host can end the session');
        }

        await prisma.liveSession.update({
            where: { id },
            data: {
                status: 'ENDED',
                endTime: new Date(),
            },
        });

        res.json({
            message: 'Session ended successfully',
        });
    } catch (error) {
        next(error);
    }
});

/**
 * DELETE /api/live-sessions/:id
 * Delete a session (host only)
 */
router.delete('/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;
        const userId = req.user!.userId;

        const session = await prisma.liveSession.findUnique({
            where: { id },
        });

        if (!session) {
            throw new AppError(404, 'Session not found');
        }

        if (session.hostId !== userId) {
            throw new AppError(403, 'Only the host can delete the session');
        }

        await prisma.liveSession.delete({
            where: { id },
        });

        res.json({
            message: 'Session deleted successfully',
        });
    } catch (error) {
        next(error);
    }
});

export default router;
