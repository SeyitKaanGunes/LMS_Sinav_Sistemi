const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface ApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: any;
  headers?: Record<string, string>;
  isFormData?: boolean;
}

class ApiClient {
  private accessToken: string | null = null;
  private csrfToken: string | null = null;

  setToken(token: string | null) {
    this.accessToken = token;
    if (typeof window !== 'undefined') {
      if (token) {
        localStorage.setItem('accessToken', token);
      } else {
        localStorage.removeItem('accessToken');
      }
    }
  }

  getToken(): string | null {
    if (this.accessToken) return this.accessToken;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('accessToken');
    }
    return null;
  }

  async getCsrfToken() {
    if (this.csrfToken) return this.csrfToken;
    try {
      // Use fetch directly to avoid infinite loop with request()
      const res = await fetch(`${API_URL}/csrf-token`, {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include' // Important to verify cookie
      });
      const data = await res.json();
      this.csrfToken = data.csrfToken;
      return this.csrfToken;
    } catch (error) {
      console.error('Failed to fetch CSRF token:', error);
      return null;
    }
  }

  async request<T>(endpoint: string, options: ApiOptions = {}): Promise<T> {
    const { method = 'GET', body, headers = {}, isFormData = false } = options;

    const token = this.getToken();
    const requestHeaders: Record<string, string> = {
      ...headers,
    };

    if (token) {
      requestHeaders['Authorization'] = `Bearer ${token}`;
    }

    if (!isFormData && body) {
      requestHeaders['Content-Type'] = 'application/json';
    }

    // Add CSRF token for mutating requests
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const csrfToken = await this.getCsrfToken();
      if (csrfToken) {
        requestHeaders['X-CSRF-Token'] = csrfToken;
      }
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
      method,
      headers: requestHeaders,
      body: isFormData ? body : body ? JSON.stringify(body) : undefined,
      credentials: 'include', // Important for cookies
    });

    const data = await response.json();

    if (!response.ok) {
      if (response.status === 403 && data.error === 'invalid csrf token') {
        // Token might be stale, verify flow needed?
        // For now just error out, but in prod we might retry
        this.csrfToken = null; // Clear invalid token
      }
      throw new Error(data.error || 'An error occurred');
    }

    return data;
  }

  // Auth
  async login(email: string, password: string) {
    const data = await this.request<{
      accessToken: string;
      refreshToken: string;
      user: any;
    }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    this.setToken(data.accessToken);
    if (typeof window !== 'undefined') {
      localStorage.setItem('refreshToken', data.refreshToken);
      localStorage.setItem('user', JSON.stringify(data.user));
    }
    return data;
  }

  async logout() {
    const refreshToken = typeof window !== 'undefined'
      ? localStorage.getItem('refreshToken')
      : null;
    try {
      await this.request('/auth/logout', {
        method: 'POST',
        body: { refreshToken },
      });
    } catch (e) {
      // Ignore logout errors
    }
    this.setToken(null);
    if (typeof window !== 'undefined') {
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('user');
    }
  }

  async googleLogin(credential: string) {
    const data = await this.request<{
      accessToken: string;
      refreshToken: string;
      user: any;
      requiresTwoFactor?: boolean;
      tempToken?: string;
    }>('/auth/google', {
      method: 'POST',
      body: { credential },
    });

    if (data.accessToken) {
      this.setToken(data.accessToken);
      if (typeof window !== 'undefined') {
        localStorage.setItem('refreshToken', data.refreshToken);
        localStorage.setItem('user', JSON.stringify(data.user));
      }
    }
    return data;
  }

  async getMe() {
    return this.request<{ user: any }>('/auth/me');
  }

  async changePassword(currentPassword: string, newPassword: string) {
    return this.request<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword },
    });
  }

  // Users
  async getUsers(params?: { role?: string; search?: string }) {
    const query = new URLSearchParams(params as any).toString();
    return this.request<{ users: any[] }>(`/users${query ? `?${query}` : ''}`);
  }

  async updateUser(id: string, data: { name?: string; role?: string }) {
    return this.request<{ user: any }>(`/users/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  // Courses
  async getCourses() {
    return this.request<{ courses: any[] }>('/courses');
  }

  async getAvailableCourses() {
    return this.request<{ courses: any[] }>('/courses/available');
  }

  async getCourse(id: string) {
    return this.request<{ course: any }>(`/courses/${id}`);
  }

  async createCourse(data: { title: string; description?: string }) {
    return this.request<{ course: any }>('/courses', {
      method: 'POST',
      body: data,
    });
  }

  async updateCourse(id: string, data: { title?: string; description?: string }) {
    return this.request<{ course: any }>(`/courses/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  async deleteCourse(id: string) {
    return this.request(`/courses/${id}`, { method: 'DELETE' });
  }

  async enrollCourse(courseId: string, userId?: string) {
    return this.request<{ enrollment: any }>(`/courses/${courseId}/enroll`, {
      method: 'POST',
      body: userId ? { userId } : {},
    });
  }

  async getCourseStats(id: string) {
    return this.request<{ stats: any }>(`/courses/${id}/stats`);
  }

  async duplicateCourse(id: string, title?: string) {
    return this.request<{ course: any }>(`/courses/${id}/duplicate`, {
      method: 'POST',
      body: { title },
    });
  }

  async getTemplates() {
    return this.request<{ templates: any[] }>('/courses/templates/list');
  }

  async makeTemplate(id: string, isTemplate: boolean) {
    return this.request<{ course: any }>(`/courses/${id}/make-template`, {
      method: 'POST',
      body: { isTemplate },
    });
  }

  async getPrerequisites(courseId: string) {
    return this.request<{ prerequisites: any[] }>(`/courses/${courseId}/prerequisites`);
  }

  async addPrerequisite(courseId: string, prerequisiteCourseId: string) {
    return this.request<{ prerequisite: any }>(`/courses/${courseId}/prerequisites`, {
      method: 'POST',
      body: { prerequisiteCourseId },
    });
  }

  async removePrerequisite(courseId: string, prereqCourseId: string) {
    return this.request(`/courses/${courseId}/prerequisites/${prereqCourseId}`, {
      method: 'DELETE',
    });
  }

  async checkPrerequisites(courseId: string) {
    return this.request<{ canEnroll: boolean; missingPrerequisites: any[] }>(
      `/courses/${courseId}/check-prerequisites`,
      { method: 'POST' }
    );
  }

  // Modules
  async createModule(courseId: string, data: { title: string; order?: number }) {
    return this.request<{ module: any }>('/modules', {
      method: 'POST',
      body: { courseId, ...data },
    });
  }

  async updateModule(id: string, data: { title?: string; order?: number }) {
    return this.request<{ module: any }>(`/modules/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  async deleteModule(id: string) {
    return this.request(`/modules/${id}`, { method: 'DELETE' });
  }

  async reorderModules(courseId: string, moduleIds: string[]) {
    return this.request('/modules/reorder', {
      method: 'POST',
      body: { courseId, moduleIds },
    });
  }

  async reorderContents(moduleId: string, contentIds: string[]) {
    return this.request(`/modules/${moduleId}/contents/reorder`, {
      method: 'POST',
      body: { contentIds },
    });
  }

  // Contents
  async createContent(
    moduleId: string,
    data: { title: string; type: string; url?: string },
    file?: File
  ) {
    if (file) {
      const formData = new FormData();
      formData.append('title', data.title);
      formData.append('type', data.type);
      if (data.url) formData.append('url', data.url);
      formData.append('file', file);

      return this.request<{ content: any }>(`/modules/${moduleId}/contents`, {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
    }

    return this.request<{ content: any }>(`/modules/${moduleId}/contents`, {
      method: 'POST',
      body: data,
    });
  }

  async deleteContent(moduleId: string, contentId: string) {
    return this.request(`/modules/${moduleId}/contents/${contentId}`, {
      method: 'DELETE',
    });
  }

  // Quizzes
  async createQuiz(
    moduleId: string,
    data: { title: string; durationMinutes?: number; sebRequired?: boolean }
  ) {
    return this.request<{ quiz: any }>('/quizzes', {
      method: 'POST',
      body: { moduleId, ...data },
    });
  }

  async getQuiz(id: string) {
    return this.request<{ quiz: any }>(`/quizzes/${id}`);
  }

  async updateQuiz(
    id: string,
    data: { title?: string; durationMinutes?: number; sebRequired?: boolean }
  ) {
    return this.request<{ quiz: any }>(`/quizzes/${id}`, {
      method: 'PATCH',
      body: data,
    });
  }

  async deleteQuiz(id: string) {
    return this.request(`/quizzes/${id}`, { method: 'DELETE' });
  }

  async addQuestion(
    quizId: string,
    data: {
      type: string;
      prompt: string;
      options?: string[];
      answer: any;
      points?: number;
    }
  ) {
    return this.request<{ question: any }>(`/quizzes/${quizId}/questions`, {
      method: 'POST',
      body: data,
    });
  }

  async deleteQuestion(quizId: string, questionId: string) {
    return this.request(`/quizzes/${quizId}/questions/${questionId}`, {
      method: 'DELETE',
    });
  }

  async getQuizResults(quizId: string) {
    return this.request<{ quiz: any; attempts: any[] }>(`/quizzes/${quizId}/results`);
  }

  getSebConfigUrl(quizId: string) {
    return `${API_URL}/quizzes/${quizId}/seb-config`;
  }

  async downloadSebConfig(quizId: string): Promise<Blob> {
    const token = this.getToken();
    const response = await fetch(`${API_URL}/quizzes/${quizId}/seb-config`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) {
      throw new Error('Failed to download SEB config');
    }
    return response.blob();
  }

  // Attempts
  async startAttempt(quizId: string, sebHeaders?: { examKey?: string }) {
    const headers: Record<string, string> = {};
    if (sebHeaders?.examKey) {
      headers['X-Safe-Exam-Browser'] = '1';
      headers['X-Exam-Key'] = sebHeaders.examKey;
    }
    return this.request<{ attempt: any; quiz: any; questions: any[] }>(
      `/attempts/start/${quizId}`,
      { method: 'POST', headers }
    );
  }

  async submitAttempt(attemptId: string, answers: { questionId: string; answer: any }[]) {
    return this.request<{ result: any }>(`/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: { answers },
    });
  }

  async getAttempt(id: string) {
    return this.request<{ attempt: any; quiz: any; answers: any[] }>(`/attempts/${id}`);
  }

  async getMyAttempts() {
    return this.request<{ attempts: any[] }>('/attempts');
  }

  // Audit
  async getAuditLogs(params?: { action?: string; userId?: string; limit?: number }) {
    const query = new URLSearchParams(params as any).toString();
    return this.request<{ logs: any[]; total: number }>(`/audit${query ? `?${query}` : ''}`);
  }

  // Notes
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
    return this.request(`/notes/content/${contentId}`, { method: 'DELETE' });
  }

  async getAllNotes() {
    return this.request<{ notes: any[] }>('/notes');
  }

  // Progress
  async getContentProgress(contentId: string) {
    return this.request<{ progress: any }>(`/progress/content/${contentId}`);
  }

  async saveContentProgress(contentId: string, progress: any, completed?: boolean) {
    return this.request<{ progress: any }>(`/progress/content/${contentId}`, {
      method: 'PUT',
      body: { progress, completed },
    });
  }

  async getCourseProgress(courseId: string) {
    return this.request<{ progress: any[]; summary: any }>(`/progress/course/${courseId}`);
  }

  async markContentComplete(contentId: string) {
    return this.request<{ progress: any }>(`/progress/content/${contentId}/complete`, {
      method: 'POST',
    });
  }

  // Grading
  async gradeAnswer(attemptId: string, answerId: string, scoreAwarded: number) {
    return this.request(`/attempts/${attemptId}/answers/${answerId}/grade`, {
      method: 'PATCH',
      body: { scoreAwarded },
    });
  }

  // File Upload for FILE_UPLOAD questions
  async uploadAnswerFiles(attemptId: string, answerId: string, files: File[]) {
    const formData = new FormData();
    files.forEach(file => {
      formData.append('files', file);
    });

    return this.request<{ message: string; files: any[]; answer: any }>(
      `/attempts/${attemptId}/answers/${answerId}/upload`,
      {
        method: 'POST',
        body: formData,
        isFormData: true,
      }
    );
  }

  async getAnswerFiles(attemptId: string, answerId: string) {
    return this.request<{ files: any[] }>(
      `/attempts/${attemptId}/answers/${answerId}/files`
    );
  }

  // Plagiarism
  async getPlagiarismReport(attemptId: string) {
    return this.request<{
      attemptId: string;
      studentName: string;
      quizTitle: string;
      reports: any[];
      overallFlagged: boolean;
    }>(`/plagiarism/report/${attemptId}`);
  }

  // OMR
  async submitOMRScan(data: {
    templateId: string;
    quizId?: string;
    scanData: {
      booklet?: string;
      classNumber?: string;
      studentNumber?: string;
      answers: Array<{ question: number; answer: string; confidence: number }>;
      quality: { overall: number; alignment: number; clarity: number };
    };
    imageBase64?: string;
  }) {
    return this.request<{ message: string; scan: any }>('/omr/process', {
      method: 'POST',
      body: data,
    });
  }
}

export const api = new ApiClient();
