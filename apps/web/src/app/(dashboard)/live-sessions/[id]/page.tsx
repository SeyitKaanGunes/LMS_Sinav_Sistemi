'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';

interface SessionDetail {
    id: string;
    title: string;
    description?: string;
    roomId: string;
    startTime: string;
    endTime?: string;
    status: string;
    host: {
        id: string;
        name: string;
        email: string;
    };
    course?: {
        id: string;
        title: string;
    };
    participants: Array<{
        id: string;
        joinedAt?: string;
        leftAt?: string;
        user: {
            id: string;
            name: string;
        };
    }>;
}

export default function LiveSessionDetailPage() {
    const params = useParams();
    const router = useRouter();
    const sessionId = params.id as string;

    const [session, setSession] = useState<SessionDetail | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadSession();
        const interval = setInterval(loadSession, 10000); // Refresh every 10s
        return () => clearInterval(interval);
    }, [sessionId]);

    const loadSession = async () => {
        try {
            const response = await api.request<{ session: SessionDetail }>(
                `/live-sessions/${sessionId}`,
                { method: 'GET' }
            );
            setSession(response.session);
        } catch (error) {
            console.error(error);
            alert('Failed to load session');
        } finally {
            setLoading(false);
        }
    };

    const handleJoin = async () => {
        try {
            const response = await api.request<{ joinUrl: string }>(
                `/live-sessions/${sessionId}/join`,
                { method: 'POST' }
            );
            window.open(response.joinUrl, '_blank');
        } catch (error: any) {
            alert('Failed to join: ' + error.message);
        }
    };

    const handleEnd = async () => {
        if (!confirm('Are you sure you want to end this session?')) return;

        try {
            await api.request(`/live-sessions/${sessionId}/end`, { method: 'POST' });
            alert('Session ended successfully');
            loadSession();
        } catch (error: any) {
            alert('Failed to end session: ' + error.message);
        }
    };

    if (loading) {
        return (
            <div className="container mx-auto px-4 py-8">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
                    <p className="mt-4">Loading session...</p>
                </div>
            </div>
        );
    }

    if (!session) {
        return (
            <div className="container mx-auto px-4 py-8">
                <p>Session not found</p>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-8 max-w-4xl">
            <button
                onClick={() => router.push('/live-sessions')}
                className="text-blue-600 hover:underline mb-4"
            >
                ← Back to Live Sessions
            </button>

            <div className="bg-white rounded-lg shadow-md p-6 mb-6">
                {/* Header */}
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <h1 className="text-2xl font-bold mb-2">{session.title}</h1>
                        <span
                            className={`inline-block px-3 py-1 rounded-full text-sm font-semibold ${session.status === 'LIVE'
                                    ? 'bg-green-100 text-green-800'
                                    : session.status === 'SCHEDULED'
                                        ? 'bg-blue-100 text-blue-800'
                                        : 'bg-gray-100 text-gray-800'
                                }`}
                        >
                            {session.status}
                        </span>
                    </div>
                    {session.status === 'LIVE' && (
                        <span className="flex items-center text-green-600">
                            <span className="animate-pulse mr-2 text-2xl">●</span>
                            Live Now
                        </span>
                    )}
                </div>

                {/* Description */}
                {session.description && (
                    <p className="text-gray-700 mb-4">{session.description}</p>
                )}

                {/* Info */}
                <div className="grid md:grid-cols-2 gap-4 mb-6">
                    <div>
                        <p className="text-sm text-gray-500">Host</p>
                        <p className="font-semibold">{session.host.name}</p>
                    </div>
                    {session.course && (
                        <div>
                            <p className="text-sm text-gray-500">Course</p>
                            <p className="font-semibold">{session.course.title}</p>
                        </div>
                    )}
                    <div>
                        <p className="text-sm text-gray-500">Start Time</p>
                        <p className="font-semibold">
                            {new Date(session.startTime).toLocaleString('tr-TR')}
                        </p>
                    </div>
                    {session.endTime && (
                        <div>
                            <p className="text-sm text-gray-500">End Time</p>
                            <p className="font-semibold">
                                {new Date(session.endTime).toLocaleString('tr-TR')}
                            </p>
                        </div>
                    )}
                </div>

                {/* Actions */}
                <div className="flex gap-3">
                    {(session.status === 'LIVE' || session.status === 'SCHEDULED') && (
                        <button
                            onClick={handleJoin}
                            className="px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 font-semibold"
                        >
                            Join Session
                        </button>
                    )}
                    {session.status === 'LIVE' && (
                        <button
                            onClick={handleEnd}
                            className="px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 font-semibold"
                        >
                            End Session
                        </button>
                    )}
                </div>
            </div>

            {/* Participants */}
            <div className="bg-white rounded-lg shadow-md p-6">
                <h2 className="text-xl font-bold mb-4">
                    Participants ({session.participants.length})
                </h2>
                {session.participants.length === 0 ? (
                    <p className="text-gray-500">No participants yet</p>
                ) : (
                    <div className="space-y-2">
                        {session.participants.map((participant) => (
                            <div
                                key={participant.id}
                                className="flex justify-between items-center p-3 bg-gray-50 rounded-lg"
                            >
                                <div>
                                    <p className="font-semibold">{participant.user.name}</p>
                                    {participant.joinedAt && (
                                        <p className="text-sm text-gray-500">
                                            Joined: {new Date(participant.joinedAt).toLocaleTimeString('tr-TR')}
                                        </p>
                                    )}
                                </div>
                                {participant.leftAt ? (
                                    <span className="text-sm text-gray-500">Left</span>
                                ) : (
                                    <span className="text-sm text-green-600 font-semibold">Active</span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
