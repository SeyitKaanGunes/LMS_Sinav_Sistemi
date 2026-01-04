/**
 * Optical Mark Recognition (OMR) Library
 * Processes scanned answer sheets and detects filled bubbles
 */

export interface Point {
  x: number;
  y: number;
}

export interface BubblePosition {
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DetectedBubble extends BubblePosition {
  filled: boolean;
  confidence: number;
  fillRatio: number;
}

export interface OMRConfig {
  rows: number;           // Number of questions
  cols: number;           // Number of options per question (e.g., 4 for A,B,C,D)
  bubbleWidth: number;    // Expected bubble width in pixels
  bubbleHeight: number;   // Expected bubble height in pixels
  fillThreshold: number;  // Minimum fill ratio to consider filled (0-1)
  rowSpacing: number;     // Pixels between rows
  colSpacing: number;     // Pixels between columns
  startX: number;         // X offset for first bubble
  startY: number;         // Y offset for first bubble
}

export interface OMRResult {
  answers: (string | null)[];  // Array of answers (A, B, C, D, or null)
  rawResults: DetectedBubble[][];
  confidence: number;
  multipleAnswers: number[];   // Question indices with multiple answers
  noAnswer: number[];          // Question indices with no answer
  processedAt: Date;
}

export interface Corner {
  topLeft: Point;
  topRight: Point;
  bottomLeft: Point;
  bottomRight: Point;
}

export interface FormTemplate {
  id: string;
  name: string;
  config: OMRConfig;
  markers: MarkerConfig;
}

export interface MarkerConfig {
  // Alignment markers (black squares) positions relative to form
  topLeft: { x: number; y: number; size: number };
  topRight: { x: number; y: number; size: number };
  bottomLeft: { x: number; y: number; size: number };
  bottomRight: { x: number; y: number; size: number };
}

// Default configuration for a standard answer sheet
export const DEFAULT_CONFIG: OMRConfig = {
  rows: 20,
  cols: 4,
  bubbleWidth: 30,
  bubbleHeight: 20,
  fillThreshold: 0.4,
  rowSpacing: 35,
  colSpacing: 40,
  startX: 100,
  startY: 150,
};

// Standard form templates
export const FORM_TEMPLATES: FormTemplate[] = [
  {
    id: 'standard-20',
    name: '20 Soruluk Standart Form',
    config: {
      rows: 20,
      cols: 4,
      bubbleWidth: 30,
      bubbleHeight: 20,
      fillThreshold: 0.4,
      rowSpacing: 35,
      colSpacing: 40,
      startX: 100,
      startY: 150,
    },
    markers: {
      topLeft: { x: 20, y: 20, size: 30 },
      topRight: { x: 570, y: 20, size: 30 },
      bottomLeft: { x: 20, y: 800, size: 30 },
      bottomRight: { x: 570, y: 800, size: 30 },
    },
  },
  {
    id: 'standard-50',
    name: '50 Soruluk Standart Form',
    config: {
      rows: 50,
      cols: 5,
      bubbleWidth: 25,
      bubbleHeight: 18,
      fillThreshold: 0.4,
      rowSpacing: 28,
      colSpacing: 35,
      startX: 80,
      startY: 120,
    },
    markers: {
      topLeft: { x: 20, y: 20, size: 25 },
      topRight: { x: 580, y: 20, size: 25 },
      bottomLeft: { x: 20, y: 1400, size: 25 },
      bottomRight: { x: 580, y: 1400, size: 25 },
    },
  },
  {
    id: 'standard-100',
    name: '100 Soruluk Standart Form',
    config: {
      rows: 100,
      cols: 5,
      bubbleWidth: 22,
      bubbleHeight: 16,
      fillThreshold: 0.4,
      rowSpacing: 24,
      colSpacing: 32,
      startX: 70,
      startY: 100,
    },
    markers: {
      topLeft: { x: 15, y: 15, size: 22 },
      topRight: { x: 585, y: 15, size: 22 },
      bottomLeft: { x: 15, y: 2400, size: 22 },
      bottomRight: { x: 585, y: 2400, size: 22 },
    },
  },
];

/**
 * Convert option index to letter (0 -> A, 1 -> B, etc.)
 */
export function indexToLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/**
 * Convert letter to option index (A -> 0, B -> 1, etc.)
 */
export function letterToIndex(letter: string): number {
  return letter.toUpperCase().charCodeAt(0) - 65;
}

/**
 * Calculate Euclidean distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
}

/**
 * Calculate perspective transform matrix from 4 corners
 */
export function getPerspectiveTransform(
  src: Corner,
  dst: Corner
): number[][] {
  // Create transformation matrix for perspective correction
  // This is a simplified version - in production, use a proper matrix library
  const srcPoints = [src.topLeft, src.topRight, src.bottomRight, src.bottomLeft];
  const dstPoints = [dst.topLeft, dst.topRight, dst.bottomRight, dst.bottomLeft];

  // Calculate homography matrix (3x3)
  // Using Direct Linear Transform (DLT) algorithm
  const matrix: number[][] = [];

  for (let i = 0; i < 4; i++) {
    const x = srcPoints[i].x;
    const y = srcPoints[i].y;
    const X = dstPoints[i].x;
    const Y = dstPoints[i].y;

    matrix.push([-x, -y, -1, 0, 0, 0, x * X, y * X, X]);
    matrix.push([0, 0, 0, -x, -y, -1, x * Y, y * Y, Y]);
  }

  return matrix;
}

/**
 * Apply perspective transform to a point
 */
export function transformPoint(point: Point, matrix: number[][]): Point {
  // Simplified transform - in production use proper matrix multiplication
  return point; // Placeholder
}

/**
 * Detect alignment markers (black squares) in the image
 */
export function detectMarkers(
  imageData: Uint8Array,
  width: number,
  height: number,
  markerConfig: MarkerConfig
): Corner | null {
  // Look for black squares at expected positions
  // Returns detected corners or null if not found

  const threshold = 50; // Grayscale threshold for black
  const tolerance = 50; // Position tolerance in pixels

  const checkMarker = (expectedX: number, expectedY: number, size: number): Point | null => {
    // Search in area around expected position
    for (let dy = -tolerance; dy <= tolerance; dy += 5) {
      for (let dx = -tolerance; dx <= tolerance; dx += 5) {
        const x = expectedX + dx;
        const y = expectedY + dy;

        if (x < 0 || y < 0 || x + size >= width || y + size >= height) continue;

        // Check if this area is mostly black
        let blackPixels = 0;
        let totalPixels = 0;

        for (let py = 0; py < size; py++) {
          for (let px = 0; px < size; px++) {
            const idx = ((y + py) * width + (x + px)) * 4;
            const gray = (imageData[idx] + imageData[idx + 1] + imageData[idx + 2]) / 3;
            if (gray < threshold) blackPixels++;
            totalPixels++;
          }
        }

        const blackRatio = blackPixels / totalPixels;
        if (blackRatio > 0.7) {
          return { x: x + size / 2, y: y + size / 2 };
        }
      }
    }
    return null;
  };

  const topLeft = checkMarker(markerConfig.topLeft.x, markerConfig.topLeft.y, markerConfig.topLeft.size);
  const topRight = checkMarker(markerConfig.topRight.x, markerConfig.topRight.y, markerConfig.topRight.size);
  const bottomLeft = checkMarker(markerConfig.bottomLeft.x, markerConfig.bottomLeft.y, markerConfig.bottomLeft.size);
  const bottomRight = checkMarker(markerConfig.bottomRight.x, markerConfig.bottomRight.y, markerConfig.bottomRight.size);

  if (topLeft && topRight && bottomLeft && bottomRight) {
    return { topLeft, topRight, bottomLeft, bottomRight };
  }

  return null;
}

/**
 * Detect corner points of the answer sheet using edge detection
 */
export function detectCorners(
  imageData: Uint8Array,
  width: number,
  height: number
): Corner | null {
  // Simple corner detection using contour analysis
  // Find the largest quadrilateral in the image

  // Convert to grayscale and apply threshold
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = imageData[i * 4];
    const g = imageData[i * 4 + 1];
    const b = imageData[i * 4 + 2];
    gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
  }

