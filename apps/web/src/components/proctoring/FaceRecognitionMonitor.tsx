'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  initializeFaceRecognition,
  detectFaces,
  compareFaces,
  loadImageAndDetectFace,
  FaceDescriptor,
  DetectedFaceInfo,
} from '@/lib/faceRecognition';

interface FaceRecognitionMonitorProps {
  enabled: boolean;
  referenceImageUrl?: string;
  videoElement?: HTMLVideoElement | null;
  matchThreshold?: number;
  checkInterval?: number; // milliseconds
  onMatch?: (confidence: number) => void;
  onMismatch?: (confidence: number) => void;
  onNoFace?: () => void;
  onMultipleFaces?: (count: number) => void;
  onError?: (error: string) => void;
  showDebugOverlay?: boolean;
}

interface MatchStatus {
  isMatching: boolean;
  confidence: number;
  lastChecked: Date;
  consecutiveMismatches: number;
}

export const FaceRecognitionMonitor: React.FC<FaceRecognitionMonitorProps> = ({
  enabled,
  referenceImageUrl,
  videoElement,
  matchThreshold = 0.5,
  checkInterval = 3000,
  onMatch,
  onMismatch,
  onNoFace,
  onMultipleFaces,
  onError,
  showDebugOverlay = false,
}) => {
  const [isInitialized, setIsInitialized] = useState(false);
  const [referenceDescriptor, setReferenceDescriptor] = useState<FaceDescriptor | null>(null);
  const [matchStatus, setMatchStatus] = useState<MatchStatus>({
    isMatching: true,
    confidence: 0,
    lastChecked: new Date(),
    consecutiveMismatches: 0,
  });
  const [debugInfo, setDebugInfo] = useState<string>('');

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastCheckRef = useRef<number>(0);

  // Initialize face recognition
  useEffect(() => {
    const init = async () => {
      try {
        await initializeFaceRecognition();
        setIsInitialized(true);
      } catch (error) {
        console.error('[FaceRecognitionMonitor] Init error:', error);
        onError?.('Yuz tanima sistemi baslatilamadi');
      }
    };

    if (enabled) {
      init();
    }
  }, [enabled, onError]);

  // Load reference face descriptor
  useEffect(() => {
    const loadReference = async () => {
      if (!referenceImageUrl || !isInitialized) return;

      try {
        setDebugInfo('Referans yuz yukleniyor...');
        const face = await loadImageAndDetectFace(referenceImageUrl);

        if (face && face.descriptor) {
          setReferenceDescriptor(face.descriptor);
          setDebugInfo('Referans yuz yuklendi');
        } else {
          setDebugInfo('Referans yuzde yuz bulunamadi');
          onError?.('Kimlik fotografinda yuz bulunamadi');
        }
      } catch (error) {
        console.error('[FaceRecognitionMonitor] Failed to load reference:', error);
        onError?.('Referans yuz yuklenemedi');
      }
    };

    loadReference();
  }, [referenceImageUrl, isInitialized, onError]);

  // Face matching check
  const checkFaceMatch = useCallback(async () => {
    if (!enabled || !isInitialized || !referenceDescriptor || !videoElement) {
      return;
    }

    // Prevent too frequent checks
    const now = Date.now();
    if (now - lastCheckRef.current < checkInterval * 0.8) {
      return;
    }
    lastCheckRef.current = now;

    try {
      // Detect faces in video
      const faces = await detectFaces(videoElement);

      if (faces.length === 0) {
        setMatchStatus(prev => ({
          ...prev,
          isMatching: false,
          lastChecked: new Date(),
        }));
        setDebugInfo('Yuz algilanmadi');
        onNoFace?.();
        return;
      }

      if (faces.length > 1) {
        setMatchStatus(prev => ({
          ...prev,
          isMatching: false,
          lastChecked: new Date(),
        }));
        setDebugInfo(`${faces.length} yuz algilandi`);
        onMultipleFaces?.(faces.length);
        return;
      }

      const liveFace = faces[0];
      if (!liveFace.descriptor) {
        setDebugInfo('Yuz ozellikleri cikarilmadi');
        return;
      }

      // Compare with reference
      const result = compareFaces(
        referenceDescriptor,
        liveFace.descriptor,
        matchThreshold
      );

      setMatchStatus(prev => ({
        isMatching: result.isMatch,
        confidence: result.confidence,
        lastChecked: new Date(),
        consecutiveMismatches: result.isMatch ? 0 : prev.consecutiveMismatches + 1,
      }));

      setDebugInfo(
        `Eslesiyor: ${result.isMatch ? 'Evet' : 'Hayir'}, ` +
        `Guven: %${(result.confidence * 100).toFixed(1)}, ` +
        `Mesafe: ${result.distance.toFixed(3)}`
      );

      if (result.isMatch) {
        onMatch?.(result.confidence);
      } else {
        onMismatch?.(result.confidence);
      }
    } catch (error) {
      console.error('[FaceRecognitionMonitor] Check error:', error);
      setDebugInfo('Kontrol hatasi');
    }
  }, [
    enabled,
    isInitialized,
    referenceDescriptor,
    videoElement,
    matchThreshold,
    checkInterval,
    onMatch,
    onMismatch,
    onNoFace,
    onMultipleFaces,
  ]);

  // Start monitoring interval
  useEffect(() => {
    if (!enabled || !isInitialized || !referenceDescriptor || !videoElement) {
      return;
    }

    // Initial check
    checkFaceMatch();

    // Set up interval
    intervalRef.current = setInterval(checkFaceMatch, checkInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [enabled, isInitialized, referenceDescriptor, videoElement, checkInterval, checkFaceMatch]);

  // Don't render anything if not showing debug overlay
  if (!showDebugOverlay) {
    return null;
  }

  return (
    <div className="fixed bottom-20 right-4 bg-black/80 text-white p-3 rounded-lg text-xs font-mono max-w-xs z-50">
      <div className="flex items-center gap-2 mb-2">
        <div
          className={`w-3 h-3 rounded-full ${
            matchStatus.isMatching ? 'bg-green-500' : 'bg-red-500'
          }`}
        />
        <span className="font-medium">
          Yuz Tanima {isInitialized ? 'Aktif' : 'Baslatiliyor...'}
        </span>
      </div>

      <div className="space-y-1 text-gray-300">
        <div>Referans: {referenceDescriptor ? 'Yuklendi' : 'Bekleniyor'}</div>
        <div>Eslesiyor: {matchStatus.isMatching ? 'Evet' : 'Hayir'}</div>
        <div>Guven: %{(matchStatus.confidence * 100).toFixed(1)}</div>
        <div>Ardisik Hata: {matchStatus.consecutiveMismatches}</div>
        <div className="text-gray-400 mt-2">{debugInfo}</div>
      </div>
    </div>
  );
};

export default FaceRecognitionMonitor;
