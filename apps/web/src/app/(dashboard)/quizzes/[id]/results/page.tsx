'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';

export default function QuizResultsPage() {
  const { id } = useParams();
  const router = useRouter();
  const { t } = useLocale();

  const [loading, setLoading] = useState(true);
  const [quiz, setQuiz] = useState<any>(null);
  const [attempts, setAttempts] = useState<any[]>([]);

  useEffect(() => {
    loadResults();
  }, [id]);

  const loadResults = async () => {
    try {
      const data = await api.getQuizResults(id as string);
      setQuiz(data.quiz);
      setAttempts(data.attempts);
    } catch (error) {
      console.error('Failed to load results:', error);
      router.push('/courses');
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
    <div className="space-y-6">
      {/* Header */}
      <div>
        <button onClick={() => router.back()} className="text-blue-600 hover:text-blue-700 text-sm mb-2">
          ← {t('back')}
        </button>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          {quiz?.title} - {t('results')}
        </h1>
        <p className="text-gray-600 dark:text-gray-400 mt-1">
          {quiz?.questionCount} soru • Maks {quiz?.maxScore} puan
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card">
          <p className="text-sm text-gray-500">{t('attempts')}</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{attempts.length}</p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Ortalama Puan</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {attempts.length > 0
              ? (attempts.reduce((sum, a) => sum + (a.scoreTotal || 0), 0) / attempts.length).toFixed(1)
              : 0}
          </p>
        </div>
        <div className="card">
          <p className="text-sm text-gray-500">Başarı Oranı</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {attempts.length > 0
              ? (attempts.reduce((sum, a) => sum + parseFloat(a.scorePercentage || 0), 0) / attempts.length).toFixed(1)
              : 0}%
          </p>
        </div>
      </div>

      {/* Attempts Table */}
      <div className="card">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Tüm Denemeler
        </h2>

        {attempts.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-8">
            Henüz deneme yapılmamış
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left border-b dark:border-gray-700">
                  <th className="pb-3 text-sm font-medium text-gray-500">Öğrenci</th>
                  <th className="pb-3 text-sm font-medium text-gray-500">Puan</th>
                  <th className="pb-3 text-sm font-medium text-gray-500">Yüzde</th>
                  <th className="pb-3 text-sm font-medium text-gray-500">Süre</th>
                  <th className="pb-3 text-sm font-medium text-gray-500">Tarih</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-gray-700">
                {attempts.map((attempt) => (
                  <tr key={attempt.id}>
                    <td className="py-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                          {attempt.user.name}
                        </p>
                        <p className="text-xs text-gray-500">{attempt.user.email}</p>
                      </div>
                    </td>
                    <td className="py-3">
                      <span className="text-sm text-gray-900 dark:text-white">
                        {attempt.scoreTotal} / {quiz.maxScore}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className={`text-sm font-medium ${
                        parseFloat(attempt.scorePercentage) >= 70
                          ? 'text-green-600'
                          : parseFloat(attempt.scorePercentage) >= 50
                          ? 'text-yellow-600'
                          : 'text-red-600'
                      }`}>
                        %{attempt.scorePercentage}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="text-sm text-gray-500">
                        {attempt.durationSeconds
                          ? `${Math.floor(attempt.durationSeconds / 60)}:${(attempt.durationSeconds % 60).toString().padStart(2, '0')}`
                          : '-'}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="text-sm text-gray-500">
                        {new Date(attempt.submittedAt).toLocaleString('tr-TR')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