  // Apply Sobel edge detection
  const edges = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = y * width + x;

      // Sobel X
      const gx =
        -gray[(y - 1) * width + (x - 1)] + gray[(y - 1) * width + (x + 1)] +
        -2 * gray[y * width + (x - 1)] + 2 * gray[y * width + (x + 1)] +
        -gray[(y + 1) * width + (x - 1)] + gray[(y + 1) * width + (x + 1)];

      // Sobel Y
      const gy =
        -gray[(y - 1) * width + (x - 1)] - 2 * gray[(y - 1) * width + x] - gray[(y - 1) * width + (x + 1)] +
        gray[(y + 1) * width + (x - 1)] + 2 * gray[(y + 1) * width + x] + gray[(y + 1) * width + (x + 1)];

      const magnitude = Math.sqrt(gx * gx + gy * gy);
      edges[idx] = magnitude > 50 ? 255 : 0;
    }
  }

  // Find corner candidates using Harris corner detection (simplified)
  const corners: Point[] = [];
  const windowSize = 20;
  const step = 10;

  // Scan corners of the image
  const regions = [
    { startX: 0, endX: width / 4, startY: 0, endY: height / 4 }, // Top-left
    { startX: (3 * width) / 4, endX: width, startY: 0, endY: height / 4 }, // Top-right
    { startX: 0, endX: width / 4, startY: (3 * height) / 4, endY: height }, // Bottom-left
    { startX: (3 * width) / 4, endX: width, startY: (3 * height) / 4, endY: height }, // Bottom-right
  ];

  for (const region of regions) {
    let maxResponse = 0;
    let bestCorner: Point | null = null;

    for (let y = region.startY; y < region.endY - windowSize; y += step) {
      for (let x = region.startX; x < region.endX - windowSize; x += step) {
        let edgeCount = 0;
        for (let dy = 0; dy < windowSize; dy++) {
          for (let dx = 0; dx < windowSize; dx++) {
            if (edges[(y + dy) * width + (x + dx)] > 0) edgeCount++;
          }
        }

        if (edgeCount > maxResponse) {
          maxResponse = edgeCount;
          bestCorner = { x: x + windowSize / 2, y: y + windowSize / 2 };
        }
      }
    }

    if (bestCorner) {
      corners.push(bestCorner);
    }
  }

  if (corners.length === 4) {
    // Sort corners: top-left, top-right, bottom-left, bottom-right
    corners.sort((a, b) => a.y - b.y);
    const topCorners = corners.slice(0, 2).sort((a, b) => a.x - b.x);
    const bottomCorners = corners.slice(2, 4).sort((a, b) => a.x - b.x);

    return {
      topLeft: topCorners[0],
      topRight: topCorners[1],
      bottomLeft: bottomCorners[0],
      bottomRight: bottomCorners[1],
    };
  }

  return null;
}

