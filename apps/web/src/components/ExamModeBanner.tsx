'use client';

import { useState, useEffect } from 'react';

interface ExamModeBannerProps {
  warningCount: number;
  isFullscreen: boolean;
  onEnterFullscreen: () => void;
}

export function ExamModeBanner({ warningCount, isFullscreen, onEnterFullscreen }: ExamModeBannerProps) {
  const [showWarning, setShowWarning] = useState(false);

  useEffect(() => {
    if (warningCount > 0) {
      setShowWarning(true);
      const timer = setTimeout(() => setShowWarning(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [warningCount]);

  return (
    <>
      {/* Exam Mode Header */}
      <div className="fixed top-0 left-0 right-0 bg-red-600 text-white px-4 py-2 z-50 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="animate-pulse">&#9679;</span>
          <span className="font-semibold">SINAV MODU AKTİF</span>
        </div>
        <div className="flex items-center space-x-4">
          {warningCount > 0 && (
            <span className="bg-yellow-500 text-black px-2 py-0.5 rounded text-sm">
              {warningCount} Uyarı
            </span>
          )}
          {!isFullscreen && (
            <button
              onClick={onEnterFullscreen}
              className="bg-white text-red-600 px-3 py-1 rounded text-sm font-medium hover:bg-gray-100"
            >
              Tam Ekran
            </button>
          )}
        </div>
      </div>

      {/* Warning Toast */}
      {showWarning && (
        <div className="fixed top-14 left-1/2 transform -translate-x-1/2 bg-yellow-500 text-black px-6 py-3 rounded-lg shadow-lg z-50 animate-bounce">
          <div className="flex items-center space-x-2">
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            <span className="font-medium">Sınav ihlali tespit edildi!</span>
          </div>
        </div>
      )}

      {/* Padding for fixed header */}
      <div className="h-10"></div>
    </>
  );
}
