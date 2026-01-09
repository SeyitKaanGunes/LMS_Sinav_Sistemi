import crypto from 'crypto';
import axios from 'axios';
import { prisma } from '../lib/prisma';

export class BbbService {
    private serverUrl: string;
    private secret: string;

    constructor(serverUrl: string, secret: string) {
        // Ensure URL ends with /
        this.serverUrl = serverUrl.endsWith('/') ? serverUrl : serverUrl + '/';
        this.secret = secret;
    }

    /**
     * Generate API checksum (SHA1)
     */
    private generateChecksum(apiCall: string, queryString: string): string {
        const data = apiCall + queryString + this.secret;
        return crypto.createHash('sha1').update(data).digest('hex');
    }

    /**
     * Build BBB API URL with checksum
     */
    private buildUrl(apiCall: string, params: Record<string, string>): string {
        // Sort params alphabetically
        const queryString = Object.keys(params)
            .sort()
            .map(key => `${key}=${encodeURIComponent(params[key])}`)
            .join('&');

        const checksum = this.generateChecksum(apiCall, queryString);
        return `${this.serverUrl}api/${apiCall}?${queryString}&checksum=${checksum}`;
    }

    /**
     * Create a BBB meeting
     */
    async createMeeting(options: {
        meetingID: string;
        name: string;
        attendeePW: string;
        moderatorPW: string;
        welcome?: string;
        record?: boolean;
        autoStartRecording?: boolean;
        maxParticipants?: number;
    }): Promise<any> {
        const params: Record<string, string> = {
            meetingID: options.meetingID,
            name: options.name,
            attendeePW: options.attendeePW,
            moderatorPW: options.moderatorPW,
        };

        if (options.welcome) params.welcome = options.welcome;
        if (options.record) params.record = 'true';
        if (options.autoStartRecording) params.autoStartRecording = 'true';
        if (options.maxParticipants) params.maxParticipants = options.maxParticipants.toString();

        const url = this.buildUrl('create', params);

        try {
            const response = await axios.get(url);
            return response.data;
        } catch (error: any) {
            console.error('BBB create meeting error:', error.message);
            throw new Error(`Failed to create BBB meeting: ${error.message}`);
        }
    }

    /**
     * Get join URL for a user
     */
    getJoinUrl(options: {
        meetingID: string;
        fullName: string;
        password: string;  // attendeePW or moderatorPW
        userID?: string;
    }): string {
        const params: Record<string, string> = {
            meetingID: options.meetingID,
            fullName: options.fullName,
            password: options.password,
        };

        if (options.userID) params.userID = options.userID;

        return this.buildUrl('join', params);
    }

    /**
     * Check if meeting is running
     */
    async isMeetingRunning(meetingID: string): Promise<boolean> {
        const url = this.buildUrl('isMeetingRunning', { meetingID });

        try {
            const response = await axios.get(url);
            // Simple XML parsing
            const running = response.data.includes('<running>true</running>');
            return running;
        } catch (error) {
            console.error('BBB is meeting running error:', error);
            return false;
        }
    }

    /**
     * End a meeting
     */
    async endMeeting(meetingID: string, moderatorPW: string): Promise<any> {
        const url = this.buildUrl('end', { meetingID, password: moderatorPW });

        try {
            const response = await axios.get(url);
            return response.data;
        } catch (error: any) {
            console.error('BBB end meeting error:', error.message);
            throw new Error(`Failed to end BBB meeting: ${error.message}`);
        }
    }

    /**
     * Get recordings
     */
    async getRecordings(meetingID?: string): Promise<any> {
        const params = meetingID ? { meetingID } : {};
        const url = this.buildUrl('getRecordings', params);

        try {
            const response = await axios.get(url);
            return response.data;
        } catch (error: any) {
            console.error('BBB get recordings error:', error.message);
            throw new Error(`Failed to get BBB recordings: ${error.message}`);
        }
    }

    /**
     * Get meeting info
     */
    async getMeetingInfo(meetingID: string, moderatorPW: string): Promise<any> {
        const url = this.buildUrl('getMeetingInfo', { meetingID, password: moderatorPW });

        try {
            const response = await axios.get(url);
            return response.data;
        } catch (error: any) {
            console.error('BBB get meeting info error:', error.message);
            throw new Error(`Failed to get BBB meeting info: ${error.message}`);
        }
    }
}

/**
 * Get BBB service instance from config
 */
export async function getBbbService(): Promise<BbbService> {
    const config = await prisma.bbbConfig.findFirst({
        where: { enabled: true },
    });

    if (!config) {
        throw new Error('No active BBB configuration found');
    }

    return new BbbService(config.serverUrl, config.secret);
}

/**
 * Test BBB connection
 */
export async function testBbbConnection(serverUrl: string, secret: string): Promise<boolean> {
    try {
        const service = new BbbService(serverUrl, secret);
        // Simple test - try to get meetings (should work even if no meetings exist)
        const testMeetingId = 'test-' + Math.random().toString(36).substring(7);
        await service.isMeetingRunning(testMeetingId);
        return true;
    } catch (error) {
        console.error('BBB connection test failed:', error);
        return false;
    }
}