/**
 * Analyze a bubble region to determine if it's filled
 */
export function analyzeBubble(
  imageData: Uint8Array,
  width: number,
  x: number,
  y: number,
  bubbleWidth: number,
  bubbleHeight: number
): { filled: boolean; confidence: number; fillRatio: number } {
  const threshold = 128; // Grayscale threshold
  let darkPixels = 0;
  let totalPixels = 0;

  // Sample pixels in the bubble region
  for (let dy = 0; dy < bubbleHeight; dy++) {
    for (let dx = 0; dx < bubbleWidth; dx++) {
      const px = Math.floor(x + dx);
      const py = Math.floor(y + dy);
      const idx = (py * width + px) * 4;

      if (idx >= 0 && idx < imageData.length - 3) {
        const gray = (imageData[idx] + imageData[idx + 1] + imageData[idx + 2]) / 3;
        if (gray < threshold) darkPixels++;
        totalPixels++;
      }
    }
  }

  const fillRatio = darkPixels / totalPixels;

  // Calculate confidence based on how clearly filled/empty the bubble is
  // High confidence if fillRatio is close to 0 (clearly empty) or > threshold (clearly filled)
  const filled = fillRatio > 0.4;
  const confidence = filled
    ? Math.min(1, (fillRatio - 0.4) / 0.3) // Confidence increases as fillRatio goes above 0.4
    : Math.min(1, (0.4 - fillRatio) / 0.3); // Confidence increases as fillRatio goes below 0.4

  return { filled, confidence, fillRatio };
}

