'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { type ProctoringSettings, useProctoringContext } from './ProctoringContext';
import WebcamRecorder from './WebcamRecorder';
import FaceDetector from './FaceDetector';
import FaceRecognitionMonitor from './FaceRecognitionMonitor';
import ScreenRecorder from './ScreenRecorder';

interface ProctoringOverlayProps {
  attemptId: string;
  quizId: string;
  settings: ProctoringSettings;
  referenceFaceUrl?: string;
  onReady?: () => void;
  onError?: (error: string) => void;
}

export const ProctoringOverlay: React.FC<ProctoringOverlayProps> = ({
  attemptId,
  quizId,
  settings,
  referenceFaceUrl,
  onReady,
  onError,
}) => {
  const {
    isActive,
    isRecording,
    trustScore,
    faceCount,
    events,
    startSession,
    endSession,
    logEvent,
    uploadRecordingChunk,
    setFaceCount,
  } = useProctoringContext();

  const [isMinimized, setIsMinimized] = useState(false);
  const [showWarning, setShowWarning] = useState(false);
  const [warningMessage, setWarningMessage] = useState('');
  const [isInitializing, setIsInitializing] = useState(true);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [webcamVideoElement, setWebcamVideoElement] = useState<HTMLVideoElement | null>(null);
  const [faceMatchStatus, setFaceMatchStatus] = useState<'matching' | 'mismatch' | 'unknown'>('unknown');
  const [faceMatchConfidence, setFaceMatchConfidence] = useState<number>(0);
  const [consecutiveMismatches, setConsecutiveMismatches] = useState(0);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [screenChunkIndex, setScreenChunkIndex] = useState(0);

  const lastFaceDetectedRef = useRef<Date>(new Date());
  const tabSwitchCountRef = useRef(0);

  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const endSessionRef = useRef(endSession);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    endSessionRef.current = endSession;
  }, [endSession]);

  // Initialize proctoring session
  useEffect(() => {
    let canceled = false;

    const init = async () => {
      try {
        setIsInitializing(true);
        await startSession(attemptId, quizId, settings);
        if (!canceled) {
          onReadyRef.current?.();
        }
      } catch (error) {
        console.error('Proctoring initialization failed:', error);
        if (!canceled) {
          onErrorRef.current?.('Gozetim sistemi baslatilamadi');
        }
      } finally {
        if (!canceled) {
          setIsInitializing(false);
        }
      }
    };

    init();

    return () => {
      canceled = true;
      endSessionRef.current?.();
    };
  }, [attemptId, quizId, settings, startSession]);

  // Monitor tab visibility
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && isActive) {
        tabSwitchCountRef.current++;
        logEvent('TAB_SWITCH', `Tab switched (count: ${tabSwitchCountRef.current})`);
        showWarningMessage('Sekme degisikligi algilandi!');
      }
    };

    const handleWindowBlur = () => {
      if (isActive) {
        logEvent('WINDOW_BLUR', 'Window lost focus');
      }
    };

    const handleWindowFocus = () => {
      // Window regained focus
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [isActive, logEvent]);

  // Monitor keyboard shortcuts (copy/paste)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isActive) return;

      // Detect copy/paste attempts
      if ((e.ctrlKey || e.metaKey) && ['c', 'v', 'x'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        logEvent('COPY_PASTE_ATTEMPT', `Attempted ${e.key.toUpperCase()} shortcut`);
        showWarningMessage('Kopyala/Yapistir engellendi!');
      }

      // Detect DevTools
      if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'i')) {
        e.preventDefault();
        logEvent('DEVTOOLS_OPEN', 'DevTools shortcut detected');
        showWarningMessage('Gelistirici araclari engellendi!');
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      if (!isActive) return;
      e.preventDefault();
      logEvent('RIGHT_CLICK', 'Right click attempted');
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('contextmenu', handleContextMenu);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [isActive, logEvent]);

  // Check for no face detected for extended period
  useEffect(() => {
    if (!settings.faceDetectionRequired || !isActive) return;

    const checkFaceDetection = setInterval(() => {
      const timeSinceLastFace = Date.now() - lastFaceDetectedRef.current.getTime();
      if (timeSinceLastFace > 5000 && faceCount === 0) {
        showWarningMessage('Yuzunuz kamera goruntusu disinda!');
      }
    }, 2000);

    return () => clearInterval(checkFaceDetection);
  }, [settings.faceDetectionRequired, isActive, faceCount]);

  // Show warning message
  const showWarningMessage = useCallback((message: string) => {
    setWarningMessage(message);
    setShowWarning(true);
    setTimeout(() => setShowWarning(false), 3000);
  }, []);

  // Handle stream ready
  const handleStreamReady = useCallback((newStream: MediaStream) => {
    setStream(newStream);
  }, []);

  const handleWebcamVideoReady = useCallback((videoElement: HTMLVideoElement | null) => {
    setWebcamVideoElement(videoElement);
  }, []);

  // Handle face detection
  const handleFaceDetected = useCallback(
    (faces: any[]) => {
      lastFaceDetectedRef.current = new Date();
      setFaceCount(faces.length);

      if (faces.length > 1) {
        logEvent('MULTIPLE_FACES', `${faces.length} faces detected`);
        showWarningMessage(`${faces.length} yuz algilandi!`);
      }
    },
    [setFaceCount, logEvent, showWarningMessage]
  );

  // Handle no face
  const handleNoFace = useCallback(() => {
    setFaceCount(0);
    const timeSinceLastFace = Date.now() - lastFaceDetectedRef.current.getTime();
    if (timeSinceLastFace > 3000) {
      logEvent('FACE_NOT_DETECTED', 'No face detected for extended period');
    }
  }, [setFaceCount, logEvent]);

  // Handle recording chunk
  const handleChunkReady = useCallback(
    (chunk: Blob, chunkIndex: number) => {
      if (settings.recordingRequired) {
        uploadRecordingChunk(chunk, chunkIndex);
      }
    },
    [settings.recordingRequired, uploadRecordingChunk]
  );

  // Handle recording error
  const handleRecordingError = useCallback(
    (error: Error) => {
      logEvent('RECORDING_ERROR', error.message);
      onErrorRef.current?.('Kayit hatasi olustu');
    },
    [logEvent]
  );

  // Handle face recognition match
  const handleFaceMatch = useCallback(
    (confidence: number) => {
      setFaceMatchStatus('matching');
      setFaceMatchConfidence(confidence);
      setConsecutiveMismatches(0);
    },
    []
  );

  // Handle face recognition mismatch
  const handleFaceMismatch = useCallback(
    (confidence: number) => {
      setFaceMatchStatus('mismatch');
      setFaceMatchConfidence(confidence);
      setConsecutiveMismatches(prev => {
        const newCount = prev + 1;
        // Log event after multiple consecutive mismatches
        if (newCount >= 3) {
          logEvent('IDENTITY_MISMATCH', `Face mismatch detected (confidence: ${(confidence * 100).toFixed(1)}%)`);
          showWarningMessage('Yuz eslesmesi basarisiz! Kimliginizi dogrulayin.');
        }
        return newCount;
      });
    },
    [logEvent, showWarningMessage]
  );

  // Handle screen share stream ready
  const handleScreenStreamReady = useCallback(
    (screenStream: MediaStream) => {
      setIsScreenSharing(true);
      logEvent('RECORDING_STARTED', 'Screen recording started');
    },
    [logEvent]
  );

  // Handle screen recording chunk
  const handleScreenChunkReady = useCallback(
    (chunk: Blob, chunkIndex: number) => {
      setScreenChunkIndex(chunkIndex);
      // Upload screen recording chunk
      uploadRecordingChunk(chunk, chunkIndex, 'SCREEN');
    },
    [uploadRecordingChunk]
  );

  // Handle screen share stopped
  const handleScreenStopped = useCallback(() => {
    setIsScreenSharing(false);
    logEvent('SCREEN_SHARE_STOPPED', 'Screen sharing was stopped by user');
    showWarningMessage('Ekran paylasimi durduruldu! Sinav iptal edilebilir.');
  }, [logEvent, showWarningMessage]);

  // Handle screen recording error
  const handleScreenError = useCallback(
    (error: Error) => {
      logEvent('RECORDING_ERROR', `Screen recording error: ${error.message}`);
      setIsScreenSharing(false);
    },
    [logEvent]
  );

  if (isInitializing) {
    return (
      <div className="fixed bottom-4 right-4 bg-gray-900 text-white p-4 rounded-lg shadow-lg z-50">
        <div className="flex items-center gap-3">
          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
          <span>Gozetim sistemi baslatiliyor...</span>
        </div>
      </div>
    );
  }

  if (!isActive) {
    return null;
  }

  return (
    <>
      {/* Warning Toast */}
      {showWarning && (
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-[60] animate-bounce">
          <div className="bg-red-600 text-white px-6 py-3 rounded-lg shadow-lg flex items-center gap-3">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
              />
            </svg>
            <span className="font-medium">{warningMessage}</span>
          </div>
        </div>
      )}

      {/* Proctoring Widget */}
      <div
        className={`fixed z-50 transition-all duration-300 ${
          isMinimized
            ? 'bottom-4 right-4 w-16 h-16'
            : 'bottom-4 right-4 w-72'
        }`}
      >
        <div className="bg-gray-900 rounded-lg shadow-2xl overflow-hidden border border-gray-700">
          {/* Header */}
          <div
            className="bg-gray-800 px-3 py-2 flex items-center justify-between cursor-pointer"
            onClick={() => setIsMinimized(!isMinimized)}
          >
            <div className="flex items-center gap-2">
              {/* Recording indicator */}
              {isRecording && (
                <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse"></span>
              )}
              <span className="text-white text-sm font-medium">
                {isMinimized ? '' : 'Gozetim'}
              </span>
            </div>

            {!isMinimized && (
              <div className="flex items-center gap-2">
                {/* Trust score */}
                <div
                  className={`text-xs font-medium px-2 py-0.5 rounded ${
                    trustScore >= 80
                      ? 'bg-green-600 text-white'
                      : trustScore >= 50
                      ? 'bg-yellow-600 text-white'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  {trustScore}%
                </div>
                {/* Minimize button */}
                <button className="text-gray-400 hover:text-white">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d={isMinimized ? 'M4 8V4m0 0h4M4 4l5 5' : 'M20 12H4'}
                    />
                  </svg>
                </button>
              </div>
            )}
          </div>

          {/* Content */}
          {!isMinimized && (
            <div className="p-2">
              {/* Webcam Preview */}
              <div className="relative aspect-video bg-black rounded-lg overflow-hidden mb-2">
                <WebcamRecorder
                  enabled={settings.webcamRequired}
                  showPreview={true}
                  mirrored={true}
                  onStreamReady={handleStreamReady}
                  onVideoElementReady={handleWebcamVideoReady}
                  onChunkReady={handleChunkReady}
                  onError={handleRecordingError}
                  chunkInterval={10000}
                  className="w-full h-full"
                />

                {/* Face Detector */}
                {stream && webcamVideoElement && (
                  <FaceDetector
                    videoElement={webcamVideoElement}
                    enabled={settings.faceDetectionRequired}
                    onFaceDetected={handleFaceDetected}
                    onNoFace={handleNoFace}
                    detectionInterval={3000}
                    showOverlay={false}
                  />
                )}

                {/* Face Recognition Monitor */}
                {settings.identityVerification && referenceFaceUrl && webcamVideoElement && (
                  <FaceRecognitionMonitor
                    enabled={isActive}
                    referenceImageUrl={referenceFaceUrl}
                    videoElement={webcamVideoElement}
                    matchThreshold={0.5}
                    checkInterval={5000}
                    onMatch={handleFaceMatch}
                    onMismatch={handleFaceMismatch}
                    onNoFace={handleNoFace}
                    onMultipleFaces={(count) => handleFaceDetected(Array(count).fill({}))}
                  />
                )}
              </div>

              {/* Status Info */}
              <div className="space-y-1">
                {/* Face Status */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">Yuz Algilama</span>
                  <span
                    className={`font-medium ${
                      faceCount === 1
                        ? 'text-green-400'
                        : faceCount === 0
                        ? 'text-red-400'
                        : 'text-yellow-400'
                    }`}
                  >
                    {faceCount === 1
                      ? 'OK'
                      : faceCount === 0
                      ? 'Yuz yok'
                      : `${faceCount} yuz`}
                  </span>
                </div>

                {/* Recording Status */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">Kayit</span>
                  <span className={isRecording ? 'text-green-400' : 'text-gray-500'}>
                    {isRecording ? 'Aktif' : 'Pasif'}
                  </span>
                </div>

                {/* Events Count */}
                <div className="flex items-center justify-between text-xs">
                  <span className="text-gray-400">Olaylar</span>
                  <span className={events.length > 0 ? 'text-yellow-400' : 'text-gray-500'}>
                    {events.length}
                  </span>
                </div>

                {/* Face Recognition Status */}
                {settings.identityVerification && referenceFaceUrl && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-400">Kimlik</span>
                    <span
                      className={`font-medium ${
                        faceMatchStatus === 'matching'
                          ? 'text-green-400'
                          : faceMatchStatus === 'mismatch'
                          ? 'text-red-400'
                          : 'text-gray-500'
                      }`}
                    >
                      {faceMatchStatus === 'matching'
                        ? `OK (%${(faceMatchConfidence * 100).toFixed(0)})`
                        : faceMatchStatus === 'mismatch'
                        ? 'Uyumsuz'
                        : 'Kontrol ediliyor'}
                    </span>
                  </div>
                )}

                {/* Screen Share Status */}
                {settings.screenShareRequired && (
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-gray-400">Ekran</span>
                    <span className={isScreenSharing ? 'text-green-400' : 'text-red-400'}>
                      {isScreenSharing ? 'Paylasiliyor' : 'Paylasilmiyor'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Screen Recorder (hidden) */}
          {settings.screenShareRequired && (
            <ScreenRecorder
              enabled={isActive}
              onStreamReady={handleScreenStreamReady}
              onChunkReady={handleScreenChunkReady}
              onStopped={handleScreenStopped}
              onError={handleScreenError}
              chunkInterval={10000}
              showPreview={false}
            />
          )}

          {/* Minimized state - just show status */}
          {isMinimized && (
            <div className="p-2 flex items-center justify-center">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center ${
                  trustScore >= 80
                    ? 'bg-green-600'
                    : trustScore >= 50
                    ? 'bg-yellow-600'
                    : 'bg-red-600'
                }`}
              >
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                  />
                </svg>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ProctoringOverlay;
