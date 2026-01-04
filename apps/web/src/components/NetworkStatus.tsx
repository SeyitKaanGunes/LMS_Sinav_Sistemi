'use client';

import { useState, useEffect } from 'react';

export default function NetworkStatus() {
    const [isOnline, setIsOnline] = useState(true);
    const [showNotification, setShowNotification] = useState(false);

    useEffect(() => {
        // Initial state
        setIsOnline(navigator.onLine);

        const handleOnline = () => {
            setIsOnline(true);
            setShowNotification(true);
            setTimeout(() => setShowNotification(false), 3000);
        };

        const handleOffline = () => {
            setIsOnline(false);
            setShowNotification(true);
        };

        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        return () => {
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
        };
    }, []);

    return (
        <>
            {/* Status indicator in navbar */}
            <div className="flex items-center space-x-2 px-2">
                <div
                    className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-red-500'
                        }`}
                    title={isOnline ? 'Online' : 'Offline'}
                />
                <span className="text-sm text-gray-600 dark:text-gray-300 hidden md:inline">
                    {isOnline ? 'Online' : 'Offline'}
                </span>
            </div>

            {/* Notification banner */}
            {showNotification && (
                <div
                    className={`fixed top-16 right-4 px-4 py-3 rounded-lg shadow-lg z-50 flex items-center space-x-2 ${isOnline
                            ? 'bg-green-100 text-green-800 border border-green-300'
                            : 'bg-red-100 text-red-800 border border-red-300'
                        } animate-slide-down`}
                >
                    <span className="text-lg">
                        {isOnline ? '✅' : '⚠️'}
                    </span>
                    <span className="font-medium">
                        {isOnline
                            ? 'Bağlantı yeniden kuruldu'
                            : 'İnternet bağlantısı yok. Bazı özellikler kullanılamayabilir.'}
                    </span>
                </div>
            )}
        </>
    );
}
