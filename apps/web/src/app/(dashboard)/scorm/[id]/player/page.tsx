'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { initializeSCORMAPI } from '@/lib/scorm-api';

export default function SCORMPlayerPage() {
    const params = useParams();
    const router = useRouter();
    const packageId = params.id as string;

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [launchData, setLaunchData] = useState<{
        attemptId: string;
        launchUrl: string;
    } | null>(null);

    useEffect(() => {
        launchSCORM();
    }, [packageId]);

    const launchSCORM = async () => {
        try {
            setLoading(true);

            // Launch SCORM package (creates/gets attempt)
            const response = await api.request(`/scorm/${packageId}/launch`, {
                method: 'POST',
            });

            setLaunchData(response);

            // Initialize SCORM API after getting attempt ID
            if (response.attemptId) {
                initializeSCORMAPI(response.attemptId);
            }

            setLoading(false);
        } catch (err: any) {
            setError(err.message || 'Failed to launch SCORM package');
            setLoading(false);
        }
    };

    const handleExit = () => {
        // Call LMSFinish before exiting
        if ((window as any).API) {
            (window as any).API.LMSFinish('');
        }
        router.push('/scorm');
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="text-center">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                    <p className="text-gray-600">Loading SCORM package...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="text-center">
                    <div className="text-red-500 text-5xl mb-4">⚠️</div>
                    <h2 className="text-2xl font-bold text-gray-900 mb-2">Failed to Load</h2>
                    <p className="text-gray-600 mb-6">{error}</p>
                    <button
                        onClick={() => router.push('/scorm')}
                        className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700"
                    >
                        Back to Packages
                    </button>
                </div>
            </div>
        );
    }

    if (!launchData) {
        return null;
    }

    const iframeSrc = launchData.launchUrl.startsWith('/scorm/')
        ? launchData.launchUrl.replace(/^\/scorm\//, '/scorm-content/')
        : launchData.launchUrl;

    return (
        <div className="fixed inset-0 flex flex-col bg-gray-100">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 p-4 flex justify-between items-center">
                <div className="flex items-center space-x-4">
                    <button
                        onClick={handleExit}
                        className="text-gray-600 hover:text-gray-900"
                        title="Exit SCORM"
                    >
                        <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                    </button>
                    <h1 className="text-lg font-semibold">SCORM Player</h1>
                </div>

                <div className="flex items-center space-x-4">
                    <div className="text-sm text-gray-500">
                        Session ID: {launchData.attemptId.slice(0, 8)}...
                    </div>
                    <button
                        onClick={handleExit}
                        className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg transition"
                    >
                        Exit
                    </button>
                </div>
            </div>

            {/* SCORM Content */}
            <div className="flex-1 relative">
                <iframe
                    src={iframeSrc}
                    className="absolute inset-0 w-full h-full border-0"
                    title="SCORM Content"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals"
                />
            </div>

            {/* Footer Info */}
            <div className="bg-white border-t border-gray-200 px-4 py-2 text-xs text-gray-500">
                <p>
                    💡 Tip: This content communicates with the LMS using the SCORM API.
                    Your progress is automatically saved.
                </p>
            </div>
        </div>
    );
}
