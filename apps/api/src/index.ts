import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import csrf from 'csurf';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import { errorHandler } from './middleware/errorHandler';
import { authenticate } from './middleware/auth';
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
import fileUploadRoutes from './routes/file-upload.routes';
import ldapRoutes from './routes/ldap.routes';
import samlRoutes from './routes/saml.routes';
import samlAdminRoutes from './routes/saml-admin.routes';
import ltiAdminRoutes from './routes/lti-admin.routes';
import ltiRoutes from './routes/lti.routes';
import bbbRoutes from './routes/bbb.routes';
import bbbAdminRoutes from './routes/bbb-admin.routes';
import ms365Routes from './routes/ms365.routes';
import ms365AdminRoutes from './routes/ms365-admin.routes';
import calendarRoutes from './routes/calendar.routes';
import kvkkRoutes from './routes/kvkk.routes';
import mattermostRoutes from './routes/mattermost.routes';
import googleDriveRoutes from './routes/google-drive.routes';
import codeExecutionRoutes from './routes/code-execution.routes';
import twoFactorRoutes from './routes/twoFactor.routes';
import passwordPolicyRoutes from './routes/passwordPolicy.routes';
import plagiarismRoutes from './routes/plagiarism.routes';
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
    if (!origin || origin === 'null') return callback(null, true);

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
  max: 1000, // limit each IP to 1000 requests per windowMs
  message: { error: 'Too many requests, please try again later.' }
});
app.use(limiter);

// Stricter rate limit for auth routes
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: { error: 'Too many auth attempts, please try again later.' }
});

// Input sanitization - XSS protection
app.use(sanitizeMiddleware);

// CSRF protection
const csrfProtection = csrf({ cookie: true });
app.use((req, res, next) => {
  // Skip CSRF for:
  // 1. Requests with Authorization header (JWT from mobile app)
  // 2. Specific paths that don't need CSRF
  const hasAuthHeader = req.headers.authorization?.startsWith('Bearer ');
  const skipPaths = ['/api/auth/google', '/api/webhooks', '/api/2fa', '/api/auth/login', '/api/auth/register', '/api/auth/refresh', '/api/auth/verify-email'];

  if (hasAuthHeader || skipPaths.some(path => req.path.startsWith(path))) {
    next();
  } else {
    csrfProtection(req, res, next);
  }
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

// Static files for H5P packages/content
app.use('/h5p', express.static(path.join(__dirname, '../storage/h5p')));

// H5P player assets (served from web/public for mobile WebView playback)
const h5pStandaloneCandidates = [
  path.resolve(process.cwd(), 'apps/web/public/h5p-standalone'),
  path.resolve(process.cwd(), '../web/public/h5p-standalone'),
  path.resolve(__dirname, '../../web/public/h5p-standalone'),
  path.resolve(__dirname, '../../../web/public/h5p-standalone'),
];
const h5pStandalonePath = h5pStandaloneCandidates.find((candidate) => fs.existsSync(candidate));
if (h5pStandalonePath) {
  app.use('/h5p-standalone', express.static(h5pStandalonePath));
} else {
  console.warn('[H5P] h5p-standalone assets not found; H5P playback may fail on mobile.');
}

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
app.use('/api/attempts', fileUploadRoutes); // File upload endpoints for FILE_UPLOAD questions
app.use('/api/ldap', ldapRoutes); // LDAP configuration and management
app.use('/api/auth/saml', samlRoutes); // SAML SSO authentication
app.use('/api/saml', samlAdminRoutes); // SAML configuration management
app.use('/api/lti/admin', ltiAdminRoutes); // LTI 1.3 platform management
app.use('/api/lti', ltiRoutes); // LTI 1.3 launch flow
app.use('/api/bbb', bbbRoutes); // BigBlueButton meetings
app.use('/api/bbb/admin', bbbAdminRoutes); // BigBlueButton configuration
app.use('/api/ms365', ms365Routes); // Microsoft 365 integration
app.use('/api/ms365/admin', ms365AdminRoutes); // Microsoft 365 configuration
app.use('/api/calendar', calendarRoutes); // Google Calendar sync
app.use('/api/kvkk', kvkkRoutes); // GDPR/KVKK compliance
app.use('/api/mattermost', mattermostRoutes); // Mattermost chat integration
app.use('/api/drive', googleDriveRoutes); // Google Drive file storage
app.use('/api/code-execution', codeExecutionRoutes); // Code execution sandbox
app.use('/api/2fa', twoFactorRoutes); // Two-factor authentication
app.use('/api/password-policy', passwordPolicyRoutes); // Password policy
app.use('/api/plagiarism', plagiarismRoutes); // Plagiarism detection

// CSRF Token endpoint for frontend
app.get('/api/csrf-token', (req, res) => {
  res.json({ csrfToken: req.csrfToken() });
});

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
