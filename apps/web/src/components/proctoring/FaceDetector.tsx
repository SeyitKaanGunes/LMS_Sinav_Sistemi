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

type Box = { x: number; y: number; width: number; height: number };

export const FaceDetector: React.FC<FaceDetectorProps> = ({
  videoElement,
  onFaceDetected,
  onNoFace,
  onMultipleFaces,
  enabled = true,
  detectionInterval = 3000,
  showOverlay = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isSupported, setIsSupported] = useState<boolean | null>(null);
  const [faceCount, setFaceCount] = useState(0);
  const detectorRef = useRef<any>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const detectionInFlightRef = useRef(false);

  // Check if Face Detection API is supported
  useEffect(() => {
    const checkSupport = async () => {
      // Check for native Face Detection API (Chrome)
      if ('FaceDetector' in window) {
        setIsSupported(true);
        try {
          // @ts-ignore - FaceDetector is not in TypeScript types
          detectorRef.current = new window.FaceDetector({
            // Prefer accuracy over speed; we run this at a low interval anyway.
            fastMode: false,
            // Allow extra candidates (duplicates/partials happen); we dedupe + cap later.
            maxDetectedFaces: 6,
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

  const postProcessFaceBoxes = useCallback(
    (boxes: Box[], videoW: number, videoH: number): Box[] => {
      const frameArea = videoW * videoH;
      if (!frameArea) return [];

      const area = (b: Box) => b.width * b.height;
      const aspect = (b: Box) => (b.height ? b.width / b.height : 0);
      const center = (b: Box) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
      const diag = (b: Box) => Math.hypot(b.width, b.height);
      const union = (a: Box, b: Box): Box => {
        const x1 = Math.min(a.x, b.x);
        const y1 = Math.min(a.y, b.y);
        const x2 = Math.max(a.x + a.width, b.x + b.width);
        const y2 = Math.max(a.y + a.height, b.y + b.height);
        return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
      };
      const iou = (a: Box, b: Box) => {
        const x1 = Math.max(a.x, b.x);
        const y1 = Math.max(a.y, b.y);
        const x2 = Math.min(a.x + a.width, b.x + b.width);
        const y2 = Math.min(a.y + a.height, b.y + b.height);
        const iw = Math.max(0, x2 - x1);
        const ih = Math.max(0, y2 - y1);
        const inter = iw * ih;
        const denom = area(a) + area(b) - inter;
        return denom > 0 ? inter / denom : 0;
      };

      // 1) Filter obvious noise / duplicates (tiny boxes, very thin boxes, etc.).
      const filtered = boxes.filter((b) => {
        const ar = area(b) / frameArea;
        if (ar > 0.85) return false;
        const a = aspect(b);
        if (a < 0.45 || a > 2.2) return false;
        if (b.width < 24 || b.height < 24) return false;
        if (area(b) < 800) return false;
        return true;
      });

      if (filtered.length === 0) return [];

      // 2) Merge overlapping boxes that often represent the same face.
      filtered.sort((a, b) => area(b) - area(a));
      const merged: Box[] = [];

      for (const box of filtered) {
        let didMerge = false;
        for (let i = 0; i < merged.length; i++) {
          const existing = merged[i];
          const overlap = iou(existing, box);
          const c1 = center(existing);
          const c2 = center(box);
          const dist = Math.hypot(c1.x - c2.x, c1.y - c2.y);
          const closeEnough = dist < Math.min(diag(existing), diag(box)) * 0.35;

          if (overlap > 0.35 || closeEnough) {
            merged[i] = union(existing, box);
            didMerge = true;
            break;
          }
        }
        if (!didMerge) merged.push(box);
      }

      merged.sort((a, b) => area(b) - area(a));

      // 3) Conservative selection: keep max 2 faces (enough to flag multi-face).
      const primary = merged[0];
      const selected: Box[] = [primary];

      const pCenter = center(primary);
      const pDiag = diag(primary);
      const primaryArea = area(primary);

      const intersectionArea = (a: Box, b: Box) => {
        const x1 = Math.max(a.x, b.x);
        const y1 = Math.max(a.y, b.y);
        const x2 = Math.min(a.x + a.width, b.x + b.width);
        const y2 = Math.min(a.y + a.height, b.y + b.height);
        const iw = Math.max(0, x2 - x1);
        const ih = Math.max(0, y2 - y1);
        return iw * ih;
      };

      for (let i = 1; i < merged.length; i++) {
        const candidate = merged[i];
        // Allow smaller 2nd face (farther from camera) but still reject tiny noise.
        const candidateArea = area(candidate);
        const relativeOk = candidateArea >= primaryArea * 0.12;
        const absoluteOk = candidateArea >= 2000;
        if (!relativeOk && !absoluteOk) continue;

        const c = center(candidate);
        const dist = Math.hypot(c.x - pCenter.x, c.y - pCenter.y);

        // Reject "nested" partial detections (small box inside primary face).
        const inter = intersectionArea(primary, candidate);
        const containment = candidateArea > 0 ? inter / candidateArea : 0;
        if (containment > 0.8) continue;

        // Reject very close duplicates; keep close-but-distinct faces.
        if (dist < pDiag * 0.2) continue;

        selected.push(candidate);
        break;
      }

      return selected;
    },
    []
  );

  // Detect faces using native API
  const detectFacesNative = useCallback(async (): Promise<DetectedFace[]> => {
    if (!detectorRef.current || !videoElement) return [];

    try {
      const videoW = videoElement.videoWidth || 0;
      const videoH = videoElement.videoHeight || 0;
      if (!videoW || !videoH) return [];

      const faces = await detectorRef.current.detect(videoElement);
      const boxes: Box[] = faces.map((face: any) => ({
        x: face.boundingBox.x,
        y: face.boundingBox.y,
        width: face.boundingBox.width,
        height: face.boundingBox.height,
      }));

      const processed = postProcessFaceBoxes(boxes, videoW, videoH);
      return processed.map((box) => ({
        boundingBox: {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
        },
      }));
    } catch (e) {
      console.error('Face detection error:', e);
      return [];
    }
  }, [videoElement, postProcessFaceBoxes]);

  const isSkinTone = useCallback((r: number, g: number, b: number) => {
    // Multiple skin tone detection rules (more robust than a single RGB threshold).
    const rule1 =
      r > 95 &&
      g > 40 &&
      b > 20 &&
      Math.max(r, g, b) - Math.min(r, g, b) > 15 &&
      Math.abs(r - g) > 15 &&
      r > g &&
      r > b;

    const rule2 = r > 220 && g > 210 && b > 170 && Math.abs(r - g) <= 15 && r > b && g > b;

    // YCbCr color space check
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const rule3 = y > 80 && cb > 77 && cb < 127 && cr > 133 && cr < 173;

    return rule1 || rule2 || rule3;
  }, []);

  // Fallback detection using canvas analysis
  const detectFacesFallback = useCallback(async (): Promise<DetectedFace[]> => {
    if (!videoElement || !canvasRef.current) return [];

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return [];

    const videoW = videoElement.videoWidth || 0;
    const videoH = videoElement.videoHeight || 0;
    if (!videoW || !videoH) return [];

    // Downscale for performance but keep enough detail for blob detection.
    const maxDim = 160;
    const scale = Math.min(1, maxDim / Math.max(videoW, videoH));
    const downW = Math.max(1, Math.round(videoW * scale));
    const downH = Math.max(1, Math.round(videoH * scale));

    canvas.width = downW;
    canvas.height = downH;

    // Draw video frame
    ctx.drawImage(videoElement, 0, 0, downW, downH);

    // Get image data
    const imageData = ctx.getImageData(0, 0, downW, downH);
    const data = imageData.data;

    // Build a skin-tone mask
    const mask = new Uint8Array(downW * downH);
    for (let y = 0; y < downH; y++) {
      for (let x = 0; x < downW; x++) {
        const i = (y * downW + x) * 4;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        if (isSkinTone(r, g, b)) {
          mask[y * downW + x] = 1;
        }
      }
    }

    // Connected components over the mask to approximate 1+ faces.
    const components: Array<{
      x: number;
      y: number;
      width: number;
      height: number;
      area: number;
      boxArea: number;
    }> = [];
    const stack: number[] = [];

    for (let idx = 0; idx < mask.length; idx++) {
      if (mask[idx] !== 1) continue;
      mask[idx] = 0;
      stack.length = 0;
      stack.push(idx);

      let minX = idx % downW;
      let maxX = minX;
      let minY = (idx / downW) | 0;
      let maxY = minY;
      let area = 0;

      while (stack.length) {
        const current = stack.pop() as number;
        area++;
        const cx = current % downW;
        const cy = (current / downW) | 0;

        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 4-neighborhood
        const left = current - 1;
        const right = current + 1;
        const up = current - downW;
        const down = current + downW;

        if (cx > 0 && mask[left] === 1) {
          mask[left] = 0;
          stack.push(left);
        }
        if (cx < downW - 1 && mask[right] === 1) {
          mask[right] = 0;
          stack.push(right);
        }
        if (cy > 0 && mask[up] === 1) {
          mask[up] = 0;
          stack.push(up);
        }
        if (cy < downH - 1 && mask[down] === 1) {
          mask[down] = 0;
          stack.push(down);
        }
      }

      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      const boxArea = w * h;
      const frameArea = downW * downH;
      const boxRatio = boxArea / frameArea;
      const density = boxArea > 0 ? area / boxArea : 0;
      const aspect = w / h;
      const centerY = minY + h / 2;

      // Filter likely face-ish blobs (heuristic).
      if (area < 40) continue; // ignore tiny noise
      if (boxRatio < 0.035 || boxRatio > 0.7) continue;
      if (density < 0.12) continue;
      // Extremely uniform "skin" blobs are often wood/walls; real faces usually contain non-skin features.
      if (density > 0.98) continue;
      if (w < 12 || h < 12) continue;
      if (aspect < 0.45 || aspect > 2.2) continue;
      // Ignore blobs very close to the bottom (often hands/arms)
      if (centerY > downH * 0.92) continue;

      components.push({ x: minX, y: minY, width: w, height: h, area, boxArea });
    }

    if (components.length === 0) return [];

    // Merge nearby blobs that likely belong to the same face.
    components.sort((a, b) => b.boxArea - a.boxArea);

    const mergePad = Math.max(4, Math.round(Math.min(downW, downH) * 0.08));
    const merged: Array<{ x: number; y: number; width: number; height: number; boxArea: number }> = [];

    const intersects = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) => {
      return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
      );
    };

    const expand = (box: { x: number; y: number; width: number; height: number }, pad: number) => ({
      x: box.x - pad,
      y: box.y - pad,
      width: box.width + pad * 2,
      height: box.height + pad * 2,
    });

    const union = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) => {
      const x1 = Math.min(a.x, b.x);
      const y1 = Math.min(a.y, b.y);
      const x2 = Math.max(a.x + a.width, b.x + b.width);
      const y2 = Math.max(a.y + a.height, b.y + b.height);
      return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
    };

    for (const c of components) {
      let mergedInto = -1;
      for (let i = 0; i < merged.length; i++) {
        if (intersects(expand(merged[i], mergePad), expand(c, mergePad))) {
          const u = union(merged[i], c);
          merged[i] = { ...u, boxArea: u.width * u.height };
          mergedInto = i;
          break;
        }
      }
      if (mergedInto === -1) {
        merged.push({ x: c.x, y: c.y, width: c.width, height: c.height, boxArea: c.boxArea });
      }
    }

    if (merged.length === 0) return [];

    // Be conservative: take the largest face, and only count a second face if it's reasonably large and separate.
    merged.sort((a, b) => b.boxArea - a.boxArea);
    const primary = merged[0];
    const selected: Array<{ x: number; y: number; width: number; height: number; boxArea: number }> = [primary];

    const primaryCenterX = primary.x + primary.width / 2;
    const primaryCenterY = primary.y + primary.height / 2;
    const primaryDiag = Math.hypot(primary.width, primary.height);

    for (let i = 1; i < merged.length; i++) {
      const c = merged[i];
      // Require at least 30% of primary size to avoid counting hands/skin patches as faces.
      if (c.boxArea < primary.boxArea * 0.3) continue;

      const cx = c.x + c.width / 2;
      const cy = c.y + c.height / 2;
      const dist = Math.hypot(cx - primaryCenterX, cy - primaryCenterY);
      if (dist < primaryDiag * 0.35) continue; // too close -> likely same face

      selected.push(c);
      break; // max 2 faces for stability
    }

    const scaleX = videoW / downW;
    const scaleY = videoH / downH;

    return selected.map((c) => ({
      boundingBox: {
        x: c.x * scaleX,
        y: c.y * scaleY,
        width: c.width * scaleX,
        height: c.height * scaleY,
      },
    }));
  }, [videoElement, isSkinTone]);

  // Main detection loop
  useEffect(() => {
    if (!enabled || !videoElement) return;

    const detect = async () => {
      if (detectionInFlightRef.current) return;
      detectionInFlightRef.current = true;

      try {
        let faces: DetectedFace[] = [];

        if (isSupported && detectorRef.current) {
          // When native FaceDetector is available, trust it for both face and no-face cases.
          // Fallback skin-tone blob detection is intentionally avoided here because it can
          // produce false positives (preventing reliable "no face" detection).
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
      } finally {
        detectionInFlightRef.current = false;
      }
    };

    // Start detection loop
    detect();
    intervalRef.current = setInterval(detect, detectionInterval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      detectionInFlightRef.current = false;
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
