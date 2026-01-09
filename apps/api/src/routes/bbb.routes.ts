import { Router, Request, Response, NextFunction } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { getBbbService } from '../services/bbb.service';
import { prisma } from '../lib/prisma';
import { v4 as uuidv4 } from 'uuid';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * POST /api/bbb/meetings - Create new BBB meeting
 */
router.post(
    '/meetings',
    authenticate,
    authorize('INSTRUCTOR', 'ADMIN', 'SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { name, courseId, quizId, welcome, record, autoStartRecord, maxParticipants } = req.body;

            // Validate: courseId or quizId must be provided
            if (!courseId && !quizId) {
                throw new AppError(400, 'Either courseId or quizId must be provided');
            }

            // Generate meeting credentials
            const meetingID = `meeting-${uuidv4()}`;
            const attendeePW = Math.random().toString(36).substring(2, 15);
            const moderatorPW = Math.random().toString(36).substring(2, 15);

            // Create meeting in BBB
            const bbbService = await getBbbService();
            await bbbService.createMeeting({
                meetingID,
                name,
                attendeePW: attendeePW,
                moderatorPW: moderatorPW,
                welcome,
                record: record ?? false,
                autoStartRecording: autoStartRecord ?? false,
                maxParticipants,
            });

            // Store in database
            const meeting = await prisma.bbbMeeting.create({
                data: {
                    meetingId: meetingID,
                    name,
                    attendeePw: attendeePW,
                    moderatorPw: moderatorPW,
                    courseId: courseId || null,
                    quizId: quizId || null,
                    createdBy: req.user!.id,
                    welcome,
                    record: record ?? false,
                    autoStartRecord: autoStartRecord ?? false,
                    maxParticipants,
                    isRunning: true,
                    startTime: new Date(),
                },
                include: {
                    course: { select: { id: true, title: true } },
                    quiz: { select: { id: true, title: true } },
                    creator: { select: { id: true, name: true } },
                },
            });

            res.json({ meeting });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/bbb/meetings - List meetings
 */
router.get(
    '/meetings',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { courseId, quizId } = req.query;

            const where: any = {};

            if (courseId) where.courseId = courseId as string;
            if (quizId) where.quizId = quizId as string;

            // Instructors see all, students see only their course/quiz meetings
            if (req.user!.role === 'STUDENT') {
                // TODO: Filter by enrolled courses
            }

            const meetings = await prisma.bbbMeeting.findMany({
                where,
                include: {
                    course: { select: { id: true, title: true } },
                    quiz: { select: { id: true, title: true } },
                    creator: { select: { id: true, name: true } },
                },
                orderBy: {
                    createdAt: 'desc',
                },
            });

            res.json({ meetings });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/bbb/meetings/:id - Get single meeting
 */
router.get(
    '/meetings/:id',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const meeting = await prisma.bbbMeeting.findUnique({
                where: { id: req.params.id },
                include: {
                    course: { select: { id: true, title: true } },
                    quiz: { select: { id: true, title: true } },
                    creator: { select: { id: true, name: true } },
                },
            });

            if (!meeting) {
                throw new AppError(404, 'Meeting not found');
            }

            // Check running status
            const bbbService = await getBbbService();
            const isRunning = await bbbService.isMeetingRunning(meeting.meetingId);

            // Update running status if changed
            if (meeting.isRunning !== isRunning) {
                await prisma.bbbMeeting.update({
                    where: { id: req.params.id },
                    data: { isRunning },
                });
                meeting.isRunning = isRunning;
            }

            res.json({ meeting });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/bbb/meetings/:id/join - Get join URL
 */
router.get(
    '/meetings/:id/join',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const meeting = await prisma.bbbMeeting.findUnique({
                where: { id: req.params.id },
            });

            if (!meeting) {
                throw new AppError(404, 'Meeting not found');
            }

            const bbbService = await getBbbService();

            // Determine role-based password
            const isModerator = ['INSTRUCTOR', 'ADMIN', 'SUPER_ADMIN'].includes(req.user!.role);
            const password = isModerator ? meeting.moderatorPw : meeting.attendeePw;

            // Generate join URL
            const joinUrl = bbbService.getJoinUrl({
                meetingID: meeting.meetingId,
                fullName: req.user!.name,
                password,
                userID: req.user!.id,
            });

            res.json({ joinUrl, isModerator });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /api/bbb/meetings/:id - End meeting
 */
router.delete(
    '/meetings/:id',
    authenticate,
    authorize('INSTRUCTOR', 'ADMIN', 'SUPER_ADMIN'),
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const meeting = await prisma.bbbMeeting.findUnique({
                where: { id: req.params.id },
            });

            if (!meeting) {
                throw new AppError(404, 'Meeting not found');
            }

            // End meeting in BBB
            const bbbService = await getBbbService();
            await bbbService.endMeeting(meeting.meetingId, meeting.moderatorPw);

            // Update database
            await prisma.bbbMeeting.update({
                where: { id: req.params.id },
                data: {
                    isRunning: false,
                    endTime: new Date(),
                },
            });

            res.json({ message: 'Meeting ended successfully' });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/bbb/meetings/:id/recordings - Get meeting recordings
 */
router.get(
    '/meetings/:id/recordings',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const meeting = await prisma.bbbMeeting.findUnique({
                where: { id: req.params.id },
            });

            if (!meeting) {
                throw new AppError(404, 'Meeting not found');
            }

            if (!meeting.record) {
                return res.json({ recordings: [] });
            }

            const bbbService = await getBbbService();
            const recordingsData = await bbbService.getRecordings(meeting.meetingId);

            // Parse XML response (simplified)
            res.json({ recordingsData });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
