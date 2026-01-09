'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';

interface ReportStats {
  totalSessions: number;
  averageTrustScore: number;
  totalEvents: number;
  flaggedSessions: number;
  completedSessions: number;
  activeSessionsCount: number;
}

interface QuizStats {
  quizId: string;
  quizTitle: string;
  totalAttempts: number;
  averageTrustScore: number;
  flaggedCount: number;
  eventCount: number;
}

interface EventTypeStats {
  type: string;
  count: number;
  percentage: number;
}

interface TrustScoreDistribution {
  range: string;
  count: number;
  percentage: number;
}

interface SessionReport {
  id: string;
  trustScore: number;
  flagged: boolean;
  startedAt: string;
  endedAt: string | null;
  eventCount: number;
  user: {
    name: string;
    email: string;
  };
  quiz: {
    title: string;
  };
}

export default function ProctoringReportsPage() {
  const router = useRouter();
  const { isAdmin, isInstructor } = useAuth();

  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<ReportStats | null>(null);
  const [quizStats, setQuizStats] = useState<QuizStats[]>([]);
  const [eventTypeStats, setEventTypeStats] = useState<EventTypeStats[]>([]);
  const [trustDistribution, setTrustDistribution] = useState<TrustScoreDistribution[]>([]);
  const [recentSessions, setRecentSessions] = useState<SessionReport[]>([]);
  const [dateRange, setDateRange] = useState<'week' | 'month' | 'all'>('month');
  const [selectedQuiz, setSelectedQuiz] = useState<string>('');
  const [error, setError] = useState('');

  const fetchReports = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      const baseUrl = process.env.NEXT_PUBLIC_API_URL;
      const params = new URLSearchParams();
      params.append('dateRange', dateRange);
      if (selectedQuiz) params.append('quizId', selectedQuiz);

      const res = await fetch(`${baseUrl}/proctoring/reports?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Rapor verileri yuklenemedi');

      const data = await res.json();
      setStats(data.stats);
      setQuizStats(data.quizStats || []);
      setEventTypeStats(data.eventTypeStats || []);
      setTrustDistribution(data.trustDistribution || []);
      setRecentSessions(data.recentSessions || []);
    } catch (err: any) {
      setError(err.message || 'Bir hata olustu');
    } finally {
      setLoading(false);
    }
  }, [dateRange, selectedQuiz]);

  useEffect(() => {
    if (!isAdmin && !isInstructor) {
      router.push('/dashboard');
      return;
    }
    fetchReports();
  }, [isAdmin, isInstructor, router, fetchReports]);

  const exportToCSV = async () => {
    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      const baseUrl = process.env.NEXT_PUBLIC_API_URL;
      const params = new URLSearchParams();
      params.append('dateRange', dateRange);
      if (selectedQuiz) params.append('quizId', selectedQuiz);
      params.append('format', 'csv');

      const res = await fetch(`${baseUrl}/proctoring/reports/export?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Rapor indirilemedi');

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `proctoring-report-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const getTrustScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 50) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getTrustBarColor = (score: number) => {
    if (score >= 80) return 'bg-green-500';
    if (score >= 50) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  const getEventTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      FACE_NOT_DETECTED: 'Yuz Tespit Edilmedi',
      MULTIPLE_FACES: 'Birden Fazla Yuz',
      TAB_SWITCH: 'Sekme Degisimi',
      WINDOW_BLUR: 'Pencere Kaybı',
      COPY_PASTE_ATTEMPT: 'Kopyala/Yapistir',
      RIGHT_CLICK: 'Sag Tik',
      DEVTOOLS_OPEN: 'Gelistirici Araclari',
      SCREEN_SHARE_STOPPED: 'Ekran Paylasimi Durdu',
      AUDIO_DETECTED: 'Ses Tespit Edildi',
      PHONE_DETECTED: 'Telefon Tespit Edildi',
      LOOKING_AWAY: 'Baska Yere Bakma',
      IDENTITY_MISMATCH: 'Kimlik Uyusmazligi',
    };
    return labels[type] || type;
  };

  if (!isAdmin && !isInstructor) {
    return null;
  }

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Gozetim Raporlari
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Detayli gozetim istatistikleri ve analizler
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => router.push('/proctoring')}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300"
          >
            Geri
          </button>
          <button
            onClick={exportToCSV}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            CSV Indir
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div className="flex flex-wrap gap-4 items-center">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Tarih Araligi
            </label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as any)}
              className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800"
            >
              <option value="week">Son 7 Gun</option>
              <option value="month">Son 30 Gun</option>
              <option value="all">Tum Zamanlar</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
              Quiz Filtresi
            </label>
            <select
              value={selectedQuiz}
              onChange={(e) => setSelectedQuiz(e.target.value)}
              className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800"
            >
              <option value="">Tum Quizler</option>
              {quizStats.map((q) => (
                <option key={q.quizId} value={q.quizId}>
                  {q.quizTitle}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 text-red-600 rounded-lg">
          {error}
        </div>
      )}

      {/* Summary Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
          <div className="card text-center">
            <div className="text-3xl font-bold text-blue-600">{stats.totalSessions}</div>
            <div className="text-sm text-gray-500">Toplam Oturum</div>
          </div>
          <div className="card text-center">
            <div className={`text-3xl font-bold ${getTrustScoreColor(stats.averageTrustScore)}`}>
              {stats.averageTrustScore.toFixed(1)}%
            </div>
            <div className="text-sm text-gray-500">Ort. Guven Puani</div>
          </div>
          <div className="card text-center">
            <div className="text-3xl font-bold text-purple-600">{stats.totalEvents}</div>
            <div className="text-sm text-gray-500">Toplam Olay</div>
          </div>
          <div className="card text-center">
            <div className="text-3xl font-bold text-red-600">{stats.flaggedSessions}</div>
            <div className="text-sm text-gray-500">Isaretli Oturum</div>
          </div>
          <div className="card text-center">
            <div className="text-3xl font-bold text-green-600">{stats.completedSessions}</div>
            <div className="text-sm text-gray-500">Tamamlanan</div>
          </div>
          <div className="card text-center">
            <div className="text-3xl font-bold text-orange-600">{stats.activeSessionsCount}</div>
            <div className="text-sm text-gray-500">Aktif Oturum</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Trust Score Distribution */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
            Guven Puani Dagilimi
          </h3>
          <div className="space-y-3">
            {trustDistribution.map((item) => (
              <div key={item.range}>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-gray-600 dark:text-gray-400">{item.range}</span>
                  <span className="text-gray-900 dark:text-white font-medium">
                    {item.count} ({item.percentage.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className={`h-full ${
                      item.range.includes('90') || item.range.includes('80')
                        ? 'bg-green-500'
                        : item.range.includes('70') || item.range.includes('60')
                        ? 'bg-yellow-500'
                        : 'bg-red-500'
                    }`}
                    style={{ width: `${item.percentage}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Event Type Breakdown */}
        <div className="card">
          <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
            Olay Turu Dagilimi
          </h3>
          {eventTypeStats.length === 0 ? (
            <p className="text-center text-gray-500 py-8">Henuz olay kaydedilmedi</p>
          ) : (
            <div className="space-y-3">
              {eventTypeStats.slice(0, 8).map((item) => (
                <div key={item.type}>
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-gray-600 dark:text-gray-400">
                      {getEventTypeLabel(item.type)}
                    </span>
                    <span className="text-gray-900 dark:text-white font-medium">
                      {item.count} ({item.percentage.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500"
                      style={{ width: `${item.percentage}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Quiz Performance Table */}
      <div className="card mb-6">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
          Quiz Bazinda Istatistikler
        </h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Quiz
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Oturum Sayisi
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Ort. Guven Puani
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Isaretli
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Toplam Olay
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {quizStats.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-500">
                    Henuz quiz verisi yok
                  </td>
                </tr>
              ) : (
                quizStats.map((quiz) => (
                  <tr key={quiz.quizId} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-white">
                      {quiz.quizTitle}
                    </td>
                    <td className="px-4 py-3 text-sm text-center text-gray-600 dark:text-gray-400">
                      {quiz.totalAttempts}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <div className="w-16 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                          <div
                            className={`h-full ${getTrustBarColor(quiz.averageTrustScore)}`}
                            style={{ width: `${quiz.averageTrustScore}%` }}
                          ></div>
                        </div>
                        <span className={`text-sm font-medium ${getTrustScoreColor(quiz.averageTrustScore)}`}>
                          {quiz.averageTrustScore.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-center">
                      {quiz.flaggedCount > 0 ? (
                        <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs">
                          {quiz.flaggedCount}
                        </span>
                      ) : (
                        <span className="text-gray-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-center text-gray-600 dark:text-gray-400">
                      {quiz.eventCount}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Sessions */}
      <div className="card">
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
          Son Oturumlar
        </h3>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Ogrenci
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                  Quiz
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Guven Puani
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Olaylar
                </th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">
                  Durum
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">
                  Tarih
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
              {recentSessions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    Henuz oturum yok
                  </td>
                </tr>
              ) : (
                recentSessions.map((session) => (
                  <tr
                    key={session.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800 cursor-pointer"
                    onClick={() => router.push(`/proctoring/${session.id}`)}
                  >
                    <td className="px-4 py-3">
                      <div className="text-sm font-medium text-gray-900 dark:text-white">
                        {session.user.name}
                      </div>
                      <div className="text-xs text-gray-500">{session.user.email}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600 dark:text-gray-400">
                      {session.quiz.title}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2 py-1 text-sm font-medium rounded ${
                          session.trustScore >= 80
                            ? 'bg-green-100 text-green-700'
                            : session.trustScore >= 50
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {session.trustScore}%
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-center text-gray-600 dark:text-gray-400">
                      {session.eventCount}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {session.flagged ? (
                        <span className="px-2 py-1 bg-red-100 text-red-700 rounded text-xs">
                          Isaretli
                        </span>
                      ) : session.endedAt ? (
                        <span className="px-2 py-1 bg-green-100 text-green-700 rounded text-xs">
                          Tamamlandi
                        </span>
                      ) : (
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs">
                          Devam Ediyor
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-500">
                      {new Date(session.startedAt).toLocaleString('tr-TR')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
