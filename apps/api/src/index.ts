import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { sanitizeMiddleware } from './middleware/sanitize';
import authRoutes from './routes/auth.routes';
import userRoutes from './routes/user.routes';
import courseRoutes from './routes/course.routes';
import moduleRoutes from './routes/module.routes';
import quizRoutes from './routes/quiz.routes';
import attemptRoutes from './routes/attempt.routes';
import auditRoutes from './routes/audit.routes';
import notesRoutes from './routes/notes.routes';
import progressRoutes from './routes/progress.routes';
import questionBankRoutes from './routes/questionBank.routes';
import gradebookRoutes from './routes/gradebook.routes';
import rubricRoutes from './routes/rubric.routes';
import pushRoutes from './routes/push.routes';
import h5pRoutes from './routes/h5p.routes';
import scormRoutes from './routes/scorm.routes';
import scormRuntimeRoutes from './routes/scorm-runtime.routes';
import integrationsRoutes from './routes/integrations.routes';
import omrRoutes from './routes/omr.routes';
import liveSessionsRoutes from './routes/live-sessions.routes';
import proctoringRoutes from './routes/proctoring.routes';
import passport from './config/passport';
import { startLiveSessionReminders, startQuizDeadlineReminders } from './jobs/push-notification-jobs';

const app = express();
const PORT = process.env.API_PORT || 4000;

// Security middleware
app.use(helmet());

// CORS - support multiple origins
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map(o => o.trim());
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);

    if (allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
}));
app.use(cookieParser());

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: { error: 'Too many requests, please try again later.' }
});
app.use(limiter);

// Stricter rate limit for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many auth attempts, please try again later.' }
});

// Body parsing - increased limit for OMR image uploads
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(passport.initialize());

// XSS Sanitization
app.use(sanitizeMiddleware);

// Request logging
app.use(requestLogger);

// Static files for uploads
app.use('/uploads', express.static(path.join(__dirname, '../storage/uploads')));

// Static files for SCORM packages
app.use('/scorm', express.static(path.join(__dirname, '../storage/scorm')));

// Routes
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/modules', moduleRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/attempts', attemptRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/progress', progressRoutes);

// New routes for ZOR package
app.use('/api', questionBankRoutes); // /api/courses/:id/banks, /api/banks/:id/questions, etc.
app.use('/api', gradebookRoutes);    // /api/courses/:id/gradebook
app.use('/api', rubricRoutes);       // /api/courses/:id/rubrics, /api/rubrics/:id
app.use('/api/push', pushRoutes);    // /api/push/register, /api/push/unregister
app.use('/api/scorm', scormRoutes);  // /api/scorm/upload, /api/scorm/:id/launch
app.use('/api/scorm', scormRuntimeRoutes);
app.use('/api/h5p', h5pRoutes);      // /api/h5p/upload, /api/h5p/:id
app.use('/api/integrations', integrationsRoutes); // /api/integrations/jitsi, /api/integrations/xapi, etc.
app.use('/api/omr', omrRoutes);
app.use('/api/live-sessions', liveSessionsRoutes);
app.use('/api/proctoring', proctoringRoutes);

// Static files for proctoring recordings
app.use('/storage/proctoring', express.static(path.join(__dirname, '../storage/proctoring')));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handler
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  console.log(`🚀 API server running on port ${PORT}`);

  // Start background jobs
  startLiveSessionReminders();
  startQuizDeadlineReminders();
});
