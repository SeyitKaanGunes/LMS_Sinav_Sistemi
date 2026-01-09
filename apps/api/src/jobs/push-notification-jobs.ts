import cron from 'node-cron';
import { pushService } from '../services/push-notification.service';
import { prisma } from '../lib/prisma';

/**
 * Check for live sessions starting in 15 minutes
 * Runs every 5 minutes
 */
export function startLiveSessionReminders() {
    // Run every 5 minutes
    cron.schedule('*/5 * * * *', async () => {
        try {
            const now = new Date();
            const in15Min = new Date(now.getTime() + 15 * 60 * 1000);
            const in10Min = new Date(now.getTime() + 10 * 60 * 1000);

            // Find sessions starting between 10-15 minutes from now
            const sessions = await prisma.liveSession.findMany({
                where: {
                    status: 'SCHEDULED',
                    startTime: {
                        gte: in10Min,
                        lte: in15Min,
                    },
                },
                include: {
                    course: {
                        include: {
                            enrollments: {
                                select: { userId: true },
                            },
                        },
                    },
                },
            });

            for (const session of sessions) {
                // Get enrolled student IDs
                const userIds = session.course?.enrollments.map(e => e.userId) || [];

                if (userIds.length === 0) continue;

                // Send notification
                const notification = pushService.templates.liveSessionStarting(
                    session.title,
                    session.id
                );

                await pushService.sendToUsers(userIds, notification);

                console.log(`[Cron] Sent live session reminder for: ${session.title} to ${userIds.length} users`);
            }
        } catch (error) {
            console.error('[Cron] Live session reminders error:', error);
        }
    });

    console.log('[Cron] Live session reminders job started (every 5 minutes)');
}

/**
 * Check for quiz deadlines in 24 hours
 * Runs daily at 09:00
 */
export function startQuizDeadlineReminders() {
    // Run daily at 09:00
    cron.schedule('0 9 * * *', async () => {
        try {
            const now = new Date();
            const in24Hours = new Date(now.getTime() + 24 * 60 * 60 * 1000);
            const in23Hours = new Date(now.getTime() + 23 * 60 * 60 * 1000);

            // Find quizzes with deadline in 23-24 hours
            const quizzes = await prisma.quiz.findMany({
                where: {
                    deadline: {
                        gte: in23Hours,
                        lte: in24Hours,
                    },
                },
                include: {
                    module: {
                        include: {
                            course: {
                                include: {
                                    enrollments: {
                                        select: { userId: true },
                                    },
                                },
                            },
                        },
                    },
                },
            });

            for (const quiz of quizzes) {
                // Get students who haven't completed the quiz
                const enrolledUserIds = quiz.module.course.enrollments.map(e => e.userId);

                // Get users who already completed
                const completedAttempts = await prisma.attempt.findMany({
                    where: {
                        quizId: quiz.id,
                        userId: { in: enrolledUserIds },
                        submittedAt: { not: null },
                    },
                    select: { userId: true },
                });

                const completedUserIds = new Set(completedAttempts.map(a => a.userId));

                // Filter to only users who haven't completed
                const pendingUserIds = enrolledUserIds.filter(id => !completedUserIds.has(id));

                if (pendingUserIds.length === 0) continue;

                // Send notification
                const notification = pushService.templates.quizDeadline(
                    quiz.title,
                    quiz.id,
                    24
                );

                await pushService.sendToUsers(pendingUserIds, notification);

                console.log(`[Cron] Sent quiz deadline reminder for: ${quiz.title} to ${pendingUserIds.length} users`);
            }
        } catch (error) {
            console.error('[Cron] Quiz deadline reminders error:', error);
        }
    });

    console.log('[Cron] Quiz deadline reminders job started (daily at 09:00)');
}
