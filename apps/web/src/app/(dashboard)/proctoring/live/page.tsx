'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';

interface LiveSession {
  id: string;
  attemptId: string;
  trustScore: number;
  flagged: boolean;
  startedAt: string;
  webcamEnabled: boolean;
  screenShareEnabled: boolean;
  faceDetectionEnabled: boolean;
  user: {
    id: string;
    name: string;
    email: string;
  };
  quiz: {
    id: string;
    title: string;
  };
  _count: {
    events: number;
  };
  recentEvents?: {
    type: string;
    timestamp: string;
  }[];
}

interface LiveEvent {
  sessionId: string;
  type: string;
  severity: number;
  description: string;
  timestamp: string;
  userName: string;
  quizTitle: string;
}

export default function LiveProctoringPage() {
  const router = useRouter();
  const { isAdmin, isInstructor } = useAuth();

  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [recentEvents, setRecentEvents] = useState<LiveEvent[]>([]);
  const [selectedSession, setSelectedSession] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const refreshIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch active sessions
  const fetchSessions = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/proctoring/sessions?active=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Oturumlar yuklenemedi');
      const data = await res.json();

      // Filter only active sessions (not ended)
      const activeSessions = (data.sessions || []).filter(
        (s: any) => !s.endedAt
      );

      setSessions(activeSessions);
    } catch (err: any) {
      console.error('Fetch sessions error:', err);
    }
  }, []);

  // Fetch recent events
  const fetchRecentEvents = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/proctoring/events/recent`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        setRecentEvents(data.events || []);
      }
    } catch (err: any) {
      console.error('Fetch events error:', err);
    }
  }, []);

  // Initial load
  useEffect(() => {
    if (!isAdmin && !isInstructor) {
      router.push('/dashboard');
      return;
    }

    const loadData = async () => {
      setLoading(true);
      await Promise.all([fetchSessions(), fetchRecentEvents()]);
      setLoading(false);
    };

    loadData();
  }, [isAdmin, isInstructor, router, fetchSessions, fetchRecentEvents]);

  // Auto refresh
  useEffect(() => {
    if (autoRefresh) {
      refreshIntervalRef.current = setInterval(() => {
        fetchSessions();
        fetchRecentEvents();
      }, 5000); // Refresh every 5 seconds
    }

    return () => {
      if (refreshIntervalRef.current) {
        clearInterval(refreshIntervalRef.current);
      }
    };
  }, [autoRefresh, fetchSessions, fetchRecentEvents]);

  const getTrustScoreColor = (score: number) => {
    if (score >= 80) return 'bg-green-500';
    if (score >= 50) return 'bg-yellow-500';
    return 'bg-red-500';
  };

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'FACE_NOT_DETECTED':
        return '👤';
      case 'MULTIPLE_FACES':
        return '👥';
      case 'TAB_SWITCH':
        return '🔄';
      case 'DEVTOOLS_OPEN':
        return '🔧';
      case 'COPY_PASTE_ATTEMPT':
        return '📋';
      case 'IDENTITY_MISMATCH':
        return '⚠️';
      case 'SCREEN_SHARE_STOPPED':
        return '🖥️';
      default:
        return '📌';
    }
  };

  const getSeverityColor = (severity: number) => {
    if (severity >= 4) return 'border-red-500 bg-red-50 dark:bg-red-900/20';
    if (severity >= 3) return 'border-orange-500 bg-orange-50 dark:bg-orange-900/20';
    if (severity >= 2) return 'border-yellow-500 bg-yellow-50 dark:bg-yellow-900/20';
    return 'border-gray-300 bg-gray-50 dark:bg-gray-800';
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
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Canli Gozetim
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            {sessions.length} aktif sinav oturumu
          </p>
        </div>
        <div className="flex items-center gap-4">
          {/* Live indicator */}
          <div className="flex items-center gap-2">
            <span className={`w-3 h-3 rounded-full ${autoRefresh ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`}></span>
            <span className="text-sm text-gray-600 dark:text-gray-400">
              {autoRefresh ? 'Canli' : 'Durduruldu'}
            </span>
          </div>
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              autoRefresh
                ? 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {autoRefresh ? 'Durdur' : 'Basla'}
          </button>
          <button
            onClick={() => router.push('/proctoring')}
            className="px-4 py-2 bg-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-300"
          >
            Tum Oturumlar
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 text-red-600 rounded-lg">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Sessions Grid */}
        <div className="lg:col-span-2">
          <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
            Aktif Oturumlar
          </h2>

          {sessions.length === 0 ? (
            <div className="card text-center py-12">
              <div className="text-4xl mb-4">📹</div>
              <p className="text-gray-500 dark:text-gray-400">
                Su anda aktif sinav oturumu yok
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sessions.map((session) => (
                <div
                  key={session.id}
                  onClick={() => setSelectedSession(session.id === selectedSession ? null : session.id)}
                  className={`card cursor-pointer transition hover:shadow-lg ${
                    selectedSession === session.id ? 'ring-2 ring-blue-500' : ''
                  } ${session.flagged ? 'border-red-500 border-2' : ''}`}
                >
                  {/* Session Header */}
                  <div className="flex items-start justify-between mb-3">
                    <div className="flex items-center gap-3">
                      {/* Trust Score Badge */}
                      <div
                        className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold ${getTrustScoreColor(
                          session.trustScore
                        )}`}
                      >
                        {Math.round(session.trustScore)}
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-900 dark:text-white">
                          {session.user.name}
                        </h3>
                        <p className="text-sm text-gray-500">{session.quiz.title}</p>
                      </div>
                    </div>
                    {session.flagged && (
                      <span className="px-2 py-1 bg-red-600 text-white text-xs rounded-full">
                        Isaretli
                      </span>
                    )}
                  </div>

                  {/* Session Stats */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs mb-3">
                    <div className="bg-gray-100 dark:bg-gray-800 rounded p-2">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {session._count.events}
                      </div>
                      <div className="text-gray-500">Olay</div>
                    </div>
                    <div className="bg-gray-100 dark:bg-gray-800 rounded p-2">
                      <div className="font-medium text-gray-900 dark:text-white">
                        {Math.floor(
                          (Date.now() - new Date(session.startedAt).getTime()) / 60000
                        )}dk
                      </div>
                      <div className="text-gray-500">Sure</div>
                    </div>
                    <div className="bg-gray-100 dark:bg-gray-800 rounded p-2">
                      <div className="flex justify-center gap-1">
                        {session.webcamEnabled && <span>📷</span>}
                        {session.screenShareEnabled && <span>🖥️</span>}
                        {session.faceDetectionEnabled && <span>👤</span>}
                      </div>
                      <div className="text-gray-500">Mod</div>
                    </div>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex gap-2">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        router.push(`/proctoring/${session.id}`);
                      }}
                      className="flex-1 px-3 py-1.5 bg-blue-600 text-white text-xs rounded hover:bg-blue-700"
                    >
                      Detay
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        // Flag/unflag session
                      }}
                      className={`px-3 py-1.5 text-xs rounded ${
                        session.flagged
                          ? 'bg-green-600 text-white hover:bg-green-700'
                          : 'bg-red-600 text-white hover:bg-red-700'
                      }`}
                    >
                      {session.flagged ? 'Kaldir' : 'Isaretle'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Events Panel */}
        <div>
          <h2 className="text-lg font-medium text-gray-900 dark:text-white mb-4">
            Son Olaylar
          </h2>

          <div className="card max-h-[600px] overflow-y-auto">
            {recentEvents.length === 0 ? (
              <p className="text-center text-gray-500 py-8">
                Henuz olay yok
              </p>
            ) : (
              <div className="space-y-3">
                {recentEvents.map((event, index) => (
                  <div
                    key={index}
                    className={`p-3 rounded-lg border-l-4 ${getSeverityColor(event.severity)}`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="text-lg">{getEventIcon(event.type)}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-gray-900 dark:text-white text-sm truncate">
                            {event.userName}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(event.timestamp).toLocaleTimeString('tr-TR')}
                          </span>
                        </div>
                        <p className="text-xs text-gray-600 dark:text-gray-400 truncate">
                          {event.quizTitle}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {event.description || event.type.replace(/_/g, ' ')}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="card text-center">
          <div className="text-3xl font-bold text-blue-600">{sessions.length}</div>
          <div className="text-sm text-gray-500">Aktif Oturum</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-bold text-red-600">
            {sessions.filter((s) => s.flagged).length}
          </div>
          <div className="text-sm text-gray-500">Isaretli</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-bold text-yellow-600">
            {sessions.filter((s) => s.trustScore < 80).length}
          </div>
          <div className="text-sm text-gray-500">Dusuk Guven</div>
        </div>
        <div className="card text-center">
          <div className="text-3xl font-bold text-green-600">
            {sessions.reduce((sum, s) => sum + s._count.events, 0)}
          </div>
          <div className="text-sm text-gray-500">Toplam Olay</div>
        </div>
      </div>
    </div>
  );
}
