'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface Quiz {
  id: string;
  title: string;
  maxScore: number;
}

interface QuizScore {
  score: number | null;
  maxScore: number;
  percentage: string | null;
}

interface StudentGrade {
  student: {
    id: string;
    name: string;
    email: string;
  };
  quizScores: Record<string, QuizScore>;
  courseAverage: string | null;
  enrolledAt: string;
}

interface GradebookData {
  course: { id: string; title: string };
  quizzes: Quiz[];
  gradebook: StudentGrade[];
  quizAverages: Record<string, { average: string | null; attempted: number; total: number }>;
}

export default function GradebookPage() {
  const params = useParams() as { id: string };
  const courseId = params?.id;
  const { t } = useLocale();

  const [data, setData] = useState<GradebookData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!courseId) return;
    fetchGradebook();
  }, [courseId]);

  const fetchGradebook = async () => {
    try {
      if (!courseId) return;
      const token = api.getToken();
      if (!token) throw new Error('Not authenticated');

      const res = await fetch(`${API_URL}/courses/${courseId}/gradebook`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to fetch gradebook');

      const result = await res.json();
      setData(result);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const downloadCSV = async () => {
    try {
      if (!courseId) return;
      const token = api.getToken();
      if (!token) throw new Error('Not authenticated');

      const res = await fetch(`${API_URL}/courses/${courseId}/gradebook.csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Failed to download CSV');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gradebook-${courseId}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 rounded-lg">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const filteredGradebook = data.gradebook.filter(g =>
    g.student.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    g.student.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold dark:text-white">Not Defteri</h1>
          <p className="text-gray-600 dark:text-gray-400">{data.course.title}</p>
        </div>
        <button
          onClick={downloadCSV}
          className="btn btn-primary flex items-center space-x-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
          </svg>
          <span>CSV İndir</span>
        </button>
      </div>

      {/* Search */}
      <div>
        <input
          type="text"
          placeholder="Öğrenci ara..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="input max-w-sm"
        />
      </div>

      {/* Gradebook Table */}
      <div className="card overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
          <thead className="bg-gray-50 dark:bg-gray-700">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider sticky left-0 bg-gray-50 dark:bg-gray-700">
                Öğrenci
              </th>
              {data.quizzes.map(quiz => (
                <th key={quiz.id} className="px-4 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                  <div>{quiz.title}</div>
                  <div className="text-gray-400 font-normal">({quiz.maxScore} puan)</div>
                </th>
              ))}
              <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                Ortalama
              </th>
            </tr>
          </thead>
          <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
            {filteredGradebook.map((row) => (
              <tr key={row.student.id} className="hover:bg-gray-50 dark:hover:bg-gray-700">
                <td className="px-4 py-3 whitespace-nowrap sticky left-0 bg-white dark:bg-gray-800">
                  <div className="text-sm font-medium text-gray-900 dark:text-white">{row.student.name}</div>
                  <div className="text-xs text-gray-500">{row.student.email}</div>
                </td>
                {data.quizzes.map(quiz => {
                  const score = row.quizScores[quiz.id];
                  return (
                    <td key={quiz.id} className="px-4 py-3 whitespace-nowrap text-center">
                      {score?.score !== null ? (
                        <div>
                          <span className={`text-sm font-medium ${
                            parseFloat(score.percentage || '0') >= 70
                              ? 'text-green-600 dark:text-green-400'
                              : parseFloat(score.percentage || '0') >= 50
                              ? 'text-yellow-600 dark:text-yellow-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}>
                            {score.score}/{score.maxScore}
                          </span>
                          <span className="text-xs text-gray-500 ml-1">
                            ({score.percentage}%)
                          </span>
                        </div>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                  );
                })}
                <td className="px-4 py-3 whitespace-nowrap text-center">
                  {row.courseAverage ? (
                    <span className={`text-sm font-bold ${
                      parseFloat(row.courseAverage) >= 70
                        ? 'text-green-600 dark:text-green-400'
                        : parseFloat(row.courseAverage) >= 50
                        ? 'text-yellow-600 dark:text-yellow-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}>
                      {row.courseAverage}%
                    </span>
                  ) : (
                    <span className="text-gray-400">-</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          {/* Quiz Averages Footer */}
          <tfoot className="bg-gray-100 dark:bg-gray-700">
            <tr>
              <td className="px-4 py-3 text-sm font-medium text-gray-700 dark:text-gray-300 sticky left-0 bg-gray-100 dark:bg-gray-700">
                Quiz Ortalamaları
              </td>
              {data.quizzes.map(quiz => {
                const avg = data.quizAverages[quiz.id];
                return (
                  <td key={quiz.id} className="px-4 py-3 text-center">
                    {avg?.average ? (
                      <div>
                        <span className="text-sm font-medium dark:text-white">{avg.average}</span>
                        <span className="text-xs text-gray-500 block">
                          ({avg.attempted}/{avg.total} tamamladı)
                        </span>
                      </div>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                );
              })}
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {filteredGradebook.length === 0 && (
        <div className="text-center py-8 text-gray-500">
          Kayıtlı öğrenci bulunamadı.
        </div>
      )}
    </div>
  );
}