/**
 * Process an image and detect all bubbles
 */
export function processOMRSheet(
  imageData: Uint8Array,
  width: number,
  height: number,
  config: OMRConfig = DEFAULT_CONFIG
): OMRResult {
  const results: DetectedBubble[][] = [];
  const answers: (string | null)[] = [];
  const multipleAnswers: number[] = [];
  const noAnswer: number[] = [];
  let totalConfidence = 0;
  let totalBubbles = 0;

  // Process each row (question)
  for (let row = 0; row < config.rows; row++) {
    const rowResults: DetectedBubble[] = [];
    let filledCount = 0;
    let filledIndex = -1;

    // Process each column (option)
    for (let col = 0; col < config.cols; col++) {
      const x = config.startX + col * config.colSpacing;
      const y = config.startY + row * config.rowSpacing;

      const analysis = analyzeBubble(
        imageData,
        width,
        x,
        y,
        config.bubbleWidth,
        config.bubbleHeight
      );

      const bubble: DetectedBubble = {
        row,
        col,
        x,
        y,
        width: config.bubbleWidth,
        height: config.bubbleHeight,
        filled: analysis.filled,
        confidence: analysis.confidence,
        fillRatio: analysis.fillRatio,
      };

      rowResults.push(bubble);
      totalConfidence += analysis.confidence;
      totalBubbles++;

      if (analysis.filled) {
        filledCount++;
        filledIndex = col;
      }
    }

    results.push(rowResults);

    // Determine answer for this row
    if (filledCount === 0) {
      answers.push(null);
      noAnswer.push(row);
    } else if (filledCount === 1) {
      answers.push(indexToLetter(filledIndex));
    } else {
      // Multiple answers - pick the one with highest fill ratio
      const maxFill = Math.max(...rowResults.map(b => b.fillRatio));
      const bestBubble = rowResults.find(b => b.fillRatio === maxFill);
      answers.push(bestBubble ? indexToLetter(bestBubble.col) : null);
      multipleAnswers.push(row);
    }
  }

  return {
    answers,
    rawResults: results,
    confidence: totalBubbles > 0 ? totalConfidence / totalBubbles : 0,
    multipleAnswers,
    noAnswer,
    processedAt: new Date(),
  };
}

/**
 * Compare OMR results with answer key
 */
export function gradeOMRResults(
  omrResult: OMRResult,
  answerKey: string[]
): {
  score: number;
  total: number;
  percentage: number;
  correct: number[];
  incorrect: number[];
  unanswered: number[];
} {
  const correct: number[] = [];
  const incorrect: number[] = [];
  const unanswered: number[] = [];

  const total = Math.min(omrResult.answers.length, answerKey.length);

  for (let i = 0; i < total; i++) {
    if (omrResult.answers[i] === null) {
      unanswered.push(i);
    } else if (omrResult.answers[i] === answerKey[i]) {
      correct.push(i);
    } else {
      incorrect.push(i);
    }
  }

  return {
    score: correct.length,
    total,
    percentage: total > 0 ? (correct.length / total) * 100 : 0,
    correct,
    incorrect,
    unanswered,
  };
}

/**
 * Export OMR results to JSON format
 */
export function exportToJSON(
  result: OMRResult,
  metadata?: {
    studentId?: string;
    studentName?: string;
    examId?: string;
    examName?: string;
  }
): string {
  return JSON.stringify({
    metadata: {
      ...metadata,
      processedAt: result.processedAt.toISOString(),
      confidence: result.confidence,
    },
    answers: result.answers.map((answer, index) => ({
      question: index + 1,
      answer,
      hasMultipleMarks: result.multipleAnswers.includes(index),
      isUnanswered: result.noAnswer.includes(index),
    })),
    summary: {
      totalQuestions: result.answers.length,
      answered: result.answers.filter(a => a !== null).length,
      unanswered: result.noAnswer.length,
      multipleMarks: result.multipleAnswers.length,
    },
  }, null, 2);
}
