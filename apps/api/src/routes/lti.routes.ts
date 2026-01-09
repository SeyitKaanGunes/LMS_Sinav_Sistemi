import { Router, Request, Response, NextFunction } from 'express';
import { getLtiProvider, submitGrade } from '../services/lti.service';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * GET /api/lti/login - OIDC login initiation
 * Handled by ltijs provider automatically
 */

/**
 * POST /api/lti/launch - LTI launch endpoint
 * Handled by ltijs onConnect callback
 */

/**
 * GET /api/lti/keys - Public JWK keyset
 * Handled by ltijs provider automatically
 */

/**
 * GET /api/lti/resource - Sample resource endpoint
 */
router.get('/resource', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const provider = getLtiProvider();
        const token = res.locals.token;

        if (!token) {
            throw new AppError(401, 'No LTI context');
        }

        res.send(`
      <html>
        <head>
          <title>LTI Resource</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            .info { background: #f0f0f0; padding: 15px; border-radius: 5px; }
          </style>
        </head>
        <body>
          <h1>LTI Resource Page</h1>
          <div class="info">
            <h3>Launch Information:</h3>
            <p><strong>User:</strong> ${token.userInfo?.name || 'Unknown'}</p>
            <p><strong>Email:</strong> ${token.userInfo?.email || 'N/A'}</p>
            <p><strong>Roles:</strong> ${token.userInfo?.roles?.join(', ') || 'N/A'}</p>
            <p><strong>Course:</strong> ${token.platformContext?.label || 'N/A'}</p>
          </div>
        </body>
      </html>
    `);
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/lti/grade - Submit grade to LMS
 */
router.post('/grade', async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { userId, resourceId, score, maxScore } = req.body;

        if (!userId || !resourceId || score === undefined || !maxScore) {
            throw new AppError(400, 'Missing required fields');
        }

        await submitGrade(userId, resourceId, score, maxScore);

        res.json({ success: true, message: 'Grade submitted successfully' });
    } catch (error) {
        next(error);
    }
});

/**
 * GET /api/lti/sessionTimeout - Session timeout page
 */
router.get('/sessionTimeout', (req: Request, res: Response) => {
    res.send(`
    <html>
      <body>
        <h1>Session Timeout</h1>
        <p>Your LTI session has expired. Please relaunch from your LMS.</p>
      </body>
    </html>
  `);
});

/**
 * GET /api/lti/invalidToken - Invalid token page
 */
router.get('/invalidToken', (req: Request, res: Response) => {
    res.send(`
    <html>
      <body>
        <h1>Invalid Token</h1>
        <p>The LTI token is invalid. Please relaunch from your LMS.</p>
      </body>
    </html>
  `);
});

export default router;
