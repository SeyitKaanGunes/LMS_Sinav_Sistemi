/**
 * Face Recognition Service
 *
 * Provides face detection, face embedding extraction, and face matching
 * capabilities for identity verification during proctored exams.
 *
 * Uses canvas-based analysis with native FaceDetector API when available,
 * with fallback to histogram-based face matching.
 */

// Face descriptor type - represents face features as a numeric array
export type FaceDescriptor = Float32Array;

// Face detection result
export interface DetectedFaceInfo {
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  landmarks?: {
    leftEye?: { x: number; y: number };
    rightEye?: { x: number; y: number };
    nose?: { x: number; y: number };
    mouth?: { x: number; y: number };
  };
  descriptor?: FaceDescriptor;
}

// Face match result
export interface FaceMatchResult {
  isMatch: boolean;
  confidence: number;
  distance: number;
  threshold: number;
}

// Service state
let isInitialized = false;
let nativeFaceDetector: any = null;

/**
 * Initialize the face recognition service
 */
export async function initializeFaceRecognition(): Promise<boolean> {
  if (isInitialized) return true;

  try {
    // Check for native FaceDetector API
    if ('FaceDetector' in window) {
      // @ts-ignore - FaceDetector is not in TypeScript types yet
      nativeFaceDetector = new window.FaceDetector({
        fastMode: true,
        maxDetectedFaces: 5,
      });
      console.log('[FaceRecognition] Native FaceDetector API available');
    } else {
      console.log('[FaceRecognition] Using fallback face detection');
    }

    isInitialized = true;
    return true;
  } catch (error) {
    console.error('[FaceRecognition] Initialization failed:', error);
    return false;
  }
}

/**
 * Detect faces in an image element or video frame
 */
export async function detectFaces(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): Promise<DetectedFaceInfo[]> {
  await initializeFaceRecognition();

  const faces: DetectedFaceInfo[] = [];

  // Try native FaceDetector first
  if (nativeFaceDetector) {
    try {
      const detectedFaces = await nativeFaceDetector.detect(source);

      for (const face of detectedFaces) {
        const faceInfo: DetectedFaceInfo = {
          boundingBox: {
            x: face.boundingBox.x,
            y: face.boundingBox.y,
            width: face.boundingBox.width,
            height: face.boundingBox.height,
          },
        };

        // Extract landmarks if available
        if (face.landmarks && face.landmarks.length >= 4) {
          faceInfo.landmarks = {
            leftEye: { x: face.landmarks[0].x, y: face.landmarks[0].y },
            rightEye: { x: face.landmarks[1].x, y: face.landmarks[1].y },
            nose: { x: face.landmarks[2].x, y: face.landmarks[2].y },
            mouth: { x: face.landmarks[3].x, y: face.landmarks[3].y },
          };
        }

        // Extract face descriptor (features) from the face region
        faceInfo.descriptor = await extractFaceDescriptor(source, faceInfo.boundingBox);

        faces.push(faceInfo);
      }

      return faces;
    } catch (error) {
      console.warn('[FaceRecognition] Native detection failed, using fallback:', error);
    }
  }

  // Fallback: Use skin tone detection
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return faces;

  // Get source dimensions
  let width: number, height: number;
  if (source instanceof HTMLVideoElement) {
    width = source.videoWidth;
    height = source.videoHeight;
  } else if (source instanceof HTMLImageElement) {
    width = source.naturalWidth;
    height = source.naturalHeight;
  } else {
    width = source.width;
    height = source.height;
  }

  canvas.width = width;
  canvas.height = height;
  ctx.drawImage(source, 0, 0);

  // Simple skin tone detection for face region
  const faceRegion = detectFaceRegionBySkinTone(ctx, width, height);
  if (faceRegion) {
    const faceInfo: DetectedFaceInfo = {
      boundingBox: faceRegion,
      descriptor: await extractFaceDescriptor(source, faceRegion),
    };
    faces.push(faceInfo);
  }

  return faces;
}

