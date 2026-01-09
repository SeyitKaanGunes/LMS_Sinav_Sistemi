import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

// Use environment variable or fallback to local development URL
// Android emulator uses 10.0.2.2 to access host machine's localhost
const API_URL = Constants.expoConfig?.extra?.apiUrl || 'http://10.0.2.2:4000/api';

console.log('📱 Mobile API Initialized with URL:', API_URL);

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: any;
  headers?: Record<string, string>;
}

export type ProctorEventType =
  | 'FACE_NOT_DETECTED'
  | 'MULTIPLE_FACES'
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'COPY_PASTE_ATTEMPT'
  | 'RIGHT_CLICK'
  | 'DEVTOOLS_OPEN'
  | 'SCREEN_SHARE_STOPPED'
  | 'AUDIO_DETECTED'
  | 'PHONE_DETECTED'
  | 'LOOKING_AWAY'
  | 'IDENTITY_MISMATCH'
  | 'RECORDING_STARTED'
  | 'RECORDING_STOPPED'
  | 'RECORDING_ERROR';

export interface ProctoringSettings {
  webcamRequired: boolean;
  screenShareRequired: boolean;
  identityVerification: boolean;
  recordingRequired: boolean;
  faceDetectionRequired: boolean;
}

export type AuthenticatedResponse = {
  accessToken: string;
  refreshToken: string;
  user: any;
};

export type TwoFactorRequiredResponse = {
  requiresTwoFactor: true;
  tempToken: string;
  message?: string;
};

export type LoginResponse = AuthenticatedResponse | TwoFactorRequiredResponse;

export type TwoFactorEnableResponse = {
  secret: string;
  qrCode: string;
  backupCodes: string[];
  message: string;
};

export type H5PContentSummary = {
  id: string;
  title: string;
  description: string | null;
  libraryName: string;
  majorVersion: number;
  minorVersion: number;
  createdAt: string;
  course?: { id: string; title: string } | null;
  module?: { id: string; title: string } | null;
};

export type H5PContentDetail = H5PContentSummary & {
  h5pFileUrl: string;
  extractedUrl: string;
};

export type ScormPackageSummary = {
  id: string;
  title: string;
  description?: string | null;
  version: string;
  launchUrl: string;
  createdAt: string;
  course?: { id: string; title: string } | null;
  uploadedBy: { id: string; name: string };
  _count?: { attempts: number };
};

export type ScormLaunchData = {
  attemptId: string;
  launchUrl: string;
  title: string;
  version: string;
};

class ApiClient {
  private accessToken: string | null = null;

  async setToken(token: string | null) {
    this.accessToken = token;
    if (token) {
      await SecureStore.setItemAsync('accessToken', token);
    } else {
      await SecureStore.deleteItemAsync('accessToken');
    }
  }

  async getToken(): Promise<string | null> {
    if (this.accessToken) return this.accessToken;
    try {
      const token = await SecureStore.getItemAsync('accessToken');
      this.accessToken = token;
      return token;
    } catch {
      return null;
    }
  }

  async request<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
    const { method = 'GET', body, headers = {} } = options;

