import { Client } from '@microsoft/microsoft-graph-client';
import { ConfidentialClientApplication } from '@azure/msal-node';
import 'isomorphic-fetch'; // Required for Graph client
import { prisma } from '../lib/prisma';

export class Ms365Service {
    private msalClient: ConfidentialClientApplication;
    private tenantId: string;
    private clientId: string;

    constructor(tenantId: string, clientId: string, clientSecret: string) {
        this.tenantId = tenantId;
        this.clientId = clientId;

        this.msalClient = new ConfidentialClientApplication({
            auth: {
                clientId,
                authority: `https://login.microsoftonline.com/${tenantId}`,
                clientSecret,
            },
        });
    }

    /**
     * Get Graph API client for user token
     */
    getClient(accessToken: string): Client {
        return Client.init({
            authProvider: (done) => {
                done(null, accessToken);
            },
        });
    }

    /**
     * Get OAuth authorization URL
     */
    async getAuthUrl(redirectUri: string, scopes: string[]): Promise<string> {
        const authCodeUrlParameters = {
            scopes,
            redirectUri,
        };

        return await this.msalClient.getAuthCodeUrl(authCodeUrlParameters);
    }

    /**
     * Exchange authorization code for tokens
     */
    async acquireTokenByCode(code: string, redirectUri: string, scopes: string[]) {
        const tokenRequest = {
            code,
            scopes,
            redirectUri,
        };

        return await this.msalClient.acquireTokenByCode(tokenRequest);
    }

    /**
     * Refresh access token
     */
    async refreshAccessToken(refreshToken: string) {
        const tokenRequest = {
            scopes: ['https://graph.microsoft.com/.default'],
            refreshToken,
        };

        return await this.msalClient.acquireTokenByRefreshToken(tokenRequest);
    }

    // ============================================
    // OneDrive Operations
    // ============================================

    /**
     * Upload file to OneDrive
     */
    async uploadFile(client: Client, fileName: string, content: Buffer): Promise<any> {
        try {
            return await client
                .api(`/me/drive/root:/${fileName}:/content`)
                .put(content);
        } catch (error: any) {
            throw new Error(`OneDrive upload failed: ${error.message}`);
        }
    }

    /**
     * List files from OneDrive
     */
    async listFiles(client: Client, folderPath?: string): Promise<any> {
        try {
            const path = folderPath ? `/me/drive/root:/${folderPath}:/children` : '/me/drive/root/children';
            return await client.api(path).get();
        } catch (error: any) {
            throw new Error(`OneDrive list failed: ${error.message}`);
        }
    }

    /**
     * Download file from OneDrive
     */
    async downloadFile(client: Client, itemId: string): Promise<any> {
        try {
            return await client
                .api(`/me/drive/items/${itemId}/content`)
                .getStream();
        } catch (error: any) {
            throw new Error(`OneDrive download failed: ${error.message}`);
        }
    }

    /**
     * Delete file from OneDrive
     */
    async deleteFile(client: Client, itemId: string): Promise<void> {
        try {
            await client
                .api(`/me/drive/items/${itemId}`)
                .delete();
        } catch (error: any) {
            throw new Error(`OneDrive delete failed: ${error.message}`);
        }
    }

    // ============================================
    // Teams Operations
    // ============================================

    /**
     * Send message to Teams channel
     */
    async sendTeamsMessage(client: Client, teamId: string, channelId: string, message: string) {
        try {
            return await client
                .api(`/teams/${teamId}/channels/${channelId}/messages`)
                .post({
                    body: {
                        content: message,
                    },
                });
        } catch (error: any) {
            throw new Error(`Teams message failed: ${error.message}`);
        }
    }

    /**
     * List user's joined teams
     */
    async listTeams(client: Client): Promise<any> {
        try {
            return await client.api('/me/joinedTeams').get();
        } catch (error: any) {
            throw new Error(`Teams list failed: ${error.message}`);
        }
    }

    // ============================================
    // Calendar Operations
    // ============================================

    /**
     * Create calendar event
     */
    async createCalendarEvent(client: Client, event: {
        subject: string;
        start: { dateTime: string; timeZone: string };
        end: { dateTime: string; timeZone: string };
        body?: { contentType: string; content: string };
        location?: { displayName: string };
    }) {
        try {
            return await client
                .api('/me/calendar/events')
                .post(event);
        } catch (error: any) {
            throw new Error(`Calendar create failed: ${error.message}`);
        }
    }

    /**
     * List calendar events
     */
    async listEvents(client: Client, startDate: Date, endDate: Date) {
        try {
            return await client
                .api('/me/calendar/calendarView')
                .query({
                    startDateTime: startDate.toISOString(),
                    endDateTime: endDate.toISOString(),
                })
                .get();
        } catch (error: any) {
            throw new Error(`Calendar list failed: ${error.message}`);
        }
    }

    /**
     * Delete calendar event
     */
    async deleteEvent(client: Client, eventId: string): Promise<void> {
        try {
            await client
                .api(`/me/calendar/events/${eventId}`)
                .delete();
        } catch (error: any) {
            throw new Error(`Calendar delete failed: ${error.message}`);
        }
    }
}

/**
 * Get MS365 service from active config
 */
export async function getMs365Service(): Promise<Ms365Service> {
    const config = await prisma.ms365Config.findFirst({
        where: { enabled: true },
    });

    if (!config) {
        throw new Error('No active MS365 configuration found');
    }

    return new Ms365Service(config.tenantId, config.clientId, config.clientSecret);
}

/**
 * Get or refresh user's access token
 */
export async function getUserAccessToken(userId: string): Promise<string> {
    const tokenRecord = await prisma.ms365Token.findUnique({
        where: { userId },
    });

    if (!tokenRecord) {
        throw new Error('User not connected to MS365');
    }

    // Check if token expired
    if (new Date() >= tokenRecord.expiresAt) {
        // Refresh token
        if (!tokenRecord.refreshToken) {
            throw new Error('No refresh token available');
        }

        const service = await getMs365Service();
        const response = await service.refreshAccessToken(tokenRecord.refreshToken);

        // Update token in database
        await prisma.ms365Token.update({
            where: { userId },
            data: {
                accessToken: response.accessToken,
                refreshToken: response.refreshToken || tokenRecord.refreshToken,
                expiresAt: new Date(Date.now() + (response.expiresIn || 3600) * 1000),
            },
        });

        return response.accessToken;
    }

    return tokenRecord.accessToken;
}