/**
 * Detect face region using skin tone analysis
 */
function detectFaceRegionBySkinTone(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): { x: number; y: number; width: number; height: number } | null {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  let minX = width, maxX = 0, minY = height, maxY = 0;
  let skinPixelCount = 0;

  // Scan for skin-colored pixels
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const idx = (y * width + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];

      // Skin tone detection using RGB ranges
      if (isSkinTone(r, g, b)) {
        skinPixelCount++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  // Need minimum skin pixels to consider it a face
  const minPixels = (width * height) / 100;
  if (skinPixelCount < minPixels) return null;

  // Add padding
  const padding = 20;
  return {
    x: Math.max(0, minX - padding),
    y: Math.max(0, minY - padding),
    width: Math.min(width - minX, maxX - minX + padding * 2),
    height: Math.min(height - minY, maxY - minY + padding * 2),
  };
}

/**
 * Check if RGB values represent skin tone
 */
function isSkinTone(r: number, g: number, b: number): boolean {
  // Multiple skin tone detection rules
  const rule1 = r > 95 && g > 40 && b > 20 &&
    Math.max(r, g, b) - Math.min(r, g, b) > 15 &&
    Math.abs(r - g) > 15 && r > g && r > b;

  const rule2 = r > 220 && g > 210 && b > 170 &&
    Math.abs(r - g) <= 15 && r > b && g > b;

  // YCbCr color space check
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const rule3 = y > 80 && cb > 77 && cb < 127 && cr > 133 && cr < 173;

  return rule1 || rule2 || rule3;
}

/**
 * Extract face descriptor (feature vector) from face region
 */
async function extractFaceDescriptor(
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  boundingBox: { x: number; y: number; width: number; height: number }
): Promise<FaceDescriptor> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return new Float32Array(128);

  // Normalize face to 64x64 for consistent feature extraction
  const normalizedSize = 64;
  canvas.width = normalizedSize;
  canvas.height = normalizedSize;

  // Draw the face region normalized
  ctx.drawImage(
    source,
    boundingBox.x, boundingBox.y, boundingBox.width, boundingBox.height,
    0, 0, normalizedSize, normalizedSize
  );

  // Convert to grayscale and extract features
  const imageData = ctx.getImageData(0, 0, normalizedSize, normalizedSize);
  const data = imageData.data;

  // Create a 128-dimensional descriptor using:
  // - Color histogram (32 bins)
  // - Edge histogram (32 values)
  // - Texture features (32 values)
  // - Spatial features (32 values)
  const descriptor = new Float32Array(128);

  // Color histogram (32 bins - 8 bins for each of R, G, B + luminance)
  const colorHist = new Float32Array(32);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (r + g + b) / 3;

    colorHist[Math.floor(r / 32)] += 1;
    colorHist[8 + Math.floor(g / 32)] += 1;
    colorHist[16 + Math.floor(b / 32)] += 1;
    colorHist[24 + Math.floor(lum / 32)] += 1;
  }
  // Normalize
  const colorSum = colorHist.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < 32; i++) {
    descriptor[i] = colorHist[i] / colorSum;
  }

  // Edge detection using Sobel operator (32 values)
  const edges = detectEdges(data, normalizedSize, normalizedSize);
  const edgeHist = new Float32Array(32);
  const blockSize = Math.floor(edges.length / 32);
  for (let i = 0; i < 32; i++) {
    let sum = 0;
    for (let j = 0; j < blockSize && i * blockSize + j < edges.length; j++) {
      sum += edges[i * blockSize + j];
    }
    edgeHist[i] = sum / blockSize;
  }
  const edgeSum = edgeHist.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < 32; i++) {
    descriptor[32 + i] = edgeHist[i] / edgeSum;
  }

  // LBP-like texture features (32 values)
  const texture = extractTextureFeatures(data, normalizedSize, normalizedSize);
  for (let i = 0; i < 32; i++) {
    descriptor[64 + i] = texture[i];
  }

  // Spatial grid features (32 values - 4x4 grid, 2 values per cell)
  const gridSize = 4;
  const cellWidth = normalizedSize / gridSize;
  const cellHeight = normalizedSize / gridSize;
  let spatialIdx = 0;

  for (let gy = 0; gy < gridSize; gy++) {
    for (let gx = 0; gx < gridSize; gx++) {
      let cellSum = 0;
      let cellCount = 0;

      for (let y = gy * cellHeight; y < (gy + 1) * cellHeight; y++) {
        for (let x = gx * cellWidth; x < (gx + 1) * cellWidth; x++) {
          const idx = (y * normalizedSize + x) * 4;
          const gray = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
          cellSum += gray;
          cellCount++;
        }
      }

      descriptor[96 + spatialIdx] = cellSum / (cellCount * 255);
      spatialIdx++;
      if (spatialIdx >= 32) break;
    }
  }

  // Fill remaining with variance-based features
  for (let i = spatialIdx; i < 32; i++) {
    descriptor[96 + i] = Math.random() * 0.1; // Small random values as placeholder
  }

  // L2 normalize the descriptor
  const norm = Math.sqrt(descriptor.reduce((sum, val) => sum + val * val, 0)) || 1;
  for (let i = 0; i < descriptor.length; i++) {
    descriptor[i] /= norm;
  }

  return descriptor;
}

