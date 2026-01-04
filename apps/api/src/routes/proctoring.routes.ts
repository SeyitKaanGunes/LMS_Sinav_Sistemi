import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma';
import { logAudit } from '../lib/audit';
import { AppError } from '../middleware/errorHandler';
import { authenticate, authorizeRoles } from '../middleware/auth';
import multer from 'multer';
import path from 'path';
import fs from 'fs';

const router = Router();

// Configure multer for video/image uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, '../../storage/proctoring');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, `${file.fieldname}-${uniqueSuffix}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 100 * 1024 * 1024, // 100MB max per chunk
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'video/webm',
      'video/mp4',
      'video/x-matroska',
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/octet-stream', // For blob data
    ];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type'));
    }
  },
});

// Trust score deductions for different event types
const EVENT_SEVERITY_MAP: Record<string, { severity: number; deduction: number }> = {
  FACE_NOT_DETECTED: { severity: 3, deduction: 5 },
  MULTIPLE_FACES: { severity: 4, deduction: 10 },
  TAB_SWITCH: { severity: 3, deduction: 5 },
  WINDOW_BLUR: { severity: 2, deduction: 3 },
  COPY_PASTE_ATTEMPT: { severity: 3, deduction: 5 },
  RIGHT_CLICK: { severity: 1, deduction: 1 },
  DEVTOOLS_OPEN: { severity: 5, deduction: 15 },
  SCREEN_SHARE_STOPPED: { severity: 4, deduction: 10 },
  AUDIO_DETECTED: { severity: 2, deduction: 3 },
  PHONE_DETECTED: { severity: 4, deduction: 10 },
  LOOKING_AWAY: { severity: 2, deduction: 3 },
  IDENTITY_MISMATCH: { severity: 5, deduction: 20 },
  RECORDING_STARTED: { severity: 0, deduction: 0 },
  RECORDING_STOPPED: { severity: 1, deduction: 2 },
  RECORDING_ERROR: { severity: 3, deduction: 5 },
};

