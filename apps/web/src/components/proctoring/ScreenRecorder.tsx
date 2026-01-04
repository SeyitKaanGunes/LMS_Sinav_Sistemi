'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';

interface ScreenRecorderProps {
  enabled: boolean;
  onStreamReady?: (stream: MediaStream) => void;
  onChunkReady?: (chunk: Blob, chunkIndex: number) => void;
  onError?: (error: Error) => void;
  onStopped?: () => void;
  chunkInterval?: number; // milliseconds
  showPreview?: boolean;
  className?: string;
}

export const ScreenRecorder: React.FC<ScreenRecorderProps> = ({
  enabled,
  onStreamReady,
  onChunkReady,
  onError,
  onStopped,
  chunkInterval = 30000, // 30 seconds per chunk
  showPreview = false,
  className = '',
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkIndexRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const chunkIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Request screen share permission
  const requestPermission = useCallback(async () => {
    try {
      setErrorMessage(null);

      // Request screen share with audio
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: 'always',
          displaySurface: 'monitor',
        },
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
        },
      });

      streamRef.current = stream;
      setHasPermission(true);

      // Set up preview
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      // Handle stream end (user clicks "Stop sharing")
      stream.getVideoTracks()[0].addEventListener('ended', () => {
        stopRecording();
        onStopped?.();
      });

      onStreamReady?.(stream);
      return stream;
    } catch (error: any) {
      console.error('[ScreenRecorder] Permission error:', error);
      setHasPermission(false);

      if (error.name === 'NotAllowedError') {
        setErrorMessage('Ekran paylasimi izni reddedildi');
      } else if (error.name === 'NotFoundError') {
        setErrorMessage('Ekran paylasimi desteklenmiyor');
      } else {
        setErrorMessage(error.message || 'Ekran paylasimi baslatilamadi');
      }

      onError?.(error);
      return null;
    }
  }, [onStreamReady, onError, onStopped]);

  // Start recording
  const startRecording = useCallback(async () => {
    let stream = streamRef.current;

    if (!stream) {
      stream = await requestPermission();
      if (!stream) return;
    }

    try {
      // Determine supported MIME type
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : 'video/webm';

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 1000000, // 1 Mbps for screen
      });

      chunksRef.current = [];
      chunkIndexRef.current = 0;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        // Send final chunk
        if (chunksRef.current.length > 0) {
          const blob = new Blob(chunksRef.current, { type: mimeType });
          onChunkReady?.(blob, chunkIndexRef.current);
        }
        setIsRecording(false);
      };

      recorder.onerror = (event: any) => {
        console.error('[ScreenRecorder] Recording error:', event.error);
        onError?.(event.error || new Error('Recording failed'));
      };

      recorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);

      // Set up chunk interval
      chunkIntervalRef.current = setInterval(() => {
        if (recorder.state === 'recording') {
          recorder.stop();

          // Send chunk
          if (chunksRef.current.length > 0) {
            const blob = new Blob(chunksRef.current, { type: mimeType });
            onChunkReady?.(blob, chunkIndexRef.current);
            chunkIndexRef.current++;
            chunksRef.current = [];
          }

          // Restart recording
          recorder.start();
        }
      }, chunkInterval);
    } catch (error: any) {
      console.error('[ScreenRecorder] Start recording error:', error);
      onError?.(error);
    }
  }, [requestPermission, chunkInterval, onChunkReady, onError]);

  // Stop recording
  const stopRecording = useCallback(() => {
    if (chunkIntervalRef.current) {
      clearInterval(chunkIntervalRef.current);
      chunkIntervalRef.current = null;
    }

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setIsRecording(false);
    setHasPermission(null);
  }, []);

  // Auto-start when enabled
  useEffect(() => {
    if (enabled && !isRecording) {
      startRecording();
    } else if (!enabled && isRecording) {
      stopRecording();
    }

    return () => {
      stopRecording();
    };
  }, [enabled]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecording();
    };
  }, [stopRecording]);

  if (!showPreview) {
    return null;
  }

  return (
    <div className={`relative ${className}`}>
      {/* Preview */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className="w-full h-full object-contain bg-gray-900"
      />

      {/* Status overlay */}
      <div className="absolute top-2 left-2 flex items-center gap-2">
        {isRecording && (
          <div className="flex items-center gap-1 bg-red-600 text-white px-2 py-1 rounded text-xs">
            <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
            Ekran Kaydediliyor
          </div>
        )}
      </div>

      {/* Error message */}
      {errorMessage && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80">
          <div className="text-center p-4">
            <p className="text-red-400 mb-2">{errorMessage}</p>
            <button
              onClick={requestPermission}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Tekrar Dene
            </button>
          </div>
        </div>
      )}

      {/* Permission request */}
      {hasPermission === null && !isRecording && enabled && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/80">
          <div className="text-center p-4">
            <p className="text-white mb-4">Ekran paylasimi izni gerekiyor</p>
            <button
              onClick={requestPermission}
              className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
            >
              Ekrani Paylas
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ScreenRecorder;
