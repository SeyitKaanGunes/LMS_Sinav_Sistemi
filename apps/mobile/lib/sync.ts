import NetInfo from '@react-native-community/netinfo';
import { api } from './api';
import {
    getPendingSubmissions,
    removePendingSubmission,
    PendingSubmission,
} from './storage';

/**
 * Network state
 */
let isConnected = true;
let syncInProgress = false;

/**
 * Initialize network listener
 */
export function initNetworkListener(onStatusChange?: (isOnline: boolean) => void) {
    NetInfo.addEventListener(state => {
        isConnected = state.isConnected ?? false;

        if (onStatusChange) {
            onStatusChange(isConnected);
        }

        // Auto-sync when connection is restored
        if (isConnected && !syncInProgress) {
            syncPendingData();
        }
    });
}

/**
 * Check if online
 */
export async function checkOnlineStatus(): Promise<boolean> {
    const state = await NetInfo.fetch();
    isConnected = state.isConnected ?? false;
    return isConnected;
}

/**
 * Get current network status
 */
export function isOnline(): boolean {
    return isConnected;
}

/**
 * Sync all pending submissions
 */
export async function syncPendingData(): Promise<{
    success: number;
    failed: number;
    errors: string[];
}> {
    if (syncInProgress) {
        return { success: 0, failed: 0, errors: ['Sync already in progress'] };
    }

    if (!isConnected) {
        return { success: 0, failed: 0, errors: ['No internet connection'] };
    }

    syncInProgress = true;
    const results = { success: 0, failed: 0, errors: [] as string[] };

    try {
        const submissions = await getPendingSubmissions();

        for (const submission of submissions) {
            try {
                await syncSubmission(submission);
                await removePendingSubmission(submission.id);
                results.success++;
            } catch (error: any) {
                results.failed++;
                results.errors.push(`${submission.type}: ${error.message}`);
            }
        }
    } catch (error: any) {
        results.errors.push('Failed to get pending submissions: ' + error.message);
    } finally {
        syncInProgress = false;
    }

    return results;
}

/**
 * Sync individual submission
 */
async function syncSubmission(submission: PendingSubmission): Promise<void> {
    switch (submission.type) {
        case 'quiz':
            await api.post(`/quizzes/${submission.payload.quizId}/submit`, submission.payload);
            break;
        case 'assignment':
            await api.post(`/assignments/${submission.payload.assignmentId}/submit`, submission.payload);
            break;
        case 'discussion':
            await api.post(`/discussions/${submission.payload.discussionId}/posts`, submission.payload);
            break;
        default:
            throw new Error('Unknown submission type');
    }
}

/**
 * Get sync status
 */
export function isSyncInProgress(): boolean {
    return syncInProgress;
}

/**
 * Download course for offline access
 */
export async function downloadCourseForOffline(courseId: string): Promise<boolean> {
    try {
        if (!isConnected) {
            throw new Error('No internet connection');
        }

        // Fetch course details with modules and content
        const course = await api.get(`/courses/${courseId}?include=modules,content`);

        // Store in AsyncStorage via storage utilities
        const { storeOfflineCourse } = await import('./storage');

        const offlineCourse = {
            id: course.id,
            title: course.title,
            description: course.description,
            downloadedAt: new Date().toISOString(),
            modules: course.modules || [],
        };

        return await storeOfflineCourse(offlineCourse);
    } catch (error) {
        console.error('Failed to download course:', error);
        return false;
    }
}

/**
 * Download quiz for offline access
 */
export async function downloadQuizForOffline(quizId: string): Promise<boolean> {
    try {
        if (!isConnected) {
            throw new Error('No internet connection');
        }

        // Fetch quiz with questions
        const quiz = await api.get(`/quizzes/${quizId}?include=questions`);

        const { storeOfflineQuiz } = await import('./storage');

        const offlineQuiz = {
            id: quiz.id,
            title: quiz.title,
            courseId: quiz.courseId,
            downloadedAt: new Date().toISOString(),
            questions: quiz.questions || [],
        };

        return await storeOfflineQuiz(offlineQuiz);
    } catch (error) {
        console.error('Failed to download quiz:', error);
        return false;
    }
}
