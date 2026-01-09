'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function CoursesPage() {
  const { isAdmin, isInstructor, isStudent } = useAuth();
  const { t } = useLocale();
  const [courses, setCourses] = useState<any[]>([]);
  const [availableCourses, setAvailableCourses] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);
  const [newCourse, setNewCourse] = useState({ title: '', description: '' });
  const [creating, setCreating] = useState(false);
  const [duplicating, setDuplicating] = useState<string | null>(null);
  const [enrollingMap, setEnrollingMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    loadCourses();
  }, []);

  const loadCourses = async () => {
    try {
      const { courses } = await api.getCourses();
      setCourses(courses);

      if (isStudent) {
        try {
          const { courses: available } = await api.getAvailableCourses();
          setAvailableCourses(available);
        } catch (e) {
          // May fail if not student
        }
      }

      if (isAdmin || isInstructor) {
        try {
          const { templates: tmpl } = await api.getTemplates();
          setTemplates(tmpl);
        } catch (e) {
          // May fail
        }
      }
    } catch (error) {
      console.error('Failed to load courses:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicate = async (courseId: string) => {
    if (duplicating) return;
    setDuplicating(courseId);
    try {
      await api.duplicateCourse(courseId);
      loadCourses();
    } catch (error) {
      console.error('Failed to duplicate course:', error);
    } finally {
      setDuplicating(null);
    }
  };

  const handleCreateFromTemplate = async (templateId: string) => {
    setCreating(true);
    try {
      await api.duplicateCourse(templateId);
      setShowTemplatesModal(false);
      loadCourses();
    } catch (error) {
      console.error('Failed to create from template:', error);
    } finally {
      setCreating(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await api.createCourse(newCourse);
      setShowCreateModal(false);
      setNewCourse({ title: '', description: '' });
      loadCourses();
    } catch (error) {
      console.error('Failed to create course:', error);
    } finally {
      setCreating(false);
    }
  };

  const handleEnroll = async (courseId: string) => {
    setEnrollingMap(prev => ({ ...prev, [courseId]: true }));
    try {
      await api.enrollCourse(courseId);
      // alert(t('enrollSuccess') || 'Successfully enrolled');
      loadCourses();
    } catch (error: any) {
      console.error('Failed to enroll:', error);
      alert(error.message || 'Failed to enroll');
    } finally {
      setEnrollingMap(prev => ({ ...prev, [courseId]: false }));
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          {t('courses')}
        </h1>
        {(isAdmin || isInstructor) && (
          <div className="flex space-x-2">
            {templates.length > 0 && (
              <button
                onClick={() => setShowTemplatesModal(true)}
                className="btn btn-secondary"
              >
                {t('fromTemplate')}
              </button>
            )}
            <button
              onClick={() => setShowCreateModal(true)}
              className="btn btn-primary"
            >
              + {t('createCourse')}
            </button>
          </div>
        )}
      </div>

      {/* My/Enrolled Courses */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          {isStudent ? t('enrolledCourses') : isInstructor ? t('myCourses') : t('allCourses')}
        </h2>

        {courses.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-8">
            {t('noCoursesFound')}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                showDuplicate={isAdmin || isInstructor}
                onDuplicate={() => handleDuplicate(course.id)}
                duplicating={duplicating === course.id}
              />
            ))}
          </div>
        )}
      </div>

      {/* Available Courses for Students */}
      {isStudent && availableCourses.length > 0 && (
        <div className="card">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            {t('availableCourses')}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {availableCourses.map((course) => (
              <div
                key={course.id}
                className="p-4 border dark:border-gray-700 rounded-lg"
              >
                <h3 className="font-medium text-gray-900 dark:text-white">
                  {course.title}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {course.owner?.name} • {course._count?.modules || 0} modül
                </p>
                <button
                  onClick={() => handleEnroll(course.id)}
                  disabled={enrollingMap[course.id]}
                  className="btn btn-primary text-sm mt-3 disabled:opacity-50"
                >
                  {enrollingMap[course.id] ? (t('loading') || 'Loading...') : t('enroll')}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Course Modal */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={t('createCourse')}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="label">{t('courseTitle')}</label>
            <input
              type="text"
              value={newCourse.title}
              onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
              className="input"
              required
            />
          </div>
          <div>
            <label className="label">{t('courseDescription')}</label>
            <textarea
              value={newCourse.description}
              onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
              className="input"
              rows={3}
            />
          </div>
          <div className="flex justify-end space-x-3">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="btn btn-secondary"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              disabled={creating}
              className="btn btn-primary"
            >
              {creating ? t('loading') : t('create')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Templates Modal */}
      <Modal
        isOpen={showTemplatesModal}
        onClose={() => setShowTemplatesModal(false)}
        title={t('selectTemplate')}
      >
        <div className="space-y-3">
          {templates.map((template) => (
            <div
              key={template.id}
              className="p-4 border dark:border-gray-700 rounded-lg hover:border-blue-500 dark:hover:border-blue-500 cursor-pointer transition"
              onClick={() => handleCreateFromTemplate(template.id)}
            >
              <h3 className="font-medium text-gray-900 dark:text-white">
                {template.title}
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {template._count?.modules || 0} modül • {template.owner?.name}
              </p>
            </div>
          ))}
          {templates.length === 0 && (
            <p className="text-gray-500 dark:text-gray-400 text-center py-4">
              {t('noTemplatesFound')}
            </p>
          )}
        </div>
      </Modal>
    </div>
  );
}

function CourseCard({
  course,
  showDuplicate,
  onDuplicate,
  duplicating,
}: {
  course: any;
  showDuplicate?: boolean;
  onDuplicate?: () => void;
  duplicating?: boolean;
}) {
  return (
    <div className="p-4 border dark:border-gray-700 rounded-lg hover:border-blue-500 dark:hover:border-blue-500 transition">
      <Link href={`/courses/${course.id}`}>
        <h3 className="font-medium text-gray-900 dark:text-white">
          {course.title}
          {course.isTemplate && (
            <span className="ml-2 text-xs bg-purple-100 dark:bg-purple-900 text-purple-700 dark:text-purple-300 px-2 py-0.5 rounded">
              Şablon
            </span>
          )}
        </h3>
        {course.description && (
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
            {course.description}
          </p>
        )}
        <div className="flex items-center mt-3 text-sm text-gray-500 dark:text-gray-400">
          <span>{course._count?.modules || 0} modül</span>
          <span className="mx-2">•</span>
          <span>{course._count?.enrollments || 0} öğrenci</span>
        </div>
      </Link>
      {showDuplicate && (
        <button
          onClick={(e) => {
            e.preventDefault();
            onDuplicate?.();
          }}
          disabled={duplicating}
          className="mt-3 text-sm text-blue-600 hover:text-blue-700 disabled:opacity-50"
        >
          {duplicating ? 'Kopyalanıyor...' : 'Kopyala'}
        </button>
      )}
    </div>
  );
}
