'use client';

import { useState, useEffect } from 'react';

interface BeforeInstallPromptEvent extends Event {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPrompt() {
    const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
    const [showPrompt, setShowPrompt] = useState(false);

    useEffect(() => {
        // Check if already shown
        const hasShown = localStorage.getItem('pwa-install-prompt-shown');
        if (hasShown) return;

        const handler = (e: Event) => {
            e.preventDefault();
            setDeferredPrompt(e as BeforeInstallPromptEvent);

            // Show prompt after 3 seconds
            setTimeout(() => {
                setShowPrompt(true);
            }, 3000);
        };

        window.addEventListener('beforeinstallprompt', handler);

        return () => {
            window.removeEventListener('beforeinstallprompt', handler);
        };
    }, []);

    const handleInstall = async () => {
        if (!deferredPrompt) return;

        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;

        if (outcome === 'accepted') {
            console.log('PWA installed');
        }

        setDeferredPrompt(null);
        setShowPrompt(false);
        localStorage.setItem('pwa-install-prompt-shown', 'true');
    };

    const handleDismiss = () => {
        setShowPrompt(false);
        localStorage.setItem('pwa-install-prompt-shown', 'true');
    };

    if (!showPrompt || !deferredPrompt) return null;

    return (
        <div className="fixed bottom-0 left-0 right-0 bg-blue-600 text-white p-4 shadow-lg z-50 animate-slide-up">
            <div className="container mx-auto flex items-center justify-between">
                <div className="flex-1">
                    <h3 className="font-semibold text-lg mb-1">Uygulamayı Yükleyin!</h3>
                    <p className="text-sm text-blue-100">
                        Mini LMS'i cihazınıza yükleyin ve offline erişim sağlayın.
                    </p>
                </div>
                <div className="flex gap-2 ml-4">
                    <button
                        onClick={handleDismiss}
                        className="px-4 py-2 bg-blue-700 hover:bg-blue-800 rounded-lg font-medium transition-colors"
                    >
                        Daha Sonra
                    </button>
                    <button
                        onClick={handleInstall}
                        className="px-4 py-2 bg-white text-blue-600 hover:bg-blue-50 rounded-lg font-semibold transition-colors"
                    >
                        📥 Yükle
                    </button>
                </div>
            </div>
        </div>
    );
}
