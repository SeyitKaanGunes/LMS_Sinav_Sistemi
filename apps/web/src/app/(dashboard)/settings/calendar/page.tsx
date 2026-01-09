'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';

interface CalendarEvent {
    id: string;
    title: string;
    startTime: string;
    endTime: string;
    description?: string;
    eventType: string;
}

export default function CalendarSettingsPage() {
    const { user } = useAuth();
    const [connected, setConnected] = useState(false);
    const [loading, setLoading] = useState(true);
    const [events, setEvents] = useState<CalendarEvent[]>([]);
    const [connecting, setConnecting] = useState(false);

    useEffect(() => {
        checkConnection();
        loadEvents();
    }, []);

    const checkConnection = async () => {
        try {
            setLoading(true);
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/calendar/status`, {
                headers: { 'Authorization': `Bearer ${api.getToken() || ''}` },
            });
            const data = await response.json();
            setConnected(data.connected);
        } catch (error) {
            console.error('Check connection error:', error);
        } finally {
            setLoading(false);
        }
    };

    const loadEvents = async () => {
        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/calendar/events`, {
                headers: { 'Authorization': `Bearer ${api.getToken() || ''}` },
            });
            const data = await response.json();
            setEvents(data.localEvents || []);
        } catch (error) {
            console.error('Load events error:', error);
        }
    };

    const handleConnect = async () => {
        try {
            setConnecting(true);
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/calendar/auth`, {
                headers: { 'Authorization': `Bearer ${api.getToken() || ''}` },
            });
            const data = await response.json();

            // Open OAuth in popup
            const popup = window.open(data.authUrl, 'Google Calendar OAuth', 'width=600,height=700');

            // Poll for connection
            const interval = setInterval(async () => {
                if (popup?.closed) {
                    clearInterval(interval);
                    await checkConnection();
                    await loadEvents();
                }
            }, 1000);
        } catch (error) {
            alert('Failed to connect calendar');
        } finally {
            setConnecting(false);
        }
    };

    const handleDisconnect = async () => {
        if (!confirm('Disconnect Google Calendar?')) return;

        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL}/calendar/disconnect`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${api.getToken() || ''}` },
            });
            setConnected(false);
            setEvents([]);
        } catch (error) {
            alert('Failed to disconnect');
        }
    };

    const handleDeleteEvent = async (eventId: string) => {
        if (!confirm('Delete this event from Google Calendar?')) return;

        try {
            await fetch(`${process.env.NEXT_PUBLIC_API_URL}/calendar/events/${eventId}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${api.getToken() || ''}` },
            });
            await loadEvents();
        } catch (error) {
            alert('Failed to delete event');
        }
    };

    if (loading) {
        return (
            <div className="p-6">
                <div className="animate-pulse">Loading...</div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-4xl mx-auto">
            <div className="mb-6">
                <h1 className="text-2xl font-bold mb-2">Google Calendar Integration</h1>
                <p className="text-gray-600 dark:text-gray-400">
                    Sync quiz deadlines and live sessions to your Google Calendar.
                </p>
            </div>

            {/* Connection Status */}
            <div className="card p-6 mb-6">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className={`w-3 h-3 rounded-full ${connected ? 'bg-green-500' : 'bg-gray-300'}`} />
                        <div>
                            <h3 className="font-semibold">
                                {connected ? 'Connected' : 'Not Connected'}
                            </h3>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                {connected
                                    ? 'Your Google Calendar is connected'
                                    : 'Connect to sync events automatically'}
                            </p>
                        </div>
                    </div>

                    {connected ? (
                        <button
                            onClick={handleDisconnect}
                            className="btn btn-secondary"
                        >
                            Disconnect
                        </button>
                    ) : (
                        <button
                            onClick={handleConnect}
                            disabled={connecting}
                            className="btn btn-primary"
                        >
                            {connecting ? 'Connecting...' : '🔗 Connect Google Calendar'}
                        </button>
                    )}
                </div>
            </div>

            {/* Features Info */}
            {connected && (
                <div className="card p-6 mb-6 bg-blue-50 dark:bg-blue-900/20">
                    <h3 className="font-semibold mb-3">Auto-Sync Features</h3>
                    <div className="space-y-2 text-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-green-600">✓</span>
                            <span>Quiz deadlines are automatically added to your calendar</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-green-600">✓</span>
                            <span>Live sessions appear with join links</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-green-600">✓</span>
                            <span>Automatic reminders before events</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Upcoming Events */}
            {connected && events.length > 0 && (
                <div className="card p-6">
                    <h3 className="font-semibold mb-4">Synced Events ({events.length})</h3>
                    <div className="space-y-3">
                        {events.map((event) => (
                            <div
                                key={event.id}
                                className="flex items-start justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg"
                            >
                                <div className="flex-1">
                                    <h4 className="font-medium">{event.title}</h4>
                                    <p className="text-sm text-gray-600 dark:text-gray-400">
                                        {new Date(event.startTime).toLocaleString()}
                                    </p>
                                    {event.description && (
                                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">
                                            {event.description}
                                        </p>
                                    )}
                                    <span className="inline-block mt-1 px-2 py-0.5 text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 rounded">
                                        {event.eventType.replace('_', ' ')}
                                    </span>
                                </div>

                                <button
                                    onClick={() => handleDeleteEvent(event.id)}
                                    className="text-red-600 dark:text-red-400 hover:text-red-700 text-sm ml-3"
                                >
                                    Delete
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* No Events */}
            {connected && events.length === 0 && (
                <div className="card p-6 text-center">
                    <p className="text-gray-500">
                        No synced events yet. Quiz deadlines and live sessions will appear here automatically.
                    </p>
                </div>
            )}

            {/* Instructions */}
            <div className="mt-6 p-4 bg-gray-50 dark:bg-gray-800 rounded-lg text-sm text-gray-600 dark:text-gray-400">
                <h4 className="font-semibold mb-2">How it works:</h4>
                <ol className="list-decimal list-inside space-y-1">
                    <li>Connect your Google Calendar</li>
                    <li>Quiz deadlines are automatically synced</li>
                    <li>Live session invites include join links</li>
                    <li>Get reminders before important events</li>
                </ol>
            </div>
        </div>
    );
}
