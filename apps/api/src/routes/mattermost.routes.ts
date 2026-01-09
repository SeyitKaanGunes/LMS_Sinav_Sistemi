import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/auth';
import { mattermostService } from '../services/mattermost.service';
import { AppError } from '../middleware/errorHandler';

const router = Router();

/**
 * POST /api/mattermost/channels - Create course channel
 */
router.post('/channels', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { courseId, courseName } = req.body;

        if (!courseId || !courseName) {
            throw new AppError(400, 'Course ID and name are required');
        }

        const channel = await mattermostService.createCourseChannel(courseId, courseName);

        res.json({ channel });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/mattermost/messages - Send message to channel
 */
router.post('/messages', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { channelId, message } = req.body;

        if (!channelId || !message) {
            throw new AppError(400, 'Channel ID and message are required');
        }

        const post = await mattermostService.sendMessage(channelId, message);

        res.json({ post });
    } catch (error) {
        next(error);
    }
});

/**
 * POST /api/mattermost/channels/:channelId/members - Add user to channel
 */
router.post('/channels/:channelId/members', authenticate, async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { channelId } = req.params;
        const { userId } = req.body;

        if (!userId) {
            throw new AppError(400, 'User ID is required');
        }

        const member = await mattermostService.addUserToChannel(channelId, userId);

        res.json({ member });
    } catch (error) {
        next(error);
    }
});

export default router;
