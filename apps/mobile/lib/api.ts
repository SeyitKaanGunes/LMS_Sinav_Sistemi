import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

// Use environment variable or fallback to local development URL
// Android emulator uses 10.0.2.2 to access host machine's localhost
const API_URL = Constants.expoConfig?.extra?.apiUrl || 'http://10.0.2.2:4000/api';

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: any;
  headers?: Record<string, string>;
}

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

    const response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers: requestHeaders,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'An error occurred');
    }

    return data;
  }

  async login(email: string, password: string) {
    const data = await this.request<{
      accessToken: string;
      refreshToken: string;
      user: any;
    }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    await this.setToken(data.accessToken);
    await SecureStore.setItemAsync('refreshToken', data.refreshToken);
    await SecureStore.setItemAsync('user', JSON.stringify(data.user));
    return data;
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
}

export const api = new ApiClient();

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
    const query = quizId ? ?quizId= : '';
    return this.request<{ scans: any[] }>(/omr/scans);
  }

  async getOMRScan(scanId: string) {
    return this.request<{ scan: any }>(/omr/scans/);
  }

  async deleteOMRScan(scanId: string) {
    return this.request<{ message: string }>(/omr/scans/, {
      method: 'DELETE',
    });
  }}

export const api = new ApiClient();
