import { google } from 'googleapis';
import { prisma } from '../lib/prisma';

const calendar = google.calendar('v3');

interface CalendarEvent {
    title: string;
    description?: string;
    startTime: Date;
    endTime: Date;
    location?: string;
    reminderMinutes?: number;
}

/**
 * Create Google Calendar OAuth client
 */
export async function getCalendarClient(userId: string) {
    const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { googleCalendarToken: true },
    });

    if (!user?.googleCalendarToken) {
        throw new Error('No Google Calendar token found. Please connect your calendar.');
    }

    const tokenData = JSON.parse(user.googleCalendarToken);

    const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );

    oauth2Client.setCredentials(tokenData);

    // Refresh token if expired
    oauth2Client.on('tokens', async (tokens) => {
        if (tokens.refresh_token) {
            await prisma.user.update({
                where: { id: userId },
                data: {
                    googleCalendarToken: JSON.stringify({
                        ...tokenData,
                        ...tokens,
                    }),
                },
            });
        }
    });

    return oauth2Client;
}

/**
 * Get Google OAuth URL for calendar access
 */
export function getAuthUrl(): string {
    const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );

    return oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: ['https://www.googleapis.com/auth/calendar.events'],
        prompt: 'consent',
    });
}

/**
 * Exchange authorization code for tokens
 */
export async function getTokensFromCode(code: string) {
    const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        process.env.GOOGLE_REDIRECT_URI
    );

    const { tokens } = await oauth2Client.getToken(code);
    return tokens;
}

/**
 * Create calendar event
 */
export async function createCalendarEvent(
    userId: string,
    eventData: CalendarEvent
): Promise<string> {
    try {
        const auth = await getCalendarClient(userId);

        const event = {
            summary: eventData.title,
            description: eventData.description,
            location: eventData.location,
            start: {
                dateTime: eventData.startTime.toISOString(),
                timeZone: 'UTC',
            },
            end: {
                dateTime: eventData.endTime.toISOString(),
                timeZone: 'UTC',
            },
            reminders: {
                useDefault: false,
                overrides: [
                    { method: 'popup', minutes: eventData.reminderMinutes || 15 },
                ],
            },
        };

        const response = await calendar.events.insert({
            auth,
            calendarId: 'primary',
            requestBody: event,
        });

        return response.data.id || '';
    } catch (error: any) {
        console.error('Calendar event creation error:', error);
        throw new Error(`Failed to create calendar event: ${error.message}`);
    }
}

/**
 * Update calendar event
 */
export async function updateCalendarEvent(
    userId: string,
    eventId: string,
    updates: Partial<CalendarEvent>
): Promise<void> {
    try {
        const auth = await getCalendarClient(userId);

        const event: any = {};

        if (updates.title) event.summary = updates.title;
        if (updates.description) event.description = updates.description;
        if (updates.location) event.location = updates.location;
        if (updates.startTime) {
            event.start = {
                dateTime: updates.startTime.toISOString(),
                timeZone: 'UTC',
            };
        }
        if (updates.endTime) {
            event.end = {
                dateTime: updates.endTime.toISOString(),
                timeZone: 'UTC',
            };
        }

        await calendar.events.patch({
            auth,
            calendarId: 'primary',
            eventId,
            requestBody: event,
        });
    } catch (error: any) {
        console.error('Calendar event update error:', error);
        throw new Error(`Failed to update calendar event: ${error.message}`);
    }
}

/**
 * Delete calendar event
 */
export async function deleteCalendarEvent(
    userId: string,
    eventId: string
): Promise<void> {
    try {
        const auth = await getCalendarClient(userId);

        await calendar.events.delete({
            auth,
            calendarId: 'primary',
            eventId,
        });
    } catch (error: any) {
        console.error('Calendar event delete error:', error);
        // Don't throw - event might already be deleted
    }
}

/**
 * List upcoming events
 */
export async function listUpcomingEvents(
    userId: string,
    maxResults: number = 10
): Promise<any[]> {
    try {
        const auth = await getCalendarClient(userId);

        const response = await calendar.events.list({
            auth,
            calendarId: 'primary',
            timeMin: new Date().toISOString(),
            maxResults,
            singleEvents: true,
            orderBy: 'startTime',
        });

        return response.data.items || [];
    } catch (error: any) {
        console.error('List events error:', error);
        return [];
    }
}

/**
 * Sync quiz deadline to calendar
 */
export async function syncQuizDeadline(userId: string, quizId: string): Promise<void> {
    try {
        const quiz = await prisma.quiz.findUnique({
            where: { id: quizId },
            include: { module: { include: { course: true } } },
        });

        if (!quiz) {
            throw new Error('Quiz not found');
        }

        // Check if already synced
        const existing = await prisma.calendarEvent.findFirst({
            where: {
                userId,
                eventType: 'QUIZ_DEADLINE',
                entityId: quizId,
            },
        });

        if (existing) {
            // Already synced
            return;
        }

        // Create calendar event
        const eventId = await createCalendarEvent(userId, {
            title: `Quiz Deadline: ${quiz.title}`,
            description: `Course: ${quiz.module.course.title}\nQuiz: ${quiz.title}\n\nLink: ${process.env.WEB_URL}/quizzes/${quiz.id}`,
            startTime: quiz.createdAt, // Use creation time as placeholder
            endTime: new Date(quiz.createdAt.getTime() + 3600000), // +1 hour
            reminderMinutes: 60,
        });

        // Store in database
        await prisma.calendarEvent.create({
            data: {
                userId,
                eventType: 'QUIZ_DEADLINE',
                entityId: quizId,
                googleEventId: eventId,
                title: `Quiz Deadline: ${quiz.title}`,
                startTime: quiz.createdAt,
                endTime: new Date(quiz.createdAt.getTime() + 3600000),
                reminderMinutes: 60,
            },
        });
    } catch (error: any) {
        console.error('Quiz sync error:', error);
        throw error;
    }
}
