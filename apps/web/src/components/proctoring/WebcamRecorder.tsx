'use client';

import React, { useRef, useState, useEffect, useCallback } from 'react';

interface WebcamRecorderProps {
  onRecordingStart?: () => void;
  onRecordingStop?: (blob: Blob) => void;
  onChunkReady?: (chunk: Blob, chunkIndex: number) => void;
  onError?: (error: Error) => void;
  onStreamReady?: (stream: MediaStream) => void;
  onVideoElementReady?: (videoElement: HTMLVideoElement | null) => void;
  chunkInterval?: number; // milliseconds between chunks
  enabled?: boolean;
  showPreview?: boolean;
  mirrored?: boolean;
  className?: string;
}

export const WebcamRecorder: React.FC<WebcamRecorderProps> = ({
  onRecordingStart,
  onRecordingStop,
  onChunkReady,
  onError,
  onStreamReady,
  onVideoElementReady,
  chunkInterval = 30000, // 30 seconds default
  enabled = true,
  showPreview = true,
  mirrored = true,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const chunkIndexRef = useRef<number>(0);
  const initInFlightRef = useRef(false);

  const onErrorRef = useRef(onError);
  const onStreamReadyRef = useRef(onStreamReady);
  const onVideoElementReadyRef = useRef(onVideoElementReady);

  const [isRecording, setIsRecording] = useState(false);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    onStreamReadyRef.current = onStreamReady;
  }, [onStreamReady]);

  useEffect(() => {
    onVideoElementReadyRef.current = onVideoElementReady;
  }, [onVideoElementReady]);

  const attachStreamToVideoElement = useCallback((videoElement: HTMLVideoElement) => {
    const stream = streamRef.current;
    if (!stream) return;

    videoElement.srcObject = stream;
    // Some browsers need an explicit play() call even with autoPlay+muted.
    videoElement.onloadedmetadata = () => {
      videoElement.play().catch(() => {});
    };
    videoElement.play().catch(() => {});

    if (process.env.NODE_ENV !== 'production') {
      setTimeout(() => {
        // eslint-disable-next-line no-console
        console.debug('[WebcamRecorder] video status', {
          readyState: videoElement.readyState,
          width: videoElement.videoWidth,
          height: videoElement.videoHeight,
          paused: videoElement.paused,
        });
      }, 500);
    }
  }, []);

  const setVideoElementRef = useCallback(
    (element: HTMLVideoElement | null) => {
      videoRef.current = element;
      onVideoElementReadyRef.current?.(element);

      if (element) {
        attachStreamToVideoElement(element);
      }
    },
    [attachStreamToVideoElement]
  );

  // Initialize webcam stream
  const initializeStream = useCallback(async () => {
    if (initInFlightRef.current) return;
    initInFlightRef.current = true;

    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.debug('[WebcamRecorder] initializeStream()');
    }

    try {
      setIsLoading(true);
      setError(null);

      // Clean up any previous stream to avoid camera lockups.
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          // Keep constraints conservative to avoid freezing/black frames on lower-end devices.
          width: { ideal: 640, max: 1280 },
          height: { ideal: 360, max: 720 },
          frameRate: { ideal: 15, max: 30 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (stream.getVideoTracks().length === 0) {
        throw new Error('No video track available');
      }

      streamRef.current = stream;
      setHasPermission(true);

      if (videoRef.current) {
        attachStreamToVideoElement(videoRef.current);
      }

      const [track] = stream.getVideoTracks();
      track.onended = () => {
        if (process.env.NODE_ENV !== 'production') {
          // eslint-disable-next-line no-console
          console.debug('[WebcamRecorder] video track ended');
        }
        setError('Kamera baglantisi kesildi');
        setHasPermission(false);
      };

      onStreamReadyRef.current?.(stream);
      setIsLoading(false);
    } catch (err) {
      console.error('Webcam initialization error:', err);
      setHasPermission(false);
      setIsLoading(false);

      const errorMessage = err instanceof Error ? err.message : 'Failed to access webcam';
      setError(errorMessage);
      onErrorRef.current?.(new Error(errorMessage));
    } finally {
      initInFlightRef.current = false;
    }
  }, []);

  // Start recording
  const startRecording = useCallback(() => {
    if (!streamRef.current) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') return;

    try {
      chunksRef.current = [];
      chunkIndexRef.current = 0;

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : 'video/webm';

      const mediaRecorder = new MediaRecorder(streamRef.current, {
        mimeType,
        videoBitsPerSecond: 2500000, // 2.5 Mbps
      });

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);

          // Send chunk to parent
          if (onChunkReady && event.data.size > 0) {
            onChunkReady(event.data, chunkIndexRef.current);
            chunkIndexRef.current++;
          }
        }
      };

      mediaRecorder.onstart = () => {
        setIsRecording(true);
        onRecordingStart?.();
      };

      mediaRecorder.onstop = () => {
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        onRecordingStop?.(blob);
      };

      mediaRecorder.onerror = (event) => {
        console.error('MediaRecorder error:', event);
        setIsRecording(false);
        onErrorRef.current?.(new Error('Recording error occurred'));
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start(chunkInterval);
    } catch (err) {
      console.error('Failed to start recording:', err);
      onErrorRef.current?.(err instanceof Error ? err : new Error('Failed to start recording'));
    }
  }, [chunkInterval, onRecordingStart, onRecordingStop, onChunkReady]);

  // Stop recording
  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.stop();
    }
  }, []);

  // Cleanup stream
  const cleanupStream = useCallback(() => {
    if (streamRef.current) {
      if (process.env.NODE_ENV !== 'production') {
        // eslint-disable-next-line no-console
        console.debug('[WebcamRecorder] cleanupStream()');
      }
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  // Initialize on mount
  useEffect(() => {
    if (enabled) {
      initializeStream();
    }

    return () => {
      stopRecording();
      cleanupStream();
    };
  }, [enabled, initializeStream, stopRecording, cleanupStream]);

  // Take snapshot
  const takeSnapshot = useCallback((): string | null => {
    if (!videoRef.current) return null;

    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth;
    canvas.height = videoRef.current.videoHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (mirrored) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }

    ctx.drawImage(videoRef.current, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.8);
  }, [mirrored]);

  // Expose methods via ref if needed
  React.useImperativeHandle(
    React.useRef(),
    () => ({
      startRecording,
      stopRecording,
      takeSnapshot,
      isRecording,
      hasPermission,
    }),
    [startRecording, stopRecording, takeSnapshot, isRecording, hasPermission]
  );

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center bg-gray-900 rounded-lg ${className}`}>
        <div className="text-center text-white p-4">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white mx-auto mb-2"></div>
          <p className="text-sm">Kamera baslatiliyor...</p>
        </div>
      </div>
    );
  }

  if (error || hasPermission === false) {
    return (
      <div className={`flex items-center justify-center bg-gray-900 rounded-lg ${className}`}>
        <div className="text-center text-white p-4">
          <svg
            className="w-12 h-12 mx-auto mb-2 text-red-500"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
            />
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M3 3l18 18"
            />
          </svg>
          <p className="text-sm text-red-400 mb-2">{error || 'Kamera erisimi reddedildi'}</p>
          <p className="text-xs text-gray-400">
            {error ? 'Kamerayi baska bir uygulama kullaniyor olabilir. Tekrar deneyin.' : 'Lutfen tarayici ayarlarindan kamera izni verin'}
          </p>
          <button
            onClick={initializeStream}
            className="mt-3 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
          >
            Tekrar Dene
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      {showPreview && (
        <video
          ref={setVideoElementRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full object-cover rounded-lg ${mirrored ? 'scale-x-[-1]' : ''}`}
        />
      )}

      {/* Recording indicator */}
      {isRecording && (
        <div className="absolute top-2 right-2 flex items-center gap-2 bg-red-600 text-white px-2 py-1 rounded-full text-xs">
          <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
          REC
        </div>
      )}

      {/* Hidden video element if preview is disabled */}
      {!showPreview && (
        <video ref={setVideoElementRef} autoPlay playsInline muted className="hidden" />
      )}
    </div>
  );
};

export default WebcamRecorder;
