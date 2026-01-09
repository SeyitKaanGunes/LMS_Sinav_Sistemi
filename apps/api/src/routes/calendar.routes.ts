import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import {
    getAuthUrl,
    getTokensFromCode,
    createCalendarEvent,
    updateCalendarEvent,
    deleteCalendarEvent,
    listUpcomingEvents,
    syncQuizDeadline,
} from '../services/calendar.service';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * GET /api/calendar/auth - Initiate Google Calendar OAuth
 */
router.get('/auth', authenticate, (req: Request, res: Response) => {
    try {
        const authUrl = getAuthUrl();
        res.json({ authUrl });
    } catch (error) {
        console.error('Calendar auth error:', error);
        res.status(500).json({ error: 'Failed to generate auth URL' });
    }
});

/**
 * GET /api/calendar/callback - OAuth callback
 */
router.get('/callback', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { code } = req.query;

        if (!code || typeof code !== 'string') {
            throw new AppError(400, 'Authorization code is required');
        }

        const tokens = await getTokensFromCode(code);

        // Store tokens
        await prisma.user.update({
            where: { id: req.user!.id },
            data: {
                googleCalendarToken: JSON.stringify(tokens),
            },
        });

        res.json({ success: true, message: 'Calendar connected successfully' });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/calendar/status - Check connection status
 */
router.get('/status', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: req.user!.id },
            select: { googleCalendarToken: true },
        });

        res.json({
            connected: !!user?.googleCalendarToken,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/calendar/disconnect - Disconnect calendar
 */
router.post('/disconnect', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        await prisma.user.update({
            where: { id: req.user!.id },
            data: {
                googleCalendarToken: null,
            },
        });

        res.json({ success: true, message: 'Calendar disconnected' });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/calendar/events - List upcoming events
 */
router.get('/events', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const events = await listUpcomingEvents(req.user!.id, 20);

        // Also get local calendar events
        const localEvents = await prisma.calendarEvent.findMany({
            where: {
                userId: req.user!.id,
                startTime: { gte: new Date() },
            },
            orderBy: { startTime: 'asc' },
            take: 20,
        });

        res.json({
            googleEvents: events,
            localEvents,
        });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/calendar/events - Create calendar event manually
 */
router.post('/events', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { title, description, startTime, endTime, location, reminderMinutes } = req.body;

        if (!title || !startTime || !endTime) {
            throw new AppError(400, 'Title, start time, and end time are required');
        }

        const eventId = await createCalendarEvent(req.user!.id, {
            title,
            description,
            startTime: new Date(startTime),
            endTime: new Date(endTime),
            location,
            reminderMinutes,
        });

        // Store in local DB
        const localEvent = await prisma.calendarEvent.create({
            data: {
                userId: req.user!.id,
                eventType: 'MANUAL',
                entityId: 'manual',
                googleEventId: eventId,
                title,
                description,
                startTime: new Date(startTime),
                endTime: new Date(endTime),
                location,
                reminderMinutes,
            },
        });

        res.json({ event: localEvent });
    } catch (error) {
        next(error);
    }
});

/**
 * DELETE /api/calendar/events/:id - Delete event
 */
router.delete('/events/:id', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { id } = req.params;

        const event = await prisma.calendarEvent.findUnique({
            where: { id },
        });

        if (!event) {
            throw new AppError(404, 'Event not found');
        }

        if (event.userId !== req.user!.id) {
            throw new AppError(403, 'Unauthorized');
        }

        // Delete from Google Calendar
        if (event.googleEventId) {
            await deleteCalendarEvent(req.user!.id, event.googleEventId);
        }

        // Delete from local DB
        await prisma.calendarEvent.delete({
            where: { id },
        });

        res.json({ success: true });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/calendar/sync/quiz/:quizId - Sync quiz deadline
 */
router.post('/sync/quiz/:quizId', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { quizId } = req.params;

        await syncQuizDeadline(req.user!.id, quizId);

        res.json({ success: true, message: 'Quiz synced to calendar' });
    } catch (error) {
        next(error);
    }
});

export default router;
