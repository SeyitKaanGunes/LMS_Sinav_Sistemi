import axios from 'axios';
import { prisma } from '../lib/prisma';

/**
 * Mattermost integration service
 * Enables chat/messaging functionality
 */
export class MattermostService {
    private baseUrl: string;
    private token: string;
    private enabled: boolean = false;

    constructor() {
        this.baseUrl = process.env.MATTERMOST_URL || '';
        this.token = process.env.MATTERMOST_TOKEN || '';
        this.enabled = !!(this.baseUrl && this.token);

        if (!this.enabled) {
            console.warn('⚠️  Mattermost not configured. Chat integration disabled.');
        }
    }

    /**
     * Send message to channel
     */
    async sendMessage(channelId: string, message: string) {
        if (!this.enabled) return null;

        try {
            const response = await axios.post(
                `${this.baseUrl}/api/v4/posts`,
                {
                    channel_id: channelId,
                    message,
                },
                {
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json',
                    },
                }
            );

            return response.data;
        } catch (error) {
            console.error('Mattermost send message error:', error);
            throw error;
        }
    }

    /**
     * Create channel for course
     */
    async createCourseChannel(courseId: string, courseName: string) {
        if (!this.enabled) return null;

        try {
            const teamId = process.env.MATTERMOST_TEAM_ID;

            const response = await axios.post(
                `${this.baseUrl}/api/v4/channels`,
                {
                    team_id: teamId,
                    name: `course-${courseId}`,
                    display_name: courseName,
                    type: 'O', // Open channel
                    purpose: `Discussion channel for ${courseName}`,
                },
                {
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json',
                    },
                }
            );

            // Save channel ID to database
            await prisma.course.update({
                where: { id: courseId },
                data: {
                    metadata: {
                        mattermostChannelId: response.data.id
                    }
                }
            });

            return response.data;
        } catch (error) {
            console.error('Mattermost create channel error:', error);
            throw error;
        }
    }

    /**
     * Add user to channel
     */
    async addUserToChannel(channelId: string, userId: string) {
        if (!this.enabled) return null;

        try {
            const response = await axios.post(
                `${this.baseUrl}/api/v4/channels/${channelId}/members`,
                { user_id: userId },
                {
                    headers: {
                        'Authorization': `Bearer ${this.token}`,
                        'Content-Type': 'application/json',
                    },
                }
            );

            return response.data;
        } catch (error) {
            console.error('Mattermost add user error:', error);
            throw error;
        }
    }

    /**
     * Send quiz deadline notification to channel
     */
    async sendQuizDeadlineNotification(channelId: string, quizTitle: string, deadline: Date) {
        const message = `📚 **Quiz Reminder**\n\n` +
            `Quiz: **${quizTitle}**\n` +
            `Deadline: ${deadline.toLocaleString('tr-TR')}\n\n` +
            `Don't forget to complete your quiz!`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send live session notification
     */
    async sendLiveSessionNotification(channelId: string, title: string, startTime: Date, meetingUrl: string) {
        const message = `🎥 **Live Session Starting Soon**\n\n` +
            `Session: **${title}**\n` +
            `Time: ${startTime.toLocaleString('tr-TR')}\n` +
            `Join: ${meetingUrl}`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send quiz created notification
     */
    async sendQuizCreatedNotification(channelId: string, quizTitle: string, courseName: string) {
        const message = `📝 **Yeni Quiz Eklendi!**\n\n` +
            `Quiz: **${quizTitle}**\n` +
            `Ders: ${courseName}\n\n` +
            `Hemen başlamak için dersinizi kontrol edin!`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send content added notification
     */
    async sendContentAddedNotification(channelId: string, contentTitle: string, moduleName: string, courseName: string) {
        const message = `📚 **Yeni Materyal Yüklendi!**\n\n` +
            `İçerik: **${contentTitle}**\n` +
            `Modül: ${moduleName}\n` +
            `Ders: ${courseName}`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send quiz completed notification (to student)
     */
    async sendQuizCompletedNotification(channelId: string, studentName: string, quizTitle: string, score: number, maxScore: number) {
        const percentage = maxScore > 0 ? ((score / maxScore) * 100).toFixed(1) : '0';
        const emoji = Number(percentage) >= 70 ? '🎉' : Number(percentage) >= 50 ? '👍' : '💪';

        const message = `${emoji} **Quiz Tamamlandı!**\n\n` +
            `Öğrenci: **${studentName}**\n` +
            `Quiz: ${quizTitle}\n` +
            `Puan: **${score}/${maxScore}** (%${percentage})`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send enrollment notification (to instructor)
     */
    async sendEnrollmentNotification(channelId: string, studentName: string, courseName: string) {
        const message = `👋 **Yeni Öğrenci Katıldı!**\n\n` +
            `**${studentName}** derse katıldı: **${courseName}**`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send announcement notification
     */
    async sendAnnouncementNotification(channelId: string, title: string, content: string, courseName: string) {
        const message = `📢 **Yeni Duyuru!**\n\n` +
            `Ders: **${courseName}**\n` +
            `Başlık: **${title}**\n\n` +
            `${content}`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Send grade published notification
     */
    async sendGradePublishedNotification(channelId: string, studentName: string, quizTitle: string, score: number, maxScore: number) {
        const percentage = maxScore > 0 ? ((score / maxScore) * 100).toFixed(1) : '0';

        const message = `📊 **Notunuz Yayınlandı!**\n\n` +
            `Öğrenci: **${studentName}**\n` +
            `Quiz: ${quizTitle}\n` +
            `Not: **${score}/${maxScore}** (%${percentage})`;

        return this.sendMessage(channelId, message);
    }

    /**
     * Get course channel ID - returns default channel from env
     * In the future, this can be extended to use per-course channels stored in database
     */
    async getCourseChannelId(courseId: string): Promise<string | null> {
        // Use default channel from environment
        // Each course could have its own channel in the future
        const defaultChannel = process.env.MATTERMOST_DEFAULT_CHANNEL_ID;
        if (defaultChannel) {
            return defaultChannel;
        }

        console.warn('[Mattermost] No default channel configured. Set MATTERMOST_DEFAULT_CHANNEL_ID in .env');
        return null;
    }
}

export const mattermostService = new MattermostService();
