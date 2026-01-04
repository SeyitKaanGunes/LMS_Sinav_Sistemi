'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function MyQuizzesPage() {
  const { t, locale } = useLocale();
  const [attempts, setAttempts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAttempts();
  }, []);

  const loadAttempts = async () => {
    try {
      const { attempts } = await api.getMyAttempts();
      setAttempts(attempts);
    } catch (error) {
      console.error('Failed to load attempts:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (dateStr: string) => {
    const localeMap: Record<string, string> = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
    return new Date(dateStr).toLocaleDateString(localeMap[locale] || 'en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
        {t('myQuizzes')}
      </h1>

      {attempts.length === 0 ? (
        <div className="card text-center py-12">
          <p className="text-gray-500 dark:text-gray-400">{t('noAttempts')}</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {attempts.map((attempt) => {
            const percentage = attempt.percentage ? parseFloat(attempt.percentage) : null;
            const isPassed = percentage !== null && percentage >= 70;
            const isCompleted = !!attempt.submittedAt;

            return (
              <div key={attempt.id} className="card">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3">
                      <h3 className="font-semibold text-gray-900 dark:text-white">
                        {attempt.quizTitle}
                      </h3>
                      {isCompleted ? (
                        <span
                          className={`text-xs px-2 py-1 rounded ${
                            isPassed
                              ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400'
                              : 'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400'
                          }`}
                        >
                          {percentage?.toFixed(0)}%
                        </span>
                      ) : (
                        <span className="text-xs px-2 py-1 rounded bg-yellow-100 dark:bg-yellow-900/30 text-yellow-700 dark:text-yellow-400">
                          {t('inProgress')}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                      {attempt.courseTitle}
                    </p>
                    <div className="flex items-center space-x-4 mt-2 text-sm text-gray-500 dark:text-gray-400">
                      <span>
                        {t('score')}: {attempt.scoreTotal || 0} / {attempt.maxScore}
                      </span>
                      <span>•</span>
                      <span>{formatDate(attempt.startedAt)}</span>
                    </div>
                  </div>

                  {isCompleted && (
                    <Link
                      href={`/quizzes/${attempt.quizId}/attempt?review=${attempt.id}`}
                      className="btn btn-secondary text-sm"
                    >
                      {t('viewDetails')}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