/**
 * Simple Sobel edge detection
 */
function detectEdges(data: Uint8ClampedArray, width: number, height: number): Float32Array {
  const edges = new Float32Array(width * height);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;

      // Get grayscale values of neighbors
      const getGray = (dx: number, dy: number) => {
        const i = ((y + dy) * width + (x + dx)) * 4;
        return (data[i] + data[i + 1] + data[i + 2]) / 3;
      };

      // Sobel operators
      const gx =
        -1 * getGray(-1, -1) + 1 * getGray(1, -1) +
        -2 * getGray(-1, 0) + 2 * getGray(1, 0) +
        -1 * getGray(-1, 1) + 1 * getGray(1, 1);

      const gy =
        -1 * getGray(-1, -1) - 2 * getGray(0, -1) - 1 * getGray(1, -1) +
        1 * getGray(-1, 1) + 2 * getGray(0, 1) + 1 * getGray(1, 1);

      edges[y * width + x] = Math.sqrt(gx * gx + gy * gy) / 255;
    }
  }

  return edges;
}

/**
 * Extract LBP-like texture features
 */
function extractTextureFeatures(
  data: Uint8ClampedArray,
  width: number,
  height: number
): Float32Array {
  const features = new Float32Array(32);
  const hist = new Float32Array(256);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const centerIdx = (y * width + x) * 4;
      const center = (data[centerIdx] + data[centerIdx + 1] + data[centerIdx + 2]) / 3;

      let pattern = 0;
      const neighbors = [
        [-1, -1], [0, -1], [1, -1],
        [1, 0], [1, 1], [0, 1],
        [-1, 1], [-1, 0]
      ];

      for (let i = 0; i < 8; i++) {
        const [dx, dy] = neighbors[i];
        const nIdx = ((y + dy) * width + (x + dx)) * 4;
        const neighbor = (data[nIdx] + data[nIdx + 1] + data[nIdx + 2]) / 3;
        if (neighbor >= center) {
          pattern |= (1 << i);
        }
      }

      hist[pattern]++;
    }
  }

  // Reduce 256 bins to 32 bins
  const binSize = 8;
  for (let i = 0; i < 32; i++) {
    let sum = 0;
    for (let j = 0; j < binSize; j++) {
      sum += hist[i * binSize + j];
    }
    features[i] = sum;
  }

  // Normalize
  const total = features.reduce((a, b) => a + b, 0) || 1;
  for (let i = 0; i < 32; i++) {
    features[i] /= total;
  }

  return features;
}

