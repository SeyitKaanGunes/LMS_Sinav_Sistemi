'use client';

import React, { useRef, useEffect, useState, useCallback } from 'react';

interface FaceDetectorProps {
  videoElement: HTMLVideoElement | null;
  onFaceDetected?: (faces: DetectedFace[]) => void;
  onNoFace?: () => void;
  onMultipleFaces?: (count: number) => void;
  enabled?: boolean;
  detectionInterval?: number; // milliseconds
  showOverlay?: boolean;
}

export interface DetectedFace {
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

export const FaceDetector: React.FC<FaceDetectorProps> = ({
  videoElement,
  onFaceDetected,
  onNoFace,
  onMultipleFaces,
  enabled = true,
  detectionInterval = 1000,
  showOverlay = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isSupported, setIsSupported] = useState<boolean | null>(null);
  const [faceCount, setFaceCount] = useState(0);
  const detectorRef = useRef<any>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  // Check if Face Detection API is supported
  useEffect(() => {
    const checkSupport = async () => {
      // Check for native Face Detection API (Chrome)
      if ('FaceDetector' in window) {
        setIsSupported(true);
        try {
          // @ts-ignore - FaceDetector is not in TypeScript types
          detectorRef.current = new window.FaceDetector({
            fastMode: true,
            maxDetectedFaces: 5,
          });
        } catch (e) {
          console.warn('FaceDetector initialization failed:', e);
          setIsSupported(false);
        }
      } else {
        // Fallback: Use canvas-based simple detection (brightness/motion based)
        console.warn('Native FaceDetector not supported, using fallback');
        setIsSupported(false);
      }
    };

    checkSupport();
  }, []);

  // Detect faces using native API
  const detectFacesNative = useCallback(async (): Promise<DetectedFace[]> => {
    if (!detectorRef.current || !videoElement) return [];

    try {
      const faces = await detectorRef.current.detect(videoElement);
      return faces.map((face: any) => ({
        boundingBox: {
          x: face.boundingBox.x,
          y: face.boundingBox.y,
          width: face.boundingBox.width,
          height: face.boundingBox.height,
        },
      }));
    } catch (e) {
      console.error('Face detection error:', e);
      return [];
    }
  }, [videoElement]);

  // Fallback detection using canvas analysis
  const detectFacesFallback = useCallback(async (): Promise<DetectedFace[]> => {
    if (!videoElement || !canvasRef.current) return [];

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return [];

    // Set canvas size
    canvas.width = videoElement.videoWidth || 640;
    canvas.height = videoElement.videoHeight || 480;

    // Draw video frame
    ctx.drawImage(videoElement, 0, 0);

    // Get image data
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;

    // Simple skin tone detection (very basic fallback)
    let skinPixels = 0;
    let centerX = 0;
    let centerY = 0;
    let minX = canvas.width;
    let maxX = 0;
    let minY = canvas.height;
    let maxY = 0;

    for (let y = 0; y < canvas.height; y += 4) {
      for (let x = 0; x < canvas.width; x += 4) {
        const i = (y * canvas.width + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        // Simple skin color detection (RGB range)
        if (
          r > 95 && g > 40 && b > 20 &&
          r > g && r > b &&
          Math.abs(r - g) > 15 &&
          r - g > 15 && r - b > 15
        ) {
          skinPixels++;
          centerX += x;
          centerY += y;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
    }

    // If enough skin pixels found, assume face detected
    const threshold = (canvas.width * canvas.height) / 100; // 1% of image
    if (skinPixels > threshold && skinPixels < (canvas.width * canvas.height) / 4) {
      centerX = centerX / skinPixels;
      centerY = centerY / skinPixels;

      return [{
        boundingBox: {
          x: minX,
          y: minY,
          width: maxX - minX,
          height: maxY - minY,
        },
      }];
    }

    return [];
  }, [videoElement]);

  // Main detection loop
  useEffect(() => {
    if (!enabled || !videoElement) return;

    const detect = async () => {
      let faces: DetectedFace[] = [];

      if (isSupported && detectorRef.current) {
        faces = await detectFacesNative();
      } else {
        faces = await detectFacesFallback();
      }

      setFaceCount(faces.length);

      if (faces.length === 0) {
        onNoFace?.();
      } else if (faces.length === 1) {
        onFaceDetected?.(faces);
      } else {
        onMultipleFaces?.(faces.length);
        onFaceDetected?.(faces);
      }

      // Draw overlay if enabled
      if (showOverlay && canvasRef.current && faces.length > 0) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          ctx.strokeStyle = faces.length === 1 ? '#22c55e' : '#ef4444';
          ctx.lineWidth = 3;

          faces.forEach((face) => {
            ctx.strokeRect(
              face.boundingBox.x,
              face.boundingBox.y,
              face.boundingBox.width,
              face.boundingBox.height
            );
          });
        }
      }
    };

    // Start detection loop
    detect();
    intervalRef.current = setInterval(detect, detectionInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [
    enabled,
    videoElement,
    isSupported,
    detectionInterval,
    detectFacesNative,
    detectFacesFallback,
    onFaceDetected,
    onNoFace,
    onMultipleFaces,
    showOverlay,
  ]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className={showOverlay ? 'absolute top-0 left-0 w-full h-full pointer-events-none' : 'hidden'}
      />
      {/* Face count indicator */}
      {enabled && (
        <div
          className={`absolute bottom-2 left-2 px-2 py-1 rounded-full text-xs font-medium ${
            faceCount === 0
              ? 'bg-red-500 text-white'
              : faceCount === 1
              ? 'bg-green-500 text-white'
              : 'bg-yellow-500 text-black'
          }`}
        >
          {faceCount === 0
            ? 'Yuz algilanmadi'
            : faceCount === 1
            ? 'Yuz algilandi'
            : `${faceCount} yuz algilandi`}
        </div>
      )}
    </>
  );
};

export default FaceDetector;
