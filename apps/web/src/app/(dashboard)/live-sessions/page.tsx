'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

interface LiveSession {
    id: string;
    title: string;
    description?: string;
    startTime: string;
    status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
    host: {
        id: string;
        name: string;
    };
    course?: {
        id: string;
        title: string;
    };
    _count: {
        participants: number;
    };
}

export default function LiveSessionsPage() {
    const router = useRouter();
    const [sessions, setSessions] = useState<LiveSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<'ALL' | 'LIVE' | 'SCHEDULED'>('ALL');

    useEffect(() => {
        loadSessions();
    }, [filter]);

    const loadSessions = async () => {
        try {
            setLoading(true);
            const params: any = {};
            if (filter !== 'ALL') {
                params.status = filter;
            }
            const response = await api.request<{ sessions: LiveSession[] }>('/live-sessions', {
                method: 'GET',
                params,
            });
            setSessions(response.sessions);
        } catch (error: any) {
            console.error('Failed to load sessions:', error);
            alert('Failed to load live sessions');
        } finally {
            setLoading(false);
        }
    };

    const handleJoinSession = async (sessionId: string) => {
        try {
            const response = await api.request<{ joinUrl: string }>(`/live-sessions/${sessionId}/join`, {
                method: 'POST',
            });

            // Open Jitsi in new window
            window.open(response.joinUrl, '_blank');
        } catch (error: any) {
            alert('Failed to join session: ' + error.message);
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'LIVE':
                return 'bg-green-100 text-green-800';
            case 'SCHEDULED':
                return 'bg-blue-100 text-blue-800';
            case 'ENDED':
                return 'bg-gray-100 text-gray-800';
            default:
                return 'bg-gray-100 text-gray-800';
        }
    };

    return (
        <div className="container mx-auto px-4 py-8">
            <div className="flex justify-between items-center mb-8">
                <h1 className="text-3xl font-bold">Live Sessions</h1>
                <button
                    onClick={() => router.push('/live-sessions/new')}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                    + Create Live Session
                </button>
            </div>

            {/* Filter Tabs */}
            <div className="flex gap-4 mb-6 border-b">
                <button
                    onClick={() => setFilter('ALL')}
                    className={`pb-2 px-4 ${filter === 'ALL'
                            ? 'border-b-2 border-blue-600 text-blue-600 font-semibold'
                            : 'text-gray-600'
                        }`}
                >
                    All Sessions
                </button>
                <button
                    onClick={() => setFilter('LIVE')}
                    className={`pb-2 px-4 ${filter === 'LIVE'
                            ? 'border-b-2 border-green-600 text-green-600 font-semibold'
                            : 'text-gray-600'
                        }`}
                >
                    🔴 Live Now
                </button>
                <button
                    onClick={() => setFilter('SCHEDULED')}
                    className={`pb-2 px-4 ${filter === 'SCHEDULED'
                            ? 'border-b-2 border-blue-600 text-blue-600 font-semibold'
                            : 'text-gray-600'
                        }`}
                >
                    📅 Scheduled
                </button>
            </div>

            {/* Sessions List */}
            {loading ? (
                <div className="text-center py-12">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                    <p className="mt-4 text-gray-600">Loading sessions...</p>
                </div>
            ) : sessions.length === 0 ? (
                <div className="text-center py-12 bg-gray-50 rounded-lg">
                    <p className="text-gray-600">No live sessions found</p>
                    <button
                        onClick={() => router.push('/live-sessions/new')}
                        className="mt-4 text-blue-600 hover:underline"
                    >
                        Create your first live session
                    </button>
                </div>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {sessions.map((session) => (
                        <div
                            key={session.id}
                            className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow"
                        >
                            {/* Status Badge */}
                            <div className="flex justify-between items-start mb-3">
                                <span
                                    className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(
                                        session.status
                                    )}`}
                                >
                                    {session.status}
                                </span>
                                {session.status === 'LIVE' && (
                                    <span className="flex items-center text-green-600 text-sm">
                                        <span className="animate-pulse mr-1">●</span>
                                        Live
                                    </span>
                                )}
                            </div>

                            {/* Session Info */}
                            <h3 className="text-lg font-semibold mb-2">{session.title}</h3>
                            {session.description && (
                                <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                                    {session.description}
                                </p>
                            )}

                            {/* Course Tag */}
                            {session.course && (
                                <div className="mb-3">
                                    <span className="inline-block bg-purple-100 text-purple-800 text-xs px-2 py-1 rounded">
                                        {session.course.title}
                                    </span>
                                </div>
                            )}

                            {/* Meta Info */}
                            <div className="text-sm text-gray-500 space-y-1 mb-4">
                                <p>👤 {session.host.name}</p>
                                <p>👥 {session._count.participants} participant(s)</p>
                                <p>
                                    🕐 {new Date(session.startTime).toLocaleString('tr-TR', {
                                        dateStyle: 'short',
                                        timeStyle: 'short',
                                    })}
                                </p>
                            </div>

                            {/* Actions */}
                            <div className="flex gap-2">
                                {session.status === 'LIVE' || session.status === 'SCHEDULED' ? (
                                    <button
                                        onClick={() => handleJoinSession(session.id)}
                                        className="flex-1 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 font-semibold"
                                    >
                                        Join Session
                                    </button>
                                ) : null}
                                <button
                                    onClick={() => router.push(`/live-sessions/${session.id}`)}
                                    className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                                >
                                    Details
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
