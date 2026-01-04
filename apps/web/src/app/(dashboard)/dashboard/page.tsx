'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function DashboardPage() {
  const { user, isAdmin, isInstructor, isStudent } = useAuth();
  const { t } = useLocale();
  const [stats, setStats] = useState<any>(null);
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const { courses } = await api.getCourses();
      setCourses(courses.slice(0, 5));

      if (isAdmin) {
        const { users } = await api.getUsers();
        setStats({
          totalCourses: courses.length,
          totalUsers: users.length,
          instructors: users.filter((u: any) => u.role === 'INSTRUCTOR').length,
          students: users.filter((u: any) => u.role === 'STUDENT').length,
        });
      } else if (isInstructor) {
        setStats({
          myCourses: courses.length,
          totalEnrollments: courses.reduce((sum: number, c: any) => sum + (c._count?.enrollments || 0), 0),
        });
      } else {
        const { attempts } = await api.getMyAttempts();
        setStats({
          enrolledCourses: courses.length,
          completedQuizzes: attempts.filter((a: any) => a.submittedAt).length,
        });
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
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
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          {t('dashboard')}
        </h1>
        <p className="text-gray-600 dark:text-gray-400">
          Merhaba, {user?.name}!
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {isAdmin && stats && (
          <>
            <StatCard title="Toplam Ders" value={stats.totalCourses} color="blue" />
            <StatCard title="Toplam Kullanici" value={stats.totalUsers} color="green" />
            <StatCard title="Egitmenler" value={stats.instructors} color="purple" />
            <StatCard title="Ogrenciler" value={stats.students} color="orange" />
          </>
        )}
        {isInstructor && stats && (
          <>
            <StatCard title="Derslerim" value={stats.myCourses} color="blue" />
            <StatCard title="Toplam Kayit" value={stats.totalEnrollments} color="green" />
          </>
        )}
        {isStudent && stats && (
          <>
            <StatCard title="Kayitli Dersler" value={stats.enrolledCourses} color="blue" />
            <StatCard title="Tamamlanan Quizler" value={stats.completedQuizzes} color="green" />
          </>
        )}
      </div>

      {/* Recent Courses */}
      <div className="card">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
            {isStudent ? t('enrolledCourses') : t('myCourses')}
          </h2>
          <Link href="/courses" className="text-blue-600 hover:text-blue-700 text-sm">
            Tümünü Gör →
          </Link>
        </div>

        {courses.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-8">
            {t('noCoursesFound')}
          </p>
        ) : (
          <div className="space-y-3">
            {courses.map((course) => (
              <Link
                key={course.id}
                href={`/courses/${course.id}`}
                className="block p-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition"
              >
                <h3 className="font-medium text-gray-900 dark:text-white">
                  {course.title}
                </h3>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  {course._count?.modules || 0} modül • {course._count?.enrollments || 0} öğrenci
                </p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  color,
}: {
  title: string;
  value: number;
  color: 'blue' | 'green' | 'purple' | 'orange';
}) {
  const colors = {
    blue: 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400',
    green: 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400',
    purple: 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400',
    orange: 'bg-orange-100 dark:bg-orange-900/30 text-orange-600 dark:text-orange-400',
  };

  return (
    <div className="card">
      <div className={`inline-flex p-3 rounded-lg ${colors[color]} mb-3`}>
        <span className="text-2xl font-bold">{value}</span>
      </div>
      <p className="text-gray-600 dark:text-gray-400 text-sm">{title}</p>
    </div>
  );
}
