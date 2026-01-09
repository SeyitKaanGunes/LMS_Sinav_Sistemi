'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';

interface ProctorEvent {
  type: string;
  severity: number;
  timestamp: string;
  description: string;
  hasScreenshot: boolean;
  screenshotUrl?: string;
}

interface SessionReport {
  session: {
    id: string;
    startedAt: string;
    endedAt: string | null;
    duration: number | null;
    trustScore: number;
    flagged: boolean;
    reviewed: boolean;
    reviewedBy: { name: string; email: string } | null;
    reviewNotes: string | null;
  };
  user: {
    id: string;
    name: string;
    email: string;
  };
  quiz: {
    id: string;
    title: string;
  };
  attempt: {
    id: string;
    submittedAt: string | null;
    scoreTotal: number | null;
  };
  identityVerification: {
    status: string;
    matchScore: number | null;
    manuallyVerified: boolean;
    verifiedAt: string | null;
  } | null;
  recordings: {
    count: number;
    totalSize: number;
    totalDuration: number;
  };
  events: {
    total: number;
    byType: Record<string, number>;
    bySeverity: Record<number, number>;
    timeline: ProctorEvent[];
  };
}

export default function ProctoringDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const { isAdmin, isInstructor } = useAuth();

  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<SessionReport | null>(null);
  const [error, setError] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isAdmin && !isInstructor) {
      router.push('/dashboard');
      return;
    }
    fetchReport();
  }, [id, isAdmin, isInstructor, router]);

  const fetchReport = async () => {
    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/proctoring/sessions/${id}/report`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error('Rapor yuklenemedi');
      const data = await res.json();
      setReport(data.report);
      setReviewNotes(data.report.session.reviewNotes || '');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async (flagged?: boolean) => {
    setSubmitting(true);
    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      const body: any = { reviewNotes };
      if (flagged !== undefined) body.flagged = flagged;

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/proctoring/sessions/${id}/review`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error('Inceleme kaydedilemedi');
      await fetchReport();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const getSeverityColor = (severity: number) => {
    switch (severity) {
      case 0: return 'bg-gray-100 text-gray-800';
      case 1: return 'bg-blue-100 text-blue-800';
      case 2: return 'bg-yellow-100 text-yellow-800';
      case 3: return 'bg-orange-100 text-orange-800';
      case 4: return 'bg-red-100 text-red-800';
      case 5: return 'bg-red-200 text-red-900';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getEventTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      FACE_NOT_DETECTED: 'Yuz Algilanmadi',
      MULTIPLE_FACES: 'Birden Fazla Yuz',
      TAB_SWITCH: 'Sekme Degisikligi',
      WINDOW_BLUR: 'Pencere Odak Kaybi',
      COPY_PASTE_ATTEMPT: 'Kopyala/Yapistir Denemesi',
      RIGHT_CLICK: 'Sag Tik',
      DEVTOOLS_OPEN: 'Gelistirici Araclari',
      SCREEN_SHARE_STOPPED: 'Ekran Paylasimi Durduruldu',
      AUDIO_DETECTED: 'Ses Algilandi',
      PHONE_DETECTED: 'Telefon Algilandi',
      LOOKING_AWAY: 'Baska Yere Bakma',
      IDENTITY_MISMATCH: 'Kimlik Uyusmazligi',
      RECORDING_STARTED: 'Kayit Basladi',
      RECORDING_STOPPED: 'Kayit Durdu',
      RECORDING_ERROR: 'Kayit Hatasi',
    };
    return labels[type] || type;
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}dk ${secs}sn`;
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="card text-center py-12">
        <p className="text-red-600 dark:text-red-400 mb-4">{error || 'Rapor bulunamadi'}</p>
        <button onClick={() => router.back()} className="btn btn-secondary">
          Geri Don
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <button
            onClick={() => router.back()}
            className="text-gray-500 hover:text-gray-700 mb-2 flex items-center gap-1"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Geri
          </button>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Gozetim Raporu
          </h1>
          <p className="text-gray-500">{report.quiz.title}</p>
        </div>
        <div className="flex items-center gap-4">
          <div className={`text-3xl font-bold px-4 py-2 rounded-lg ${
            report.session.trustScore >= 80 ? 'bg-green-100 text-green-700' :
            report.session.trustScore >= 50 ? 'bg-yellow-100 text-yellow-700' :
            'bg-red-100 text-red-700'
          }`}>
            {report.session.trustScore}%
          </div>
          {report.session.flagged && (
            <span className="px-3 py-1 bg-red-600 text-white rounded-full text-sm font-medium">
              Isaretli
            </span>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Student */}
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Ogrenci</h3>
          <p className="font-medium text-gray-900 dark:text-white">{report.user.name}</p>
          <p className="text-sm text-gray-500">{report.user.email}</p>
        </div>

        {/* Duration */}
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Sure</h3>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">
            {report.session.duration ? formatDuration(report.session.duration) : '-'}
          </p>
        </div>

        {/* Events */}
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Toplam Olay</h3>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{report.events.total}</p>
        </div>

        {/* Recordings */}
        <div className="card">
          <h3 className="text-sm font-medium text-gray-500 mb-1">Kayitlar</h3>
          <p className="text-lg font-bold text-gray-900 dark:text-white">
            {report.recordings.count} dosya
          </p>
          <p className="text-sm text-gray-500">{formatBytes(report.recordings.totalSize)}</p>
        </div>
      </div>

      {/* Identity Verification */}
      {report.identityVerification && (
        <div className="card">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
            Kimlik Dogrulama
          </h2>
          <div className="flex items-center gap-4">
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
              report.identityVerification.status === 'VERIFIED' ? 'bg-green-100 text-green-800' :
              report.identityVerification.status === 'FAILED' ? 'bg-red-100 text-red-800' :
              'bg-yellow-100 text-yellow-800'
            }`}>
              {report.identityVerification.status === 'VERIFIED' ? 'Onaylandi' :
               report.identityVerification.status === 'FAILED' ? 'Reddedildi' : 'Bekliyor'}
            </span>
            {report.identityVerification.manuallyVerified && (
              <span className="text-sm text-gray-500">
                (Manuel dogrulama)
              </span>
            )}
            {report.identityVerification.matchScore && (
              <span className="text-sm text-gray-500">
                Eslesme: %{report.identityVerification.matchScore}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Event Summary */}
      <div className="card">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
          Olay Ozeti
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Object.entries(report.events.byType).map(([type, count]) => (
            <div key={type} className="bg-gray-50 dark:bg-gray-800 rounded-lg p-3">
              <p className="text-sm text-gray-500">{getEventTypeLabel(type)}</p>
              <p className="text-xl font-bold text-gray-900 dark:text-white">{count}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Event Timeline */}
      <div className="card">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
          Olay Zaman Cizelgesi
        </h2>
        <div className="space-y-3 max-h-96 overflow-y-auto">
          {report.events.timeline.length === 0 ? (
            <p className="text-gray-500 text-center py-4">Olay bulunamadi</p>
          ) : (
            report.events.timeline.map((event, index) => (
              <div
                key={index}
                className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-lg"
              >
                <span className={`px-2 py-0.5 text-xs font-medium rounded ${getSeverityColor(event.severity)}`}>
                  {event.severity}
                </span>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900 dark:text-white">
                      {getEventTypeLabel(event.type)}
                    </span>
                    <span className="text-sm text-gray-500">
                      {new Date(event.timestamp).toLocaleTimeString('tr-TR')}
                    </span>
                  </div>
                  {event.description && (
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                      {event.description}
                    </p>
                  )}
                </div>
                {event.hasScreenshot && (
                  <span className="text-xs text-blue-600">Ekran goruntusu var</span>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Review Section */}
      <div className="card">
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
          Inceleme
        </h2>

        {report.session.reviewed && report.session.reviewedBy && (
          <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
            <p className="text-sm text-blue-700 dark:text-blue-300">
              <span className="font-medium">{report.session.reviewedBy.name}</span> tarafindan incelendi
            </p>
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Inceleme Notlari
            </label>
            <textarea
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              rows={4}
              className="input"
              placeholder="Inceleme notlarinizi yazin..."
            />
          </div>

          <div className="flex gap-3">
            <button
              onClick={() => handleReview()}
              disabled={submitting}
              className="btn btn-primary"
            >
              {submitting ? <LoadingSpinner size="sm" /> : 'Kaydet'}
            </button>
            {!report.session.flagged ? (
              <button
                onClick={() => handleReview(true)}
                disabled={submitting}
                className="btn bg-red-600 hover:bg-red-700 text-white"
              >
                Isaretle
              </button>
            ) : (
              <button
                onClick={() => handleReview(false)}
                disabled={submitting}
                className="btn bg-green-600 hover:bg-green-700 text-white"
              >
                Isareti Kaldir
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