    const token = await this.getToken();
    const requestHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...headers,
    };

    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }

    console.log(`📡 Request: ${method} ${API_URL}${endpoint}`);

    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        method,
        headers: requestHeaders,
        body: body ? JSON.stringify(body) : undefined,
      });

      const data = await response.json();

      if (!response.ok) {
        console.error('❌ API Error:', data);
        throw new Error(data.error || data.message || 'An error occurred');
      }

      return data;
    } catch (error) {
      console.error('❌ Network/Fetch Error:', error);
      throw error;
    }
  }

  async get<T>(endpoint: string, options: Omit<ApiOptions, 'method'> = {}) {
    return this.request<T>(endpoint, { ...options, method: 'GET' });
  }

  async post<T>(endpoint: string, body?: any, options: Omit<ApiOptions, 'method' | 'body'> = {}) {
    return this.request<T>(endpoint, { ...options, method: 'POST', body });
  }

  async put<T>(endpoint: string, body?: any, options: Omit<ApiOptions, 'method' | 'body'> = {}) {
    return this.request<T>(endpoint, { ...options, method: 'PUT', body });
  }

  async patch<T>(endpoint: string, body?: any, options: Omit<ApiOptions, 'method' | 'body'> = {}) {
    return this.request<T>(endpoint, { ...options, method: 'PATCH', body });
  }

  async delete<T>(endpoint: string, body?: any, options: Omit<ApiOptions, 'method' | 'body'> = {}) {
    return this.request<T>(endpoint, { ...options, method: 'DELETE', body });
  }

  async login(email: string, password: string) {
    const data = await this.request<LoginResponse>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });

    if ((data as TwoFactorRequiredResponse).requiresTwoFactor) {
      return data;
    }

    const authenticated = data as AuthenticatedResponse;
    await this.setToken(authenticated.accessToken);
    await SecureStore.setItemAsync('refreshToken', authenticated.refreshToken);
    await SecureStore.setItemAsync('user', JSON.stringify(authenticated.user));
    return authenticated;
  }

  async logout() {
    try {
      const refreshToken = await SecureStore.getItemAsync('refreshToken');
      await this.request('/auth/logout', {
        method: 'POST',
        body: { refreshToken },
      });
    } catch (e) {
      // Ignore logout errors
    }
    await this.setToken(null);
    await SecureStore.deleteItemAsync('refreshToken');
    await SecureStore.deleteItemAsync('user');
  }

  async getMe() {
    return this.request<{ user: any }>('/auth/me');
  }

  async googleLogin(accessToken: string, userInfo: any) {
    const data = await this.request<LoginResponse>('/auth/google/mobile', {
      method: 'POST',
      body: { accessToken, userInfo },
    });

    if ((data as TwoFactorRequiredResponse).requiresTwoFactor) {
      return data;
    }

    const authenticated = data as AuthenticatedResponse;
    await this.setToken(authenticated.accessToken);
    await SecureStore.setItemAsync('refreshToken', authenticated.refreshToken);
    await SecureStore.setItemAsync('user', JSON.stringify(authenticated.user));
    return authenticated;
  }

  async completeTwoFactorLogin(tempToken: string, code: string) {
    const data = await this.request<AuthenticatedResponse>('/auth/2fa/login', {
      method: 'POST',
      body: { tempToken, code },
    });

    await this.setToken(data.accessToken);
    await SecureStore.setItemAsync('refreshToken', data.refreshToken);
    await SecureStore.setItemAsync('user', JSON.stringify(data.user));
    return data;
  }

  // Two-factor authentication (settings)
  async enableTwoFactor() {
    return this.request<TwoFactorEnableResponse>('/2fa/enable', {
      method: 'POST',
    });
  }

  async verifyTwoFactor(token: string, backupCodes: string[] = []) {
    return this.request<{ message: string }>('/2fa/verify', {
      method: 'POST',
      body: { token, backupCodes },
    });
  }

  async disableTwoFactor(payload: { password: string; token: string }) {
    return this.request<{ message: string }>('/2fa/disable', {
      method: 'POST',
      body: payload,
    });
  }

  async getTwoFactorStatus() {
    return this.request<{ enabled: boolean; backupCodesCount: number }>('/2fa/status');
  }

  async getCourses() {
    return this.request<{ courses: any[] }>('/courses');
  }

  async getAvailableCourses() {
    return this.request<{ courses: any[] }>('/courses/available');
  }

  async enrollCourse(courseId: string) {
    return this.request<{ enrollment: any }>(`/courses/${courseId}/enroll`, {
      method: 'POST',
    });
  }

  async getCourse(id: string) {
    return this.request<{ course: any }>(`/courses/${id}`);
  }

  async getQuiz(id: string) {
    return this.request<{ quiz: any }>(`/quizzes/${id}`);
  }

  async uploadFile(file: any) {
    const token = await this.getToken();
    const formData = new FormData();
    formData.append('file', {
      uri: file.uri,
      name: file.name,
      type: file.mimeType || 'application/octet-stream',
    } as any);

    const headers: Record<string, string> = {
      // Content-Type must be undefined for FormData
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    console.log(`📡 Upload Request: POST ${API_URL}/attempts/temp`);

    try {
      const response = await fetch(`${API_URL}/attempts/temp`, {
        method: 'POST',
        headers,
        body: formData,
      });

      const data = await response.json();
      if (!response.ok) {
        console.error('❌ Upload Error:', data);
        throw new Error(data.message || 'Upload failed');
      }
      return data;
    } catch (error) {
      console.error('❌ Network/Upload Error:', error);
      throw error;
    }
  }

  // Proctoring
  async startProctoringSession(payload: {
    attemptId: string;
    quizId: string;
    webcamEnabled?: boolean;
    screenShareEnabled?: boolean;
    audioMonitoring?: boolean;
    faceDetectionEnabled?: boolean;
  }) {
    return this.request<{ session: any }>('/proctoring/sessions', {
      method: 'POST',
      body: payload,
    });
  }

  async endProctoringSession(sessionId: string) {
    return this.request<{ session: any }>(`/proctoring/sessions/${sessionId}/end`, {
      method: 'PATCH',
    });
  }

  async logProctoringEvent(
    sessionId: string,
    payload: {
      type: ProctorEventType;
      description?: string;
      metadata?: Record<string, any>;
      recordingTimestamp?: number;
    },
    screenshot?: { uri: string; name: string; mimeType?: string }
  ) {
    const token = await this.getToken();
    if (!token) throw new Error('Not authenticated');

    const formData = new FormData();
    formData.append('type', payload.type);
    if (payload.description) formData.append('description', payload.description);
    if (payload.metadata) formData.append('metadata', JSON.stringify(payload.metadata));
    if (payload.recordingTimestamp !== undefined) {
      formData.append('recordingTimestamp', String(payload.recordingTimestamp));
    }
    if (screenshot) {
      formData.append('screenshot', {
        uri: screenshot.uri,
        name: screenshot.name,
        type: screenshot.mimeType || 'image/jpeg',
      } as any);
    }

    const response = await fetch(`${API_URL}/proctoring/sessions/${sessionId}/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData as any,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || data.message || 'Failed to log proctoring event');
    }

    return data as { event: any };
  }

  async uploadProctoringRecording(
    sessionId: string,
    payload: {
      uri: string;
      type?: 'WEBCAM' | 'SCREEN' | 'AUDIO';
      name?: string;
      mimeType?: string;
      chunkIndex?: number;
      totalChunks?: number;
      duration?: number;
    }
  ) {
    const token = await this.getToken();
    if (!token) throw new Error('Not authenticated');

    const formData = new FormData();
    formData.append('type', payload.type || 'WEBCAM');
    formData.append('chunkIndex', String(payload.chunkIndex ?? 0));
    formData.append('totalChunks', String(payload.totalChunks ?? 1));
    if (payload.duration !== undefined) {
      formData.append('duration', String(payload.duration));
    }

    const name = payload.name || payload.uri.split('/').pop() || 'recording.bin';
    const mimeType = payload.mimeType || 'application/octet-stream';

    formData.append('video', {
      uri: payload.uri,
      name,
      type: mimeType,
    } as any);

    const response = await fetch(`${API_URL}/proctoring/sessions/${sessionId}/recordings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData as any,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || data.message || 'Failed to upload proctoring recording');
    }

    return data as { recording: any };
  }

  async submitIdentityVerification(
    attemptId: string,
    payload: {
      idDocument: { uri: string; name: string; mimeType?: string };
      faceCapture: { uri: string; name: string; mimeType?: string };
    }
  ) {
    const token = await this.getToken();
    if (!token) throw new Error('Not authenticated');

    const formData = new FormData();
    formData.append('idDocument', {
      uri: payload.idDocument.uri,
      name: payload.idDocument.name,
      type: payload.idDocument.mimeType || 'image/jpeg',
    } as any);
    formData.append('faceCapture', {
      uri: payload.faceCapture.uri,
      name: payload.faceCapture.name,
      type: payload.faceCapture.mimeType || 'image/jpeg',
    } as any);

    const response = await fetch(`${API_URL}/proctoring/identity/${attemptId}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData as any,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || data.message || 'Failed to submit identity verification');
    }

    return data as { verification: any; session: any };
  }

  async startAttempt(quizId: string) {
    return this.request<{ attempt: any; quiz: any; questions: any[] }>(
      `/attempts/start/${quizId}`,
      { method: 'POST' }
    );
  }

  async submitAttempt(attemptId: string, answers: { questionId: string; answer: any }[]) {
    return this.request<{ result: any }>(`/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: { answers },
    });
  }

  async getMyAttempts() {
    return this.request<{ attempts: any[] }>('/attempts');
  }

  async getAttempt(id: string) {
    return this.request<{ attempt: any; quiz: any; answers: any[] | null }>(`/attempts/${id}`);
  }

  async getModuleContents(moduleId: string) {
    return this.request<{ contents: any[] }>(`/modules/${moduleId}/contents`);
  }

  getFileUrl(path: string) {
    const baseUrl = API_URL.replace('/api', '');
    return `${baseUrl}${path}`;
  }

  async register(name: string, email: string, password: string, role: 'STUDENT' | 'INSTRUCTOR' = 'STUDENT') {
    return this.request<{ message: string; user: any }>('/auth/register', {
      method: 'POST',
      body: { name, email, password, role },
    });
  }

  async resendVerification(email: string) {
    return this.request<{ message: string }>('/auth/resend-verification', {
      method: 'POST',
      body: { email },
    });
  }

  async verifyEmail(token: string) {
    return this.request<{ message: string }>('/auth/verify-email', {
      method: 'POST',
      body: { token },
    });
  }

  // SCORM
  async listScormPackages(courseId?: string) {
    const query = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    const data = await this.request<{ packages: ScormPackageSummary[] }>(`/scorm${query}`);
    return data.packages || [];
  }

  async launchScormPackage(id: string) {
    return this.request<ScormLaunchData>(`/scorm/${id}/launch`, { method: 'POST' });
  }

  // H5P
  async listH5PContents(courseId?: string) {
    const query = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
    return this.request<H5PContentSummary[]>(`/h5p${query}`);
  }

  async getH5PContent(id: string) {
    return this.request<H5PContentDetail>(`/h5p/${id}`);
  }

  async startH5PAttempt(id: string) {
    return this.request<{ id: string; startedAt: string }>(`/h5p/${id}/start`, { method: 'POST' });
  }

  async sendH5PXapi(id: string, statement: any) {
    return this.request<void>(`/h5p/${id}/xapi`, { method: 'POST', body: statement });
  }

  // Notes API
  async getNote(contentId: string) {
    return this.request<{ note: any }>(`/notes/content/${contentId}`);
  }

  async saveNote(contentId: string, text: string) {
    return this.request<{ note: any }>(`/notes/content/${contentId}`, {
      method: 'PUT',
      body: { text },
    });
  }

  async deleteNote(contentId: string) {
    return this.request<{ message: string }>(`/notes/content/${contentId}`, {
      method: 'DELETE',
    });
  }

  // Progress API
  async getContentProgress(contentId: string) {
    return this.request<{ progress: any }>(`/progress/content/${contentId}`);
  }

  async updateProgress(contentId: string, progress: any) {
    return this.request<{ progress: any }>(`/progress/content/${contentId}`, {
      method: 'PUT',
      body: { progress },
    });
  }

  async markContentComplete(contentId: string) {
    return this.request<{ progress: any }>(`/progress/content/${contentId}/complete`, {
      method: 'POST',
    });
  }

  async getCourseProgress(courseId: string) {
    return this.request<{ progress: any[] }>(`/progress/course/${courseId}`);
  }

  // OMR Methods
  async submitOMRScan(scanData: {
    templateId: string;
    quizId?: string;
    scanData: any;
    imageUri?: string;
  }) {
    return this.request<{ message: string; scan: any }>('/omr/process', {
      method: 'POST',
      body: scanData,
    });
  }

  async getOMRScans(quizId?: string) {
    const query = quizId ? `?quizId=${quizId}` : '';
    return this.request<{ scans: any[] }>(`/omr/scans${query}`);
  }

  async getOMRScan(scanId: string) {
    return this.request<{ scan: any }>(`/omr/scans/${scanId}`);
  }

  async deleteOMRScan(scanId: string) {
    return this.request<{ message: string }>(`/omr/scans/${scanId}`, {
      method: 'DELETE',
    });
  }
}

export const api = new ApiClient();
