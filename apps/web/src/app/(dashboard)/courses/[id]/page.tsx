'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';
import RichTextEditor from '@/components/RichTextEditor';

export default function CourseDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { isAdmin, isInstructor, isStudent, isAssistant, canManageContent, canTakeQuizzes } = useAuth();
  const { t } = useLocale();

  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showModuleModal, setShowModuleModal] = useState(false);
  const [showContentModal, setShowContentModal] = useState(false);
  const [showQuizModal, setShowQuizModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPrerequisitesModal, setShowPrerequisitesModal] = useState(false);
  const [selectedModuleId, setSelectedModuleId] = useState<string | null>(null);
  const [newModule, setNewModule] = useState({ title: '' });
  const [newContent, setNewContent] = useState({ title: '', type: 'VIDEO', url: '' });
  const [newQuiz, setNewQuiz] = useState({ title: '', durationMinutes: 30, sebRequired: false });
  const [file, setFile] = useState<File | null>(null);

  // Edit course state
  const [editCourse, setEditCourse] = useState({ title: '', description: '' });
  const [saving, setSaving] = useState(false);

  // Prerequisites state
  const [prerequisites, setPrerequisites] = useState<any[]>([]);
  const [availableCourses, setAvailableCourses] = useState<any[]>([]);
  const [selectedPrerequisite, setSelectedPrerequisite] = useState('');

  // Drag and drop state
  const [draggedModule, setDraggedModule] = useState<string | null>(null);
  const [draggedContent, setDraggedContent] = useState<{ moduleId: string; contentId: string } | null>(null);

  // Progress state
  const [courseProgress, setCourseProgress] = useState<{ completed: number; total: number } | null>(null);

  useEffect(() => {
    loadCourse();
  }, [id]);

  useEffect(() => {
    if (isStudent && course) {
      loadProgress();
    }
  }, [isStudent, course]);

  const loadCourse = async () => {
    try {
      const { course } = await api.getCourse(id as string);
      setCourse(course);
      setEditCourse({ title: course.title, description: course.description || '' });
    } catch (error) {
      console.error('Failed to load course:', error);
      router.push('/courses');
    } finally {
      setLoading(false);
    }
  };

  const loadProgress = async () => {
    try {
      const { progress, summary } = await api.getCourseProgress(id as string);
      if (summary) {
        setCourseProgress({
          completed: summary.completedCount || 0,
          total: summary.totalCount || 0,
        });
      } else {
        // Calculate from progress array
        const total = course?.modules?.reduce((sum: number, m: any) => sum + (m.contents?.length || 0), 0) || 0;
        const completed = progress?.filter((p: any) => p.completed)?.length || 0;
        setCourseProgress({ completed, total });
      }
    } catch (error) {
      console.error('Failed to load progress:', error);
    }
  };

  const loadPrerequisites = async () => {
    try {
      const { prerequisites: prereqs } = await api.getPrerequisites(id as string);
      setPrerequisites(prereqs);

      // Load available courses for adding prerequisites
      const { courses } = await api.getCourses();
      // Filter out current course and existing prerequisites
      const prereqIds = prereqs.map((p: any) => p.id);
      setAvailableCourses(courses.filter((c: any) => c.id !== id && !prereqIds.includes(c.id)));
    } catch (error) {
      console.error('Failed to load prerequisites:', error);
    }
  };

  const handleEditCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateCourse(id as string, editCourse);
      setShowEditModal(false);
      loadCourse();
    } catch (error) {
      console.error('Failed to update course:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleAddPrerequisite = async () => {
    if (!selectedPrerequisite) return;
    try {
      await api.addPrerequisite(id as string, selectedPrerequisite);
      setSelectedPrerequisite('');
      loadPrerequisites();
    } catch (error) {
      console.error('Failed to add prerequisite:', error);
    }
  };

  const handleRemovePrerequisite = async (prereqId: string) => {
    try {
      await api.removePrerequisite(id as string, prereqId);
      loadPrerequisites();
    } catch (error) {
      console.error('Failed to remove prerequisite:', error);
    }
  };

  // Drag and drop handlers for modules
  const handleModuleDragStart = (moduleId: string) => {
    setDraggedModule(moduleId);
  };

  const handleModuleDragOver = (e: React.DragEvent, targetModuleId: string) => {
    e.preventDefault();
    if (!draggedModule || draggedModule === targetModuleId) return;
  };

  const handleModuleDrop = async (targetModuleId: string) => {
    if (!draggedModule || draggedModule === targetModuleId) {
      setDraggedModule(null);
      return;
    }

    const modules = [...(course?.modules || [])];
    const draggedIndex = modules.findIndex((m: any) => m.id === draggedModule);
    const targetIndex = modules.findIndex((m: any) => m.id === targetModuleId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedModule(null);
      return;
    }

    // Reorder locally first for immediate feedback
    const [removed] = modules.splice(draggedIndex, 1);
    modules.splice(targetIndex, 0, removed);
    setCourse({ ...course, modules });

    // Update order on server
    const newOrder = modules.map((m: any, i: number) => ({ id: m.id, order: i + 1 }));
    try {
      await api.reorderModules(id as string, newOrder);
    } catch (error) {
      console.error('Failed to reorder modules:', error);
      loadCourse(); // Reload on error
    }

    setDraggedModule(null);
  };

  // Drag and drop handlers for contents
  const handleContentDragStart = (moduleId: string, contentId: string) => {
    setDraggedContent({ moduleId, contentId });
  };

  const handleContentDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleContentDrop = async (targetModuleId: string, targetContentId: string) => {
    if (!draggedContent ||
      (draggedContent.moduleId === targetModuleId && draggedContent.contentId === targetContentId)) {
      setDraggedContent(null);
      return;
    }

    // Only allow reordering within same module for now
    if (draggedContent.moduleId !== targetModuleId) {
      setDraggedContent(null);
      return;
    }

    const module = course?.modules?.find((m: any) => m.id === targetModuleId);
    if (!module) {
      setDraggedContent(null);
      return;
    }

    const contents = [...(module.contents || [])];
    const draggedIndex = contents.findIndex((c: any) => c.id === draggedContent.contentId);
    const targetIndex = contents.findIndex((c: any) => c.id === targetContentId);

    if (draggedIndex === -1 || targetIndex === -1) {
      setDraggedContent(null);
      return;
    }

    // Reorder locally
    const [removed] = contents.splice(draggedIndex, 1);
    contents.splice(targetIndex, 0, removed);

    const newModules = course.modules.map((m: any) =>
      m.id === targetModuleId ? { ...m, contents } : m
    );
    setCourse({ ...course, modules: newModules });

    // Update order on server
    const newOrder = contents.map((c: any, i: number) => ({ id: c.id, order: i + 1 }));
    try {
      await api.reorderContents(targetModuleId, newOrder);
    } catch (error) {
      console.error('Failed to reorder contents:', error);
      loadCourse();
    }

    setDraggedContent(null);
  };

  // Admin, Instructor (owner), or ASSISTANT can manage content
  // API enforces enrollment check for ASSISTANT
  const canEdit = isAdmin || (isInstructor && course?.ownerId) || isAssistant;

  const handleCreateModule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createModule(id as string, newModule);
      setShowModuleModal(false);
      setNewModule({ title: '' });
      loadCourse();
    } catch (error) {
      console.error('Failed to create module:', error);
    }
  };

  const handleCreateContent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedModuleId) return;
    try {
      await api.createContent(selectedModuleId, newContent, file || undefined);
      setShowContentModal(false);
      setNewContent({ title: '', type: 'VIDEO', url: '' });
      setFile(null);
      loadCourse();
    } catch (error) {
      console.error('Failed to create content:', error);
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedModuleId) return;
    try {
      const { quiz } = await api.createQuiz(selectedModuleId, newQuiz);
      setShowQuizModal(false);
      setNewQuiz({ title: '', durationMinutes: 30, sebRequired: false });
      router.push(`/quizzes/${quiz.id}/edit`);
    } catch (error) {
      console.error('Failed to create quiz:', error);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!confirm('Bu modülü silmek istediğinize emin misiniz?')) return;
    try {
      await api.deleteModule(moduleId);
      loadCourse();
    } catch (error) {
      console.error('Failed to delete module:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!course) return null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <Link href="/courses" className="text-blue-600 hover:text-blue-700 text-sm mb-2 inline-block">
            ← {t('back')}
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {course.title}
            {course.isTemplate && (
              <span className="ml-2 text-sm bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded">
                Şablon
              </span>
            )}
          </h1>
          {course.description && (
            <div
              className="text-gray-600 dark:text-gray-400 mt-1 prose dark:prose-invert max-w-none text-sm"
              dangerouslySetInnerHTML={{ __html: course.description }}
            />
          )}
          <p className="text-sm text-gray-500 dark:text-gray-500 mt-2">
            {t('INSTRUCTOR')}: {course.owner?.name} • {course._count?.enrollments || 0} öğrenci
          </p>
          {/* Progress Bar for Students */}
          {isStudent && courseProgress && courseProgress.total > 0 && (
            <div className="mt-4">
              <div className="flex justify-between text-sm mb-1">
                <span className="text-gray-600 dark:text-gray-400">{t('progress')}</span>
                <span className="text-gray-900 dark:text-white font-medium">
                  {courseProgress.completed} / {courseProgress.total} ({Math.round((courseProgress.completed / courseProgress.total) * 100)}%)
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all"
                  style={{ width: `${(courseProgress.completed / courseProgress.total) * 100}%` }}
                />
              </div>
            </div>
          )}
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <button
              onClick={() => setShowEditModal(true)}
              className="btn btn-secondary"
            >
              {t('edit')}
            </button>
            <button
              onClick={() => {
                loadPrerequisites();
                setShowPrerequisitesModal(true);
              }}
              className="btn btn-secondary"
            >
              Ön Koşullar
            </button>
            <button
              onClick={async () => {
                try {
                  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/bbb/meetings`, {
                    method: 'POST',
                    headers: {
                      'Content-Type': 'application/json',
                      'Authorization': `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}`,
                    },
                    body: JSON.stringify({
                      name: `${course.title} - Live Session`,
                      courseId: id,
                      record: true,
                    }),
                  });
                  const { meeting } = await response.json();
                  const joinResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/bbb/meetings/${meeting.id}/join`, {
                    headers: { 'Authorization': `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
                  });
                  const { joinUrl } = await joinResponse.json();
                  window.open(joinUrl, '_blank');
                } catch (error) {
                  alert('Failed to start live session');
                }
              }}
              className="btn btn-success"
            >
              🎥 Start Live Session
            </button>
            <button
              onClick={() => setShowModuleModal(true)}
              className="btn btn-primary"
            >
              + {t('createModule')}
            </button>
          </div>
        )}
      </div>

      {/* Quick Links for Course Management */}
      {canEdit && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            📚 Kurs Yönetimi
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Link
              href={`/courses/${id}/gradebook`}
              className="flex items-center space-x-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg hover:bg-blue-100 dark:hover:bg-blue-900/40 transition"
            >
              <span className="text-2xl">📊</span>
              <div>
                <p className="font-medium text-gray-900 dark:text-white">Not Defteri</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Öğrenci notları</p>
              </div>
            </Link>
            <Link
              href={`/courses/${id}/question-bank`}
              className="flex items-center space-x-2 p-3 bg-green-50 dark:bg-green-900/20 rounded-lg hover:bg-green-100 dark:hover:bg-green-900/40 transition"
            >
              <span className="text-2xl">❓</span>
              <div>
                <p className="font-medium text-gray-900 dark:text-white">Soru Havuzu</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Soru bankası</p>
              </div>
            </Link>
            <Link
              href={`/courses/${id}/rubrics`}
              className="flex items-center space-x-2 p-3 bg-purple-50 dark:bg-purple-900/20 rounded-lg hover:bg-purple-100 dark:hover:bg-purple-900/40 transition"
            >
              <span className="text-2xl">📋</span>
              <div>
                <p className="font-medium text-gray-900 dark:text-white">Rubrikler</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Değerlendirme kriterleri</p>
              </div>
            </Link>
            <Link
              href={`/scorm/upload?courseId=${id}`}
              className="flex items-center space-x-2 p-3 bg-orange-50 dark:bg-orange-900/20 rounded-lg hover:bg-orange-100 dark:hover:bg-orange-900/40 transition"
            >
              <span className="text-2xl">📦</span>
              <div>
                <p className="font-medium text-gray-900 dark:text-white">SCORM</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Paket yükle</p>
              </div>
            </Link>
            <Link
              href={`/h5p/upload?courseId=${id}`}
              className="flex items-center space-x-2 p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition"
            >
              <span className="text-2xl">🧩</span>
              <div>
                <p className="font-medium text-gray-900 dark:text-white">H5P</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">İçerik yükle</p>
              </div>
            </Link>
          </div>
        </div>
      )}

      {/* Modules */}
      <div className="space-y-4">
        {course.modules?.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-500 dark:text-gray-400">{t('noModulesFound')}</p>
          </div>
        ) : (
          course.modules?.map((module: any) => (
            <div key={module.id} className="card">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {module.title}
                </h2>
                {canEdit && (
                  <div className="flex space-x-2">
                    <button
                      onClick={() => {
                        setSelectedModuleId(module.id);
                        setShowContentModal(true);
                      }}
                      className="text-sm text-blue-600 hover:text-blue-700"
                    >
                      + {t('addContent')}
                    </button>
                    <Link
                      href={`/h5p/upload?courseId=${id}&moduleId=${module.id}`}
                      className="text-sm text-emerald-600 hover:text-emerald-700"
                    >
                      + H5P
                    </Link>
                    <button
                      onClick={() => {
                        setSelectedModuleId(module.id);
                        setShowQuizModal(true);
                      }}
                      className="text-sm text-green-600 hover:text-green-700"
                    >
                      + {t('createQuiz')}
                    </button>
                    <button
                      onClick={() => handleDeleteModule(module.id)}
                      className="text-sm text-red-600 hover:text-red-700"
                    >
                      {t('delete')}
                    </button>
                  </div>
                )}
              </div>

              {/* Contents */}
              {module.contents?.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('contents')}
                  </h3>
                  <div className="space-y-2">
                    {module.contents.map((content: any) => (
                      <Link
                        key={content.id}
                        href={`/content/${content.id}?courseId=${id}`}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
                      >
                        <div className="flex items-center space-x-3">
                          <span className="text-lg">
                            {content.type === 'VIDEO' ? '🎬' : '📄'}
                          </span>
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                              {content.title}
                            </p>
                            <p className="text-xs text-gray-500">
                              {content.type === 'VIDEO' ? t('video') : t('pdf')}
                            </p>
                          </div>
                        </div>
                        <span className="text-blue-600 dark:text-blue-400 text-sm">
                          {t('viewDetails')} →
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* H5P */}
              {module.h5pContents?.length > 0 && (
                <div className="mb-4">
                  <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    H5P
                  </h3>
                  <div className="space-y-2">
                    {module.h5pContents.map((h5p: any) => (
                      <Link
                        key={h5p.id}
                        href={`/h5p/${h5p.id}/player`}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
                      >
                        <div className="flex items-center space-x-3">
                          <span className="text-lg">🧩</span>
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                              {h5p.title}
                            </p>
                            <p className="text-xs text-gray-500">
                              {h5p.libraryName} {h5p.majorVersion}.{h5p.minorVersion}
                            </p>
                          </div>
                        </div>
                        <span className="text-blue-600 dark:text-blue-400 text-sm">
                          Open 
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Quizzes */}
              {module.quizzes?.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                    {t('quizzes')}
                  </h3>
                  <div className="space-y-2">
                    {module.quizzes.map((quiz: any) => (
                      <div
                        key={quiz.id}
                        className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg"
                      >
                        <div className="flex items-center space-x-3">
                          <span className="text-lg">📝</span>
                          <div>
                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                              {quiz.title}
                            </p>
                            <p className="text-xs text-gray-500">
                              {quiz.durationMinutes} dk
                              {quiz.sebRequired && ' • SEB Gerekli'}
                            </p>
                          </div>
                        </div>
                        <div className="flex space-x-2">
                          {canEdit && (
                            <>
                              <Link
                                href={`/quizzes/${quiz.id}/edit`}
                                className="text-blue-600 hover:text-blue-700 text-sm"
                              >
                                {t('edit')}
                              </Link>
                              <Link
                                href={`/quizzes/${quiz.id}/results`}
                                className="text-green-600 hover:text-green-700 text-sm"
                              >
                                {t('results')}
                              </Link>
                            </>
                          )}
                          {isStudent && (
                            <Link
                              href={`/quizzes/${quiz.id}/attempt`}
                              className="btn btn-primary text-sm py-1"
                            >
                              {t('startQuiz')}
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Create Module Modal */}
      <Modal
        isOpen={showModuleModal}
        onClose={() => setShowModuleModal(false)}
        title={t('createModule')}
      >
        <form onSubmit={handleCreateModule} className="space-y-4">
          <div>
            <label className="label">{t('moduleTitle')}</label>
            <input
              type="text"
              value={newModule.title}
              onChange={(e) => setNewModule({ ...newModule, title: e.target.value })}
              className="input"
              required
            />
          </div>
          <div className="flex justify-end space-x-3">
            <button type="button" onClick={() => setShowModuleModal(false)} className="btn btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('create')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Content Modal */}
      <Modal
        isOpen={showContentModal}
        onClose={() => setShowContentModal(false)}
        title={t('addContent')}
      >
        <form onSubmit={handleCreateContent} className="space-y-4">
          <div>
            <label className="label">{t('contentTitle')}</label>
            <input
              type="text"
              value={newContent.title}
              onChange={(e) => setNewContent({ ...newContent, title: e.target.value })}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">{t('contentType')}</label>
            <select
              value={newContent.type}
              onChange={(e) => setNewContent({ ...newContent, type: e.target.value })}
              className="input"
            >
              <option value="VIDEO">{t('video')}</option>
              <option value="PDF">{t('pdf')}</option>
            </select>
          </div>
          {newContent.type === 'VIDEO' && (
            <div>
              <label className="label">{t('videoUrl')}</label>
              <input
                type="url"
                value={newContent.url}
                onChange={(e) => setNewContent({ ...newContent, url: e.target.value })}
                className="input"
                placeholder="https://youtube.com/..."
              />
            </div>
          )}
          {newContent.type === 'PDF' && (
            <div>
              <label className="label">{t('uploadPdf')}</label>
              <input
                type="file"
                accept=".pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="input"
              />
            </div>
          )}
          <div className="flex justify-end space-x-3">
            <button type="button" onClick={() => setShowContentModal(false)} className="btn btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('create')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Quiz Modal */}
      <Modal
        isOpen={showQuizModal}
        onClose={() => setShowQuizModal(false)}
        title={t('createQuiz')}
      >
        <form onSubmit={handleCreateQuiz} className="space-y-4">
          <div>
            <label className="label">{t('quizTitle')}</label>
            <input
              type="text"
              value={newQuiz.title}
              onChange={(e) => setNewQuiz({ ...newQuiz, title: e.target.value })}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">{t('duration')}</label>
            <input
              type="number"
              value={newQuiz.durationMinutes}
              onChange={(e) => setNewQuiz({ ...newQuiz, durationMinutes: parseInt(e.target.value) })}
              className="input"
              min={1}
              required
            />
          </div>
          <div className="flex items-center">
            <input
              type="checkbox"
              id="sebRequired"
              checked={newQuiz.sebRequired}
              onChange={(e) => setNewQuiz({ ...newQuiz, sebRequired: e.target.checked })}
              className="mr-2"
            />
            <label htmlFor="sebRequired" className="text-sm text-gray-700 dark:text-gray-300">
              {t('sebRequired')}
            </label>
          </div>
          <div className="flex justify-end space-x-3">
            <button type="button" onClick={() => setShowQuizModal(false)} className="btn btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('create')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
