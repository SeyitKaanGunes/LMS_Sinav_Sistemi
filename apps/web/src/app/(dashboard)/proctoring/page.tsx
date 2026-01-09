'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import LoadingSpinner from '@/components/LoadingSpinner';

interface IdentityVerification {
  id: string;
  status: string;
  idDocumentUrl: string;
  faceCaptureUrl: string;
  matchScore: number | null;
  createdAt: string;
  session: {
    id: string;
    trustScore: number;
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
      startedAt: string;
    };
  };
}

interface ProctoringSession {
  id: string;
  trustScore: number;
  flagged: boolean;
  startedAt: string;
  endedAt: string | null;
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
  _count: {
    events: number;
    recordings: number;
  };
}

type TabType = 'identity' | 'sessions' | 'flagged';

export default function ProctoringAdminPage() {
  const router = useRouter();
  const { user, isAdmin, isInstructor } = useAuth();
  const { t } = useLocale();

  const [activeTab, setActiveTab] = useState<TabType>('identity');
  const [loading, setLoading] = useState(true);
  const [verifications, setVerifications] = useState<IdentityVerification[]>([]);
  const [sessions, setSessions] = useState<ProctoringSession[]>([]);
  const [selectedVerification, setSelectedVerification] = useState<IdentityVerification | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      const baseUrl = process.env.NEXT_PUBLIC_API_URL;

      if (activeTab === 'identity') {
        const res = await fetch(`${baseUrl}/proctoring/identity/pending`, { headers });
        if (!res.ok) throw new Error('Failed to fetch verifications');
        const data = await res.json();
        setVerifications(data.verifications || []);
      } else {
        const flagged = activeTab === 'flagged' ? 'true' : '';
        const res = await fetch(`${baseUrl}/proctoring/sessions?flagged=${flagged}`, { headers });
        if (!res.ok) throw new Error('Failed to fetch sessions');
        const data = await res.json();
        setSessions(data.sessions || []);
      }
    } catch (err: any) {
      setError(err.message || 'Veri yuklenemedi');
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    if (!isAdmin && !isInstructor) {
      router.push('/dashboard');
      return;
    }
    fetchData();
  }, [isAdmin, isInstructor, router, fetchData]);

  const handleVerify = async (id: string, status: 'VERIFIED' | 'FAILED') => {
    setVerifyingId(id);
    try {
      const token = localStorage.getItem('accessToken') || localStorage.getItem('token');
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/proctoring/identity/${id}/verify`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) throw new Error('Dogrulama islemi basarisiz');

      // Remove from list
      setVerifications(prev => prev.filter(v => v.id !== id));
      setSelectedVerification(null);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setVerifyingId(null);
    }
  };

  const getTrustScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600 bg-green-100';
    if (score >= 50) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  if (!isAdmin && !isInstructor) {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Gozetim Yonetimi
          </h1>
          <p className="text-gray-500 dark:text-gray-400">
            Kimlik dogrulamalarini ve gozetim oturumlarini yonetin
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => router.push('/proctoring/reports')}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            Raporlar
          </button>
          <button
            onClick={() => router.push('/proctoring/live')}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
          >
            <span className="w-2 h-2 rounded-full bg-white animate-pulse"></span>
            Canli Gozetim
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-gray-700 mb-6">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setActiveTab('identity')}
            className={`py-4 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'identity'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Bekleyen Kimlik Dogrulamalari
            {verifications.length > 0 && (
              <span className="ml-2 bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">
                {verifications.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('sessions')}
            className={`py-4 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'sessions'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Tum Oturumlar
          </button>
          <button
            onClick={() => setActiveTab('flagged')}
            className={`py-4 px-1 border-b-2 font-medium text-sm ${
              activeTab === 'flagged'
                ? 'border-blue-500 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
            }`}
          >
            Isaretli Oturumlar
          </button>
        </nav>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-lg">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : activeTab === 'identity' ? (
        /* Identity Verification List */
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* List */}
          <div className="space-y-4">
            {verifications.length === 0 ? (
              <div className="card text-center py-12">
                <div className="text-4xl mb-4">✅</div>
                <p className="text-gray-500 dark:text-gray-400">
                  Bekleyen kimlik dogrulamasi yok
                </p>
              </div>
            ) : (
              verifications.map((v) => (
                <div
                  key={v.id}
                  onClick={() => setSelectedVerification(v)}
                  className={`card cursor-pointer transition hover:shadow-lg ${
                    selectedVerification?.id === v.id
                      ? 'ring-2 ring-blue-500'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium text-gray-900 dark:text-white">
                        {v.session.user.name}
                      </h3>
                      <p className="text-sm text-gray-500">{v.session.user.email}</p>
                    </div>
                    <span className="px-2 py-1 text-xs font-medium bg-yellow-100 text-yellow-800 rounded">
                      Bekliyor
                    </span>
                  </div>
                  <div className="mt-2 text-sm text-gray-600 dark:text-gray-400">
                    <p>Quiz: {v.session.quiz.title}</p>
                    <p>
                      Tarih: {new Date(v.createdAt).toLocaleString('tr-TR')}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Detail View */}
          {selectedVerification && (
            <div className="card sticky top-4">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">
                Kimlik Dogrulama Detayi
              </h3>

              <div className="space-y-4">
                {/* User Info */}
                <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
                  <h4 className="font-medium text-gray-900 dark:text-white mb-2">
                    Kullanici Bilgileri
                  </h4>
                  <p className="text-sm text-gray-600 dark:text-gray-400">
                    {selectedVerification.session.user.name}
                  </p>
                  <p className="text-sm text-gray-500">
                    {selectedVerification.session.user.email}
                  </p>
                </div>

                {/* Images */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Kimlik Belgesi
                    </h4>
                    <div className="aspect-[3/2] bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                      <img
                        src={`${process.env.NEXT_PUBLIC_API_URL}${selectedVerification.idDocumentUrl}`}
                        alt="ID Document"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                  <div>
                    <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                      Yuz Fotografı
                    </h4>
                    <div className="aspect-[3/2] bg-gray-100 dark:bg-gray-800 rounded-lg overflow-hidden">
                      <img
                        src={`${process.env.NEXT_PUBLIC_API_URL}${selectedVerification.faceCaptureUrl}`}
                        alt="Face Capture"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-3 pt-4 border-t border-gray-200 dark:border-gray-700">
                  <button
                    onClick={() => handleVerify(selectedVerification.id, 'VERIFIED')}
                    disabled={verifyingId === selectedVerification.id}
                    className="flex-1 btn bg-green-600 hover:bg-green-700 text-white"
                  >
                    {verifyingId === selectedVerification.id ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      'Onayla'
                    )}
                  </button>
                  <button
                    onClick={() => handleVerify(selectedVerification.id, 'FAILED')}
                    disabled={verifyingId === selectedVerification.id}
                    className="flex-1 btn bg-red-600 hover:bg-red-700 text-white"
                  >
                    {verifyingId === selectedVerification.id ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      'Reddet'
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sessions List */
        <div className="card overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
            <thead className="bg-gray-50 dark:bg-gray-800">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Ogrenci
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Quiz
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Guven Puani
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Olaylar
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Durum
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Tarih
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Islemler
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                    {activeTab === 'flagged'
                      ? 'Isaretli oturum bulunamadi'
                      : 'Henuz gozetim oturumu yok'
                    }
                  </td>
                </tr>
              ) : (
                sessions.map((session) => (
                  <tr key={session.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900 dark:text-white">
                          {session.user.name}
                        </div>
                        <div className="text-sm text-gray-500">{session.user.email}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-white">
                      {session.quiz.title}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`px-2 py-1 text-sm font-medium rounded ${getTrustScoreColor(session.trustScore)}`}>
                        {session.trustScore}%
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {session._count.events} olay
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {session.flagged ? (
                        <span className="px-2 py-1 text-xs font-medium bg-red-100 text-red-800 rounded">
                          Isaretli
                        </span>
                      ) : session.endedAt ? (
                        <span className="px-2 py-1 text-xs font-medium bg-green-100 text-green-800 rounded">
                          Tamamlandi
                        </span>
                      ) : (
                        <span className="px-2 py-1 text-xs font-medium bg-blue-100 text-blue-800 rounded">
                          Devam Ediyor
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {new Date(session.startedAt).toLocaleDateString('tr-TR')}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      <button
                        onClick={() => router.push(`/proctoring/${session.id}`)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        Detay
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
