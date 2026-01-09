import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { getMs365Service, getUserAccessToken } from '../services/ms365.service';
import { prisma } from '../lib/prisma';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * GET /api/ms365/auth - Start OAuth flow
 */
router.get(
    '/auth',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const service = await getMs365Service();

            const redirectUri = process.env.MS365_REDIRECT_URI || `${process.env.API_URL}/api/ms365/callback`;
            const scopes = [
                'https://graph.microsoft.com/Files.ReadWrite',
                'https://graph.microsoft.com/Calendars.ReadWrite',
                'https://graph.microsoft.com/ChannelMessage.Send',
                'offline_access', // For refresh token
            ];

            const authUrl = await service.getAuthUrl(redirectUri, scopes);

            // Store user ID in session/state for callback
            res.json({ authUrl, userId: req.user!.id });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/ms365/callback - OAuth callback
 */
router.get(
    '/callback',
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { code, state } = req.query;

            if (!code) {
                throw new AppError(400, 'Authorization code missing');
            }

            const service = await getMs365Service();
            const redirectUri = process.env.MS365_REDIRECT_URI || `${process.env.API_URL}/api/ms365/callback`;

            const scopes = [
                'https://graph.microsoft.com/Files.ReadWrite',
                'https://graph.microsoft.com/Calendars.ReadWrite',
                'https://graph.microsoft.com/ChannelMessage.Send',
                'offline_access',
            ];

            const response = await service.acquireTokenByCode(code as string, redirectUri, scopes);

            // TODO: Get userId from state parameter or session
            const userId = (state as string) || req.user?.id;

            if (!userId) {
                throw new AppError(400, 'User ID not found');
            }

            // Store tokens
            await prisma.ms365Token.upsert({
                where: { userId },
                create: {
                    userId,
                    accessToken: response.accessToken,
                    refreshToken: response.refreshToken,
                    expiresAt: new Date(Date.now() + (response.expiresIn || 3600) * 1000),
                },
                update: {
                    accessToken: response.accessToken,
                    refreshToken: response.refreshToken,
                    expiresAt: new Date(Date.now() + (response.expiresIn || 3600) * 1000),
                },
            });

            res.send('<html><body><h1>Microsoft 365 Connected!</h1><script>window.close();</script></body></html>');
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/ms365/onedrive/files - List OneDrive files
 */
router.get(
    '/onedrive/files',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const accessToken = await getUserAccessToken(req.user!.id);
            const service = await getMs365Service();
            const client = service.getClient(accessToken);

            const files = await service.listFiles(client, req.query.path as string);

            res.json({ files });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /api/ms365/onedrive/upload - Upload file to OneDrive
 */
router.post(
    '/onedrive/upload',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { fileName, content } = req.body;

            if (!fileName || !content) {
                throw new AppError(400, 'fileName and content are required');
            }

            const accessToken = await getUserAccessToken(req.user!.id);
            const service = await getMs365Service();
            const client = service.getClient(accessToken);

            const buffer = Buffer.from(content, 'base64');
            const result = await service.uploadFile(client, fileName, buffer);

            res.json({ file: result });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/ms365/calendar/events - List calendar events
 */
router.get(
    '/calendar/events',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { startDate, endDate } = req.query;

            const start = startDate ? new Date(startDate as string) : new Date();
            const end = endDate ? new Date(endDate as string) : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

            const accessToken = await getUserAccessToken(req.user!.id);
            const service = await getMs365Service();
            const client = service.getClient(accessToken);

            const events = await service.listEvents(client, start, end);

            res.json({ events });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /api/ms365/calendar/events - Create calendar event
 */
router.post(
    '/calendar/events',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { subject, start, end, body, location } = req.body;

            if (!subject || !start || !end) {
                throw new AppError(400, 'subject, start, and end are required');
            }

            const accessToken = await getUserAccessToken(req.user!.id);
            const service = await getMs365Service();
            const client = service.getClient(accessToken);

            const event = await service.createCalendarEvent(client, {
                subject,
                start: {
                    dateTime: new Date(start).toISOString(),
                    timeZone: 'UTC',
                },
                end: {
                    dateTime: new Date(end).toISOString(),
                    timeZone: 'UTC',
                },
                body: body ? {
                    contentType: 'text',
                    content: body,
                } : undefined,
                location: location ? { displayName: location } : undefined,
            });

            res.json({ event });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * GET /api/ms365/teams - List joined teams
 */
router.get(
    '/teams',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const accessToken = await getUserAccessToken(req.user!.id);
            const service = await getMs365Service();
            const client = service.getClient(accessToken);

            const teams = await service.listTeams(client);

            res.json({ teams });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * POST /api/ms365/teams/message - Send Teams message
 */
router.post(
    '/teams/message',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { teamId, channelId, message } = req.body;

            if (!teamId || !channelId || !message) {
                throw new AppError(400, 'teamId, channelId, and message are required');
            }

            const accessToken = await getUserAccessToken(req.user!.id);
            const service = await getMs365Service();
            const client = service.getClient(accessToken);

            const result = await service.sendTeamsMessage(client, teamId, channelId, message);

            res.json({ result });
        } catch (error) {
            next(error);
        }
    }
);

/**
 * DELETE /api/ms365/disconnect - Disconnect MS365
 */
router.delete(
    '/disconnect',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            await prisma.ms365Token.delete({
                where: { userId: req.user!.id },
            });

            res.json({ message: 'Microsoft 365 disconnected successfully' });
        } catch (error) {
            next(error);
        }
    }
);

export default router;