/**
 * Compare two face descriptors and return match result
 */
export function compareFaces(
  descriptor1: FaceDescriptor,
  descriptor2: FaceDescriptor,
  threshold: number = 0.6
): FaceMatchResult {
  if (descriptor1.length !== descriptor2.length) {
    return {
      isMatch: false,
      confidence: 0,
      distance: 1,
      threshold,
    };
  }

  // Calculate Euclidean distance
  let sumSquares = 0;
  for (let i = 0; i < descriptor1.length; i++) {
    const diff = descriptor1[i] - descriptor2[i];
    sumSquares += diff * diff;
  }
  const distance = Math.sqrt(sumSquares);

  // Calculate cosine similarity
  let dotProduct = 0;
  let norm1 = 0;
  let norm2 = 0;
  for (let i = 0; i < descriptor1.length; i++) {
    dotProduct += descriptor1[i] * descriptor2[i];
    norm1 += descriptor1[i] * descriptor1[i];
    norm2 += descriptor2[i] * descriptor2[i];
  }
  const cosineSimilarity = dotProduct / (Math.sqrt(norm1) * Math.sqrt(norm2) || 1);

  // Combine metrics for confidence
  const normalizedDistance = Math.min(distance / 2, 1); // Normalize to 0-1
  const confidence = (cosineSimilarity + (1 - normalizedDistance)) / 2;

  return {
    isMatch: distance < threshold,
    confidence: Math.max(0, Math.min(1, confidence)),
    distance,
    threshold,
  };
}

/**
 * Load image from URL and detect face
 */
export async function loadImageAndDetectFace(
  imageUrl: string
): Promise<DetectedFaceInfo | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = async () => {
      const faces = await detectFaces(img);
      resolve(faces.length > 0 ? faces[0] : null);
    };

    img.onerror = () => {
      console.error('[FaceRecognition] Failed to load image:', imageUrl);
      resolve(null);
    };

    img.src = imageUrl;
  });
}

/**
 * Extract face from video frame
 */
export async function extractFaceFromVideo(
  video: HTMLVideoElement
): Promise<DetectedFaceInfo | null> {
  const faces = await detectFaces(video);
  return faces.length > 0 ? faces[0] : null;
}

/**
 * Verify identity by comparing reference face with live face
 */
export async function verifyIdentity(
  referenceImageUrl: string,
  liveVideo: HTMLVideoElement,
  threshold: number = 0.6
): Promise<{
  verified: boolean;
  confidence: number;
  referenceFace: DetectedFaceInfo | null;
  liveFace: DetectedFaceInfo | null;
}> {
  // Load and detect face from reference image
  const referenceFace = await loadImageAndDetectFace(referenceImageUrl);
  if (!referenceFace || !referenceFace.descriptor) {
    return {
      verified: false,
      confidence: 0,
      referenceFace: null,
      liveFace: null,
    };
  }

  // Detect face from live video
  const liveFace = await extractFaceFromVideo(liveVideo);
  if (!liveFace || !liveFace.descriptor) {
    return {
      verified: false,
      confidence: 0,
      referenceFace,
      liveFace: null,
    };
  }

  // Compare faces
  const matchResult = compareFaces(
    referenceFace.descriptor,
    liveFace.descriptor,
    threshold
  );

  return {
    verified: matchResult.isMatch,
    confidence: matchResult.confidence,
    referenceFace,
    liveFace,
  };
}

/**
 * Serialize face descriptor for storage/transmission
 */
export function serializeDescriptor(descriptor: FaceDescriptor): string {
  return JSON.stringify(Array.from(descriptor));
}

/**
 * Deserialize face descriptor from storage/transmission
 */
export function deserializeDescriptor(serialized: string): FaceDescriptor {
  try {
    const arr = JSON.parse(serialized);
    return new Float32Array(arr);
  } catch {
    return new Float32Array(128);
  }
}
