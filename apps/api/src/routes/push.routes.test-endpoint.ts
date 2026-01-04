// Test endpoint for push notifications (admin only)
router.post(
    '/test',
    authenticate,
    async (req: Request, res: Response, next: NextFunction) => {
        try {
            const { role } = req.user!;

            if (!['SUPER_ADMIN', 'ADMIN'].includes(role)) {
                throw new AppError(403, 'Admin only');
            }

            const { userId, title, body, data } = req.body;

            if (!userId || !title || !body) {
                throw new AppError(400, 'userId, title, and body are required');
            }

            const { pushService } = await import('../services/push-notification.service');

            await pushService.sendToUser(userId, { title, body, data });

            res.json({ message: 'Test notification sent' });
        } catch (error) {
            next(error);
        }
    }
);
