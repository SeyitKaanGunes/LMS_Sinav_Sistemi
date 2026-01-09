/**
 * SCORM API Wrapper
 * Implements SCORM 1.2 and SCORM 2004 (3rd/4th Edition) Runtime API
 */

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
const RUNTIME_BASE_URL = `${API_URL.replace(/\/$/, '')}/scorm/runtime`;

export class SCORMAPIWrapper {
    private attemptId: string;
    private initialized = false;
    private cache: Record<string, any> = {};
    private errorCode = '0';

    constructor(attemptId: string) {
        this.attemptId = attemptId;
    }

    private getAccessToken(): string | null {
        if (typeof window === 'undefined') return null;
        return localStorage.getItem('accessToken') || localStorage.getItem('token');
    }

    // ========== SCORM 1.2 API ==========

    LMSInitialize(param: string): string {
        console.log('[SCORM 1.2] LMSInitialize');

        if (this.initialized) {
            this.errorCode = '101'; // Already initialized
            return 'false';
        }

        this.initialized = true;
        this.errorCode = '0';
        return 'true';
    }

    LMSGetValue(element: string): string {
        console.log('[SCORM 1.2] LMSGetValue:', element);

        if (!this.initialized) {
            this.errorCode = '301'; // Not initialized
            return '';
        }

        // Check cache first
        if (this.cache[element] !== undefined) {
            return String(this.cache[element]);
        }

        // Fetch from backend (sync)
        try {
            const xhr = new XMLHttpRequest();
            xhr.open('GET', `${RUNTIME_BASE_URL}/${this.attemptId}/cmi/${element}`, false);
            const token = this.getAccessToken();
            if (token) {
                xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            }
            xhr.send();

            if (xhr.status === 200) {
                const data = JSON.parse(xhr.responseText);
                this.cache[element] = data.value;
                return String(data.value || '');
            }
        } catch (error) {
            console.error('[SCORM API] Get error:', error);
            this.errorCode = '101';
        }

        return '';
    }

    LMSSetValue(element: string, value: string): string {
        console.log('[SCORM 1.2] LMSSetValue:', element, '=', value);

        if (!this.initialized) {
            this.errorCode = '301'; // Not initialized
            return 'false';
        }

        // Cache locally
        this.cache[element] = value;
        this.errorCode = '0';
        return 'true';
    }

    LMSCommit(param: string): string {
        console.log('[SCORM 1.2] LMSCommit');

        if (!this.initialized) {
            this.errorCode = '301';
            return 'false';
        }

        // Send cached data to backend
        try {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${RUNTIME_BASE_URL}/${this.attemptId}/commit`, false);
            xhr.setRequestHeader('Content-Type', 'application/json');
            const token = this.getAccessToken();
            if (token) {
                xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            }

            // Send all cached CMI data
            const promises = Object.entries(this.cache).map(([element, value]) => {
                const xhr2 = new XMLHttpRequest();
                xhr2.open('POST', `${RUNTIME_BASE_URL}/${this.attemptId}/cmi/${element}`, false);
                xhr2.setRequestHeader('Content-Type', 'application/json');
                if (token) {
                    xhr2.setRequestHeader('Authorization', `Bearer ${token}`);
                }
                xhr2.send(JSON.stringify({ value }));
                return xhr2.status === 200;
            });

            this.errorCode = '0';
            return 'true';
        } catch (error) {
            console.error('[SCORM API] Commit error:', error);
            this.errorCode = '101';
            return 'false';
        }
    }

    LMSFinish(param: string): string {
        console.log('[SCORM 1.2] LMSFinish');

        if (!this.initialized) {
            this.errorCode = '301';
            return 'false';
        }

        // Commit before finish
        this.LMSCommit('');

        // Finish attempt
        try {
            const xhr = new XMLHttpRequest();
            xhr.open('POST', `${RUNTIME_BASE_URL}/${this.attemptId}/finish`, false);
            const token = this.getAccessToken();
            if (token) {
                xhr.setRequestHeader('Authorization', `Bearer ${token}`);
            }
            xhr.send();
        } catch (error) {
            console.error('[SCORM API] Finish error:', error);
        }

        this.initialized = false;
        this.errorCode = '0';
        return 'true';
    }

    LMSGetLastError(): string {
        return this.errorCode;
    }

    LMSGetErrorString(errorCode: string): string {
        const errors: Record<string, string> = {
            '0': 'No error',
            '101': 'General exception',
            '201': 'Invalid argument error',
            '202': 'Element cannot have children',
            '203': 'Element not an array',
            '301': 'Not initialized',
            '401': 'Not implemented error',
            '402': 'Invalid set value',
            '403': 'Element is read only',
            '404': 'Element is write only',
            '405': 'Incorrect data type',
        };
        return errors[errorCode] || 'Unknown error';
    }

    LMSGetDiagnostic(errorCode: string): string {
        return this.LMSGetErrorString(errorCode);
    }

    // ========== SCORM 2004 API ==========

    Initialize(param: string): string {
        return this.LMSInitialize(param);
    }

    GetValue(element: string): string {
        return this.LMSGetValue(element);
    }

    SetValue(element: string, value: string): string {
        return this.LMSSetValue(element, value);
    }

    Commit(param: string): string {
        return this.LMSCommit(param);
    }

    Terminate(param: string): string {
        return this.LMSFinish(param);
    }

    GetLastError(): string {
        return this.LMSGetLastError();
    }

    GetErrorString(errorCode: string): string {
        return this.LMSGetErrorString(errorCode);
    }

    GetDiagnostic(errorCode: string): string {
        return this.LMSGetDiagnostic(errorCode);
    }
}

/**
 * Initialize SCORM API for window object
 */
export function initializeSCORMAPI(attemptId: string) {
    const api = new SCORMAPIWrapper(attemptId);

    // Expose to window (SCORM 1.2 uses window.API)
    (window as any).API = api;

    // Also expose SCORM 2004 version (uses window.API_1484_11)
    (window as any).API_1484_11 = api;

    console.log('[SCORM] API initialized for attempt:', attemptId);

    return api;
}
