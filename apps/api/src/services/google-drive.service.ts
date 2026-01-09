import { google } from 'googleapis';
import { prisma } from '../lib/prisma';

/**
 * Google Drive integration service
 * Store and share course files
 */
export class GoogleDriveService {
    private drive: any;
    private enabled: boolean = false;

    constructor() {
        this.initializeDrive();
    }

    private initializeDrive() {
        const clientId = process.env.GOOGLE_CLIENT_ID;
        const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

        if (clientId && clientSecret) {
            const oauth2Client = new google.auth.OAuth2(
                clientId,
                clientSecret,
                process.env.GOOGLE_REDIRECT_URI
            );

            this.drive = google.drive({ version: 'v3', auth: oauth2Client });
            this.enabled = true;
        } else {
            console.warn('⚠️  Google Drive credentials not configured.');
        }
    }

    /**
     * Set user credentials
     */
    setCredentials(accessToken: string, refreshToken?: string) {
        if (!this.enabled) return;

        const oauth2Client = this.drive.context._options.auth;
        oauth2Client.setCredentials({
            access_token: accessToken,
            refresh_token: refreshToken,
        });
    }

    /**
     * Upload file to Drive
     */
    async uploadFile(options: {
        fileName: string;
        mimeType: string;
        fileContent: Buffer | string;
        folderId?: string;
    }) {
        if (!this.enabled) {
            throw new Error('Google Drive not configured');
        }

        try {
            const fileMetadata: any = {
                name: options.fileName,
            };

            if (options.folderId) {
                fileMetadata.parents = [options.folderId];
            }

            const media = {
                mimeType: options.mimeType,
                body: options.fileContent,
            };

            const response = await this.drive.files.create({
                requestBody: fileMetadata,
                media: media,
                fields: 'id, name, webViewLink, webContentLink',
            });

            return response.data;
        } catch (error) {
            console.error('Google Drive upload error:', error);
            throw error;
        }
    }

    /**
     * Create folder for course
     */
    async createCourseFolder(courseId: string, courseName: string) {
        if (!this.enabled) return null;

        try {
            const fileMetadata = {
                name: `Course: ${courseName}`,
                mimeType: 'application/vnd.google-apps.folder',
            };

            const response = await this.drive.files.create({
                requestBody: fileMetadata,
                fields: 'id, name, webViewLink',
            });

            // Save folder ID to database
            await prisma.course.update({
                where: { id: courseId },
                data: {
                    metadata: {
                        driveFolderId: response.data.id
                    }
                }
            });

            return response.data;
        } catch (error) {
            console.error('Google Drive create folder error:', error);
            throw error;
        }
    }

    /**
     * List files in folder
     */
    async listFiles(folderId: string) {
        if (!this.enabled) return [];

        try {
            const response = await this.drive.files.list({
                q: `'${folderId}' in parents and trashed=false`,
                fields: 'files(id, name, mimeType, webViewLink, createdTime)',
                orderBy: 'createdTime desc',
            });

            return response.data.files;
        } catch (error) {
            console.error('Google Drive list files error:', error);
            throw error;
        }
    }

    /**
     * Share file with users
     */
    async shareFile(fileId: string, email: string, role: 'reader' | 'writer' = 'reader') {
        if (!this.enabled) return null;

        try {
            const response = await this.drive.permissions.create({
                fileId: fileId,
                requestBody: {
                    role: role,
                    type: 'user',
                    emailAddress: email,
                },
                sendNotificationEmail: true,
            });

            return response.data;
        } catch (error) {
            console.error('Google Drive share file error:', error);
            throw error;
        }
    }

    /**
     * Delete file
     */
    async deleteFile(fileId: string) {
        if (!this.enabled) return null;

        try {
            await this.drive.files.delete({ fileId });
            return true;
        } catch (error) {
            console.error('Google Drive delete file error:', error);
            throw error;
        }
    }
}

export const googleDriveService = new GoogleDriveService();