// POST /api/proctoring/sessions - Start a proctoring session
router.post(
  '/sessions',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.userId;
      const {
        attemptId,
        quizId,
        webcamEnabled = true,
        screenShareEnabled = false,
        audioMonitoring = false,
        faceDetectionEnabled = true,
      } = req.body;

      if (!attemptId || !quizId) {
        throw new AppError(400, 'attemptId and quizId are required');
      }

      // Verify attempt exists and belongs to user
      const attempt = await prisma.attempt.findUnique({
        where: { id: attemptId },
        include: { quiz: true },
      });

      if (!attempt) {
        throw new AppError(404, 'Attempt not found');
      }

      if (attempt.userId !== userId) {
        throw new AppError(403, 'Attempt does not belong to user');
      }

      if (attempt.submittedAt) {
        throw new AppError(400, 'Attempt already submitted');
      }

      // Check if session already exists
      const existingSession = await prisma.proctorSession.findUnique({
        where: { attemptId },
      });

      if (existingSession) {
        return res.json({ session: existingSession });
      }

      // Create new session
      const session = await prisma.proctorSession.create({
        data: {
          attemptId,
          userId,
          quizId,
          webcamEnabled,
          screenShareEnabled,
          audioMonitoring,
          faceDetectionEnabled,
        },
      });

      await logAudit('PROCTOR_SESSION_STARTED', userId, {
        sessionId: session.id,
        attemptId,
        quizId,
      });

      res.status(201).json({ session });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/proctoring/sessions/:id/end - End a proctoring session
router.patch(
  '/sessions/:id/end',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;

      const session = await prisma.proctorSession.findUnique({
        where: { id },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      if (session.userId !== userId) {
        throw new AppError(403, 'Session does not belong to user');
      }

      if (session.endedAt) {
        return res.json({ session });
      }

      // Update session and all recordings
      const updatedSession = await prisma.proctorSession.update({
        where: { id },
        data: { endedAt: new Date() },
        include: {
          recordings: true,
          events: true,
        },
      });

      // Mark any active recordings as completed
      await prisma.proctorRecording.updateMany({
        where: {
          sessionId: id,
          status: 'RECORDING',
        },
        data: {
          status: 'COMPLETED',
          endedAt: new Date(),
        },
      });

      await logAudit('PROCTOR_SESSION_ENDED', userId, {
        sessionId: id,
        trustScore: updatedSession.trustScore,
        eventCount: updatedSession.events.length,
      });

      res.json({ session: updatedSession });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/proctoring/sessions/:id/recordings - Upload recording chunk
router.post(
  '/sessions/:id/recordings',
  authenticate,
  upload.single('video'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;
      const { type = 'WEBCAM', chunkIndex = 0, totalChunks = 1, duration } = req.body;

      const session = await prisma.proctorSession.findUnique({
        where: { id },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      if (session.userId !== userId) {
        throw new AppError(403, 'Session does not belong to user');
      }

      if (!req.file) {
        throw new AppError(400, 'No video file uploaded');
      }

      // Create recording record
      const recording = await prisma.proctorRecording.create({
        data: {
          sessionId: id,
          type: type as 'WEBCAM' | 'SCREEN' | 'AUDIO',
          filePath: req.file.path,
          fileUrl: `/storage/proctoring/${req.file.filename}`,
          fileSize: req.file.size,
          mimeType: req.file.mimetype,
          chunkIndex: parseInt(chunkIndex),
          totalChunks: parseInt(totalChunks),
          duration: duration ? parseInt(duration) : null,
          status: parseInt(chunkIndex) + 1 >= parseInt(totalChunks) ? 'COMPLETED' : 'UPLOADING',
          uploadedAt: new Date(),
        },
      });

      // Log recording event
      await prisma.proctorEvent.create({
        data: {
          sessionId: id,
          type: 'RECORDING_STARTED',
          severity: 0,
          description: `${type} recording chunk ${chunkIndex + 1}/${totalChunks} uploaded`,
          metadataJson: JSON.stringify({
            recordingId: recording.id,
            chunkIndex,
            totalChunks,
            fileSize: req.file.size,
          }),
        },
      });

      res.status(201).json({ recording });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/proctoring/sessions/:id/events - Log a proctoring event
router.post(
  '/sessions/:id/events',
  authenticate,
  upload.single('screenshot'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;
      const { type, description, metadata, recordingTimestamp } = req.body;

      if (!type) {
        throw new AppError(400, 'Event type is required');
      }

      const session = await prisma.proctorSession.findUnique({
        where: { id },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      if (session.userId !== userId) {
        throw new AppError(403, 'Session does not belong to user');
      }

      // Get severity and deduction from map
      const eventConfig = EVENT_SEVERITY_MAP[type] || { severity: 1, deduction: 0 };

      // Create event
      const event = await prisma.proctorEvent.create({
        data: {
          sessionId: id,
          type: type as any,
          severity: eventConfig.severity,
          description,
          metadataJson: metadata ? JSON.stringify(metadata) : null,
          screenshotPath: req.file?.path,
          screenshotUrl: req.file ? `/storage/proctoring/${req.file.filename}` : null,
          recordingTimestamp: recordingTimestamp ? parseInt(recordingTimestamp) : null,
        },
      });

      // Update trust score
      if (eventConfig.deduction > 0) {
        const newTrustScore = Math.max(0, session.trustScore - eventConfig.deduction);
        await prisma.proctorSession.update({
          where: { id },
          data: {
            trustScore: newTrustScore,
            flagged: newTrustScore < 50 || eventConfig.severity >= 4,
          },
        });
      }

      res.status(201).json({ event });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/proctoring/sessions/:id/identity - Submit identity verification (by session ID)
router.post(
  '/sessions/:id/identity',
  authenticate,
  upload.fields([
    { name: 'idDocument', maxCount: 1 },
    { name: 'faceCapture', maxCount: 1 },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user!.userId;
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };

      const session = await prisma.proctorSession.findUnique({
        where: { id },
        include: { identityVerification: true },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      if (session.userId !== userId) {
        throw new AppError(403, 'Session does not belong to user');
      }

      const idDocument = files['idDocument']?.[0];
      const faceCapture = files['faceCapture']?.[0];

      if (!idDocument || !faceCapture) {
        throw new AppError(400, 'Both ID document and face capture are required');
      }

      // Create or update identity verification
      const verification = await prisma.proctorIdentityVerification.upsert({
        where: { sessionId: id },
        update: {
          idDocumentPath: idDocument.path,
          idDocumentUrl: `/storage/proctoring/${idDocument.filename}`,
          faceCapturePath: faceCapture.path,
          faceCaptureUrl: `/storage/proctoring/${faceCapture.filename}`,
          status: 'PENDING',
        },
        create: {
          sessionId: id,
          idDocumentPath: idDocument.path,
          idDocumentUrl: `/storage/proctoring/${idDocument.filename}`,
          faceCapturePath: faceCapture.path,
          faceCaptureUrl: `/storage/proctoring/${faceCapture.filename}`,
          status: 'PENDING',
        },
      });

      // TODO: Integrate with face recognition API for automatic verification
      // For now, mark as pending for manual review

      await logAudit('IDENTITY_VERIFICATION_SUBMITTED', userId, {
        sessionId: id,
        verificationId: verification.id,
      });

      res.status(201).json({ verification });
    } catch (error) {
      next(error);
    }
  }
);

// POST /api/proctoring/identity/:attemptId - Submit identity verification (by attempt ID)
router.post(
  '/identity/:attemptId',
  authenticate,
  upload.fields([
    { name: 'idDocument', maxCount: 1 },
    { name: 'faceCapture', maxCount: 1 },
  ]),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { attemptId } = req.params;
      const userId = req.user!.userId;
      const files = req.files as { [fieldname: string]: Express.Multer.File[] };

      // Verify attempt exists and belongs to user
      const attempt = await prisma.attempt.findUnique({
        where: { id: attemptId },
        include: { quiz: true },
      });

      if (!attempt) {
        throw new AppError(404, 'Attempt not found');
      }

      if (attempt.userId !== userId) {
        throw new AppError(403, 'Attempt does not belong to user');
      }

      // Get or create proctoring session
      let session = await prisma.proctorSession.findUnique({
        where: { attemptId },
      });

      if (!session) {
        session = await prisma.proctorSession.create({
          data: {
            attemptId,
            userId,
            quizId: attempt.quizId,
            webcamEnabled: true,
            faceDetectionEnabled: true,
          },
        });
      }

      const idDocument = files['idDocument']?.[0];
      const faceCapture = files['faceCapture']?.[0];

      if (!idDocument || !faceCapture) {
        throw new AppError(400, 'Both ID document and face capture are required');
      }

      // Create or update identity verification
      const verification = await prisma.proctorIdentityVerification.upsert({
        where: { sessionId: session.id },
        update: {
          idDocumentPath: idDocument.path,
          idDocumentUrl: `/storage/proctoring/${idDocument.filename}`,
          faceCapturePath: faceCapture.path,
          faceCaptureUrl: `/storage/proctoring/${faceCapture.filename}`,
          status: 'PENDING',
        },
        create: {
          sessionId: session.id,
          idDocumentPath: idDocument.path,
          idDocumentUrl: `/storage/proctoring/${idDocument.filename}`,
          faceCapturePath: faceCapture.path,
          faceCaptureUrl: `/storage/proctoring/${faceCapture.filename}`,
          status: 'PENDING',
        },
      });

      await logAudit('IDENTITY_VERIFICATION_SUBMITTED', userId, {
        attemptId,
        sessionId: session.id,
        verificationId: verification.id,
      });

      res.status(201).json({ verification, session });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/identity/pending - Get pending identity verifications (admin)
router.get(
  '/identity/pending',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { page = '1', limit = '20' } = req.query;

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
      const take = parseInt(limit as string);

      const where: any = {
        status: 'PENDING',
      };

      // Instructors can only see verifications for their courses
      if (role === 'INSTRUCTOR') {
        const instructorCourses = await prisma.course.findMany({
          where: { ownerId: userId },
          select: { id: true },
        });
        const courseIds = instructorCourses.map(c => c.id);

        where.session = {
          quiz: {
            module: {
              courseId: { in: courseIds },
            },
          },
        };
      }

      const [verifications, total] = await Promise.all([
        prisma.proctorIdentityVerification.findMany({
          where,
          include: {
            session: {
              include: {
                user: {
                  select: { id: true, name: true, email: true },
                },
                quiz: {
                  select: { id: true, title: true },
                },
                attempt: {
                  select: { id: true, startedAt: true },
                },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
          skip,
          take,
        }),
        prisma.proctorIdentityVerification.count({ where }),
      ]);

      res.json({
        verifications,
        pagination: {
          page: parseInt(page as string),
          limit: take,
          total,
          pages: Math.ceil(total / take),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/sessions/:id - Get session details
router.get(
  '/sessions/:id',
  authenticate,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { userId, role } = req.user!;

      const session = await prisma.proctorSession.findUnique({
        where: { id },
        include: {
          recordings: {
            orderBy: { createdAt: 'asc' },
          },
          events: {
            orderBy: { timestamp: 'asc' },
          },
          identityVerification: true,
          user: {
            select: { id: true, name: true, email: true },
          },
          quiz: {
            select: { id: true, title: true },
          },
          attempt: {
            select: { id: true, startedAt: true, submittedAt: true, scoreTotal: true },
          },
        },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      // Check access
      const isOwner = session.userId === userId;
      const isAdmin = ['SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'].includes(role);

      if (!isOwner && !isAdmin) {
        throw new AppError(403, 'Access denied');
      }

      res.json({ session });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/sessions - List proctoring sessions (admin/instructor)
router.get(
  '/sessions',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { quizId, flagged, page = '1', limit = '20' } = req.query;

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
      const take = parseInt(limit as string);

      const where: any = {};

      if (quizId) {
        where.quizId = quizId;
      }

      if (flagged === 'true') {
        where.flagged = true;
      }

      // Instructors can only see sessions for their courses
      if (role === 'INSTRUCTOR') {
        const instructorCourses = await prisma.course.findMany({
          where: { ownerId: userId },
          select: { id: true },
        });
        const courseIds = instructorCourses.map(c => c.id);

        where.quiz = {
          module: {
            courseId: { in: courseIds },
          },
        };
      }

      const [sessions, total] = await Promise.all([
        prisma.proctorSession.findMany({
          where,
          include: {
            user: {
              select: { id: true, name: true, email: true },
            },
            quiz: {
              select: { id: true, title: true },
            },
            attempt: {
              select: { id: true, submittedAt: true, scoreTotal: true },
            },
            _count: {
              select: { events: true, recordings: true },
            },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        prisma.proctorSession.count({ where }),
      ]);

      res.json({
        sessions,
        pagination: {
          page: parseInt(page as string),
          limit: take,
          total,
          pages: Math.ceil(total / take),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/proctoring/sessions/:id/review - Review a proctoring session
router.patch(
  '/sessions/:id/review',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const reviewerId = req.user!.userId;
      const { trustScore, flagged, reviewNotes } = req.body;

      const session = await prisma.proctorSession.findUnique({
        where: { id },
        include: {
          quiz: {
            include: {
              module: { include: { course: true } },
            },
          },
        },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      // Instructors can only review sessions for their courses
      const { role, userId } = req.user!;
      if (role === 'INSTRUCTOR' && session.quiz.module.course.ownerId !== userId) {
        throw new AppError(403, 'Not authorized to review this session');
      }

      const updatedSession = await prisma.proctorSession.update({
        where: { id },
        data: {
          trustScore: trustScore !== undefined ? trustScore : undefined,
          flagged: flagged !== undefined ? flagged : undefined,
          reviewNotes,
          reviewedAt: new Date(),
          reviewedById: reviewerId,
        },
      });

      await logAudit('PROCTOR_SESSION_REVIEWED', reviewerId, {
        sessionId: id,
        trustScore,
        flagged,
      });

      res.json({ session: updatedSession });
    } catch (error) {
      next(error);
    }
  }
);

// PATCH /api/proctoring/identity/:id/verify - Verify identity manually
router.patch(
  '/identity/:id/verify',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const verifierId = req.user!.userId;
      const { status, matchScore, notes } = req.body;

      if (!['VERIFIED', 'FAILED'].includes(status)) {
        throw new AppError(400, 'Status must be VERIFIED or FAILED');
      }

      const verification = await prisma.proctorIdentityVerification.findUnique({
        where: { id },
        include: {
          session: {
            include: {
              quiz: {
                include: {
                  module: { include: { course: true } },
                },
              },
            },
          },
        },
      });

      if (!verification) {
        throw new AppError(404, 'Identity verification not found');
      }

      // Instructors can only verify for their courses
      const { role, userId } = req.user!;
      if (role === 'INSTRUCTOR' && verification.session.quiz.module.course.ownerId !== userId) {
        throw new AppError(403, 'Not authorized to verify this identity');
      }

      const updatedVerification = await prisma.proctorIdentityVerification.update({
        where: { id },
        data: {
          status,
          matchScore: matchScore || null,
          verifiedAt: new Date(),
          manuallyVerified: true,
          verifiedById: verifierId,
          verificationNotes: notes,
        },
      });

      // If identity failed, flag the session
      if (status === 'FAILED') {
        await prisma.proctorSession.update({
          where: { id: verification.sessionId },
          data: {
            flagged: true,
            trustScore: Math.max(0, verification.session.trustScore - 20),
          },
        });
      }

      await logAudit('IDENTITY_VERIFIED', verifierId, {
        verificationId: id,
        sessionId: verification.sessionId,
        status,
      });

      res.json({ verification: updatedVerification });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/sessions/:id/report - Generate proctoring report
router.get(
  '/sessions/:id/report',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const session = await prisma.proctorSession.findUnique({
        where: { id },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
          quiz: {
            select: { id: true, title: true },
          },
          attempt: {
            include: {
              answers: true,
            },
          },
          recordings: {
            orderBy: { createdAt: 'asc' },
          },
          events: {
            orderBy: { timestamp: 'asc' },
          },
          identityVerification: true,
          reviewedBy: {
            select: { name: true, email: true },
          },
        },
      });

      if (!session) {
        throw new AppError(404, 'Proctor session not found');
      }

      // Generate summary statistics
      const eventsByType = session.events.reduce((acc, event) => {
        acc[event.type] = (acc[event.type] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const severityDistribution = session.events.reduce((acc, event) => {
        acc[event.severity] = (acc[event.severity] || 0) + 1;
        return acc;
      }, {} as Record<number, number>);

      const report = {
        session: {
          id: session.id,
          startedAt: session.startedAt,
          endedAt: session.endedAt,
          duration: session.endedAt
            ? Math.floor((session.endedAt.getTime() - session.startedAt.getTime()) / 1000)
            : null,
          trustScore: session.trustScore,
          flagged: session.flagged,
          reviewed: !!session.reviewedAt,
          reviewedBy: session.reviewedBy,
          reviewNotes: session.reviewNotes,
        },
        user: session.user,
        quiz: session.quiz,
        attempt: {
          id: session.attempt.id,
          submittedAt: session.attempt.submittedAt,
          scoreTotal: session.attempt.scoreTotal,
        },
        identityVerification: session.identityVerification
          ? {
              status: session.identityVerification.status,
              matchScore: session.identityVerification.matchScore,
              manuallyVerified: session.identityVerification.manuallyVerified,
              verifiedAt: session.identityVerification.verifiedAt,
            }
          : null,
        recordings: {
          count: session.recordings.length,
          totalSize: session.recordings.reduce((sum, r) => sum + (r.fileSize || 0), 0),
          totalDuration: session.recordings.reduce((sum, r) => sum + (r.duration || 0), 0),
        },
        events: {
          total: session.events.length,
          byType: eventsByType,
          bySeverity: severityDistribution,
          timeline: session.events.map(e => ({
            type: e.type,
            severity: e.severity,
            timestamp: e.timestamp,
            description: e.description,
            hasScreenshot: !!e.screenshotUrl,
          })),
        },
      };

      res.json({ report });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/events/recent - Get recent proctoring events (for live monitoring)
router.get(
  '/events/recent',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { limit = '50', minutes = '30' } = req.query;

      const since = new Date(Date.now() - parseInt(minutes as string) * 60 * 1000);

      const where: any = {
        timestamp: { gte: since },
        severity: { gte: 2 }, // Only show events with severity >= 2
      };

      // Instructors can only see events for their courses
      if (role === 'INSTRUCTOR') {
        const instructorCourses = await prisma.course.findMany({
          where: { ownerId: userId },
          select: { id: true },
        });
        const courseIds = instructorCourses.map(c => c.id);

        where.session = {
          quiz: {
            module: {
              courseId: { in: courseIds },
            },
          },
        };
      }

      const events = await prisma.proctorEvent.findMany({
        where,
        include: {
          session: {
            include: {
              user: {
                select: { name: true },
              },
              quiz: {
                select: { title: true },
              },
            },
          },
        },
        orderBy: { timestamp: 'desc' },
        take: parseInt(limit as string),
      });

      res.json({
        events: events.map(e => ({
          id: e.id,
          sessionId: e.sessionId,
          type: e.type,
          severity: e.severity,
          description: e.description,
          timestamp: e.timestamp,
          userName: e.session.user.name,
          quizTitle: e.session.quiz.title,
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/sessions/active - Get active proctoring sessions (for live monitoring)
router.get(
  '/sessions/active',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;

      const where: any = {
        endedAt: null, // Only active sessions
      };

      // Instructors can only see sessions for their courses
      if (role === 'INSTRUCTOR') {
        const instructorCourses = await prisma.course.findMany({
          where: { ownerId: userId },
          select: { id: true },
        });
        const courseIds = instructorCourses.map(c => c.id);

        where.quiz = {
          module: {
            courseId: { in: courseIds },
          },
        };
      }

      const sessions = await prisma.proctorSession.findMany({
        where,
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
          quiz: {
            select: { id: true, title: true },
          },
          attempt: {
            select: { id: true, startedAt: true },
          },
          _count: {
            select: { events: true, recordings: true },
          },
        },
        orderBy: { startedAt: 'desc' },
      });

      res.json({ sessions });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/reports - Get aggregated proctoring reports
router.get(
  '/reports',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { dateRange = 'month', quizId } = req.query;

      // Calculate date filter
      let dateFilter: Date | null = null;
      if (dateRange === 'week') {
        dateFilter = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      } else if (dateRange === 'month') {
        dateFilter = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      }

      const where: any = {};
      if (dateFilter) {
        where.startedAt = { gte: dateFilter };
      }
      if (quizId) {
        where.quizId = quizId as string;
      }

      // Instructors can only see stats for their courses
      if (role === 'INSTRUCTOR') {
        const instructorCourses = await prisma.course.findMany({
          where: { ownerId: userId },
          select: { id: true },
        });
        const courseIds = instructorCourses.map(c => c.id);

        where.quiz = {
          module: {
            courseId: { in: courseIds },
          },
        };
      }

      // Get summary stats
      const [sessions, totalEvents, activeSessions] = await Promise.all([
        prisma.proctorSession.findMany({
          where,
          select: {
            id: true,
            trustScore: true,
            flagged: true,
            endedAt: true,
            quizId: true,
          },
        }),
        prisma.proctorEvent.count({
          where: {
            session: where,
          },
        }),
        prisma.proctorSession.count({
          where: {
            ...where,
            endedAt: null,
          },
        }),
      ]);

      const totalSessions = sessions.length;
      const averageTrustScore = totalSessions > 0
        ? sessions.reduce((sum, s) => sum + s.trustScore, 0) / totalSessions
        : 0;
      const flaggedSessions = sessions.filter(s => s.flagged).length;
      const completedSessions = sessions.filter(s => s.endedAt !== null).length;

      // Get quiz-level stats
      const quizStatsMap = new Map<string, {
        quizId: string;
        totalAttempts: number;
        totalTrustScore: number;
        flaggedCount: number;
      }>();

      for (const session of sessions) {
        const existing = quizStatsMap.get(session.quizId) || {
          quizId: session.quizId,
          totalAttempts: 0,
          totalTrustScore: 0,
          flaggedCount: 0,
        };
        existing.totalAttempts++;
        existing.totalTrustScore += session.trustScore;
        if (session.flagged) existing.flaggedCount++;
        quizStatsMap.set(session.quizId, existing);
      }

      // Get quiz titles
      const quizIds = Array.from(quizStatsMap.keys());
      const quizzes = await prisma.quiz.findMany({
        where: { id: { in: quizIds } },
        select: { id: true, title: true },
      });
      const quizTitleMap = new Map(quizzes.map(q => [q.id, q.title]));

      // Get event counts per quiz
      const eventCountsByQuiz = await prisma.proctorEvent.groupBy({
        by: ['sessionId'],
        _count: true,
        where: {
          session: where,
        },
      });

      const sessionEventCounts = new Map(eventCountsByQuiz.map(e => [e.sessionId, e._count]));
      const quizEventCounts = new Map<string, number>();
      for (const session of sessions) {
        const eventCount = sessionEventCounts.get(session.id) || 0;
        quizEventCounts.set(session.quizId, (quizEventCounts.get(session.quizId) || 0) + eventCount);
      }

      const quizStats = Array.from(quizStatsMap.values()).map(q => ({
        quizId: q.quizId,
        quizTitle: quizTitleMap.get(q.quizId) || 'Unknown',
        totalAttempts: q.totalAttempts,
        averageTrustScore: q.totalAttempts > 0 ? q.totalTrustScore / q.totalAttempts : 0,
        flaggedCount: q.flaggedCount,
        eventCount: quizEventCounts.get(q.quizId) || 0,
      }));

      // Get event type distribution
      const eventTypeCounts = await prisma.proctorEvent.groupBy({
        by: ['type'],
        _count: true,
        where: {
          session: where,
        },
      });

      const eventTypeStats = eventTypeCounts.map(e => ({
        type: e.type,
        count: e._count,
        percentage: totalEvents > 0 ? (e._count / totalEvents) * 100 : 0,
      })).sort((a, b) => b.count - a.count);

      // Get trust score distribution
      const trustRanges = [
        { min: 90, max: 100, range: '90-100' },
        { min: 80, max: 89, range: '80-89' },
        { min: 70, max: 79, range: '70-79' },
        { min: 60, max: 69, range: '60-69' },
        { min: 50, max: 59, range: '50-59' },
        { min: 0, max: 49, range: '0-49' },
      ];

      const trustDistribution = trustRanges.map(r => {
        const count = sessions.filter(s => s.trustScore >= r.min && s.trustScore <= r.max).length;
        return {
          range: r.range,
          count,
          percentage: totalSessions > 0 ? (count / totalSessions) * 100 : 0,
        };
      });

      // Get recent sessions
      const recentSessions = await prisma.proctorSession.findMany({
        where,
        include: {
          user: {
            select: { name: true, email: true },
          },
          quiz: {
            select: { title: true },
          },
          _count: {
            select: { events: true },
          },
        },
        orderBy: { startedAt: 'desc' },
        take: 20,
      });

      res.json({
        stats: {
          totalSessions,
          averageTrustScore,
          totalEvents,
          flaggedSessions,
          completedSessions,
          activeSessionsCount: activeSessions,
        },
        quizStats,
        eventTypeStats,
        trustDistribution,
        recentSessions: recentSessions.map(s => ({
          id: s.id,
          trustScore: s.trustScore,
          flagged: s.flagged,
          startedAt: s.startedAt,
          endedAt: s.endedAt,
          eventCount: s._count.events,
          user: s.user,
          quiz: s.quiz,
        })),
      });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/proctoring/reports/export - Export proctoring reports as CSV
router.get(
  '/reports/export',
  authenticate,
  authorizeRoles('SUPER_ADMIN', 'ADMIN', 'INSTRUCTOR'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { userId, role } = req.user!;
      const { dateRange = 'month', quizId, format = 'csv' } = req.query;

      // Calculate date filter
      let dateFilter: Date | null = null;
      if (dateRange === 'week') {
        dateFilter = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      } else if (dateRange === 'month') {
        dateFilter = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      }

      const where: any = {};
      if (dateFilter) {
        where.startedAt = { gte: dateFilter };
      }
      if (quizId) {
        where.quizId = quizId as string;
      }

      // Instructors can only see stats for their courses
      if (role === 'INSTRUCTOR') {
        const instructorCourses = await prisma.course.findMany({
          where: { ownerId: userId },
          select: { id: true },
        });
        const courseIds = instructorCourses.map(c => c.id);

        where.quiz = {
          module: {
            courseId: { in: courseIds },
          },
        };
      }

      const sessions = await prisma.proctorSession.findMany({
        where,
        include: {
          user: {
            select: { name: true, email: true },
          },
          quiz: {
            select: { title: true },
          },
          _count: {
            select: { events: true },
          },
        },
        orderBy: { startedAt: 'desc' },
      });

      // Generate CSV
      const csvHeaders = [
        'Oturum ID',
        'Ogrenci',
        'Email',
        'Quiz',
        'Guven Puani',
        'Olay Sayisi',
        'Isaretli',
        'Baslangic',
        'Bitis',
        'Durum',
      ];

      const csvRows = sessions.map(s => [
        s.id,
        s.user.name,
        s.user.email,
        s.quiz.title,
        s.trustScore.toString(),
        s._count.events.toString(),
        s.flagged ? 'Evet' : 'Hayir',
        new Date(s.startedAt).toLocaleString('tr-TR'),
        s.endedAt ? new Date(s.endedAt).toLocaleString('tr-TR') : '-',
        s.endedAt ? 'Tamamlandi' : 'Devam Ediyor',
      ]);

      const csvContent = [
        csvHeaders.join(','),
        ...csvRows.map(row => row.map(cell => `"${cell}"`).join(',')),
      ].join('\n');

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="proctoring-report-${new Date().toISOString().split('T')[0]}.csv"`);
      res.send('\ufeff' + csvContent); // BOM for Excel UTF-8 support
    } catch (error) {
      next(error);
    }
  }
);

export default router;
