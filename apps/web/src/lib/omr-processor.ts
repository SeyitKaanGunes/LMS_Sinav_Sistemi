// OpenCV-based OMR Processing for Web
// Uses canvas API for image processing without heavy OpenCV dependency

import type { CalibrationConfig } from './omr-config';

export interface BubblePosition {
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface Point {
    x: number;
    y: number;
}

export interface OMRResult {
    booklet?: string;
    classNumber?: string;
    studentNumber?: string;
    answers: Array<{
        question: number;
        answer: string;
        confidence: number;
    }>;
    quality: {
        overall: number;
        alignment: number;
        clarity: number;
    };
}

export class OMRProcessor {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private calibration: CalibrationConfig | null = null;
    private perspectiveCorners: Point[] | null = null;

    constructor() {
        this.canvas = document.createElement('canvas');
        this.ctx = this.canvas.getContext('2d')!;
    }

    /**
     * Set corner points for perspective correction
     * Order: top-left, top-right, bottom-right, bottom-left
     */
    setPerspectiveCorners(corners: Point[] | null) {
        this.perspectiveCorners = corners;
    }

    /**
     * Set calibration config to use custom coordinates
     */
    setCalibration(config: CalibrationConfig | null) {
        this.calibration = config;
    }

    /**
     * Get perspective-corrected image as data URL
     * Call this after setting perspective corners to get the corrected image
     */
    async getCorrectedImage(imageUrl: string): Promise<string | null> {
        return new Promise((resolve) => {
            if (!this.perspectiveCorners || this.perspectiveCorners.length !== 4) {
                resolve(null);
                return;
            }

            const img = new Image();
            img.onload = () => {
                try {
                    this.applyPerspectiveCorrection(img);
                    const dataUrl = this.canvas.toDataURL('image/jpeg', 0.9);
                    resolve(dataUrl);
                } catch (error) {
                    console.error('Perspective correction error:', error);
                    resolve(null);
                }
            };
            img.onerror = () => resolve(null);
            img.src = imageUrl;
        });
    }

    /**
     * Process image and detect filled bubbles
     */
    async processImage(imageUrl: string): Promise<OMRResult> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
                try {
                    // Apply perspective correction if corners are set
                    if (this.perspectiveCorners && this.perspectiveCorners.length === 4) {
                        this.applyPerspectiveCorrection(img);
                    } else {
                        this.canvas.width = img.width;
                        this.canvas.height = img.height;
                        this.ctx.drawImage(img, 0, 0);
                    }

                    const imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);
                    const result = this.detectBubbles(imageData);
                    resolve(result);
                } catch (error) {
                    reject(error);
                }
            };
            img.onerror = reject;
            img.src = imageUrl;
        });
    }

    /**
     * Apply perspective correction using 4 corner points
     * Uses bilinear interpolation for smooth transformation
     */
    private applyPerspectiveCorrection(img: HTMLImageElement): void {
        const corners = this.perspectiveCorners!;

        // Calculate output dimensions based on the form aspect ratio (A4 ~ 1:1.414)
        const targetWidth = 800;
        const targetHeight = Math.round(targetWidth * 1.414);

        this.canvas.width = targetWidth;
        this.canvas.height = targetHeight;

        // Source corners (from user selection)
        const srcCorners = corners;

        // Destination corners (rectangular output)
        const dstCorners: Point[] = [
            { x: 0, y: 0 },                           // top-left
            { x: targetWidth, y: 0 },                 // top-right
            { x: targetWidth, y: targetHeight },      // bottom-right
            { x: 0, y: targetHeight }                 // bottom-left
        ];

        // Calculate perspective transform matrix
        const matrix = this.getPerspectiveTransform(srcCorners, dstCorners);

        // Create temporary canvas for source image
        const srcCanvas = document.createElement('canvas');
        srcCanvas.width = img.width;
        srcCanvas.height = img.height;
        const srcCtx = srcCanvas.getContext('2d')!;
        srcCtx.drawImage(img, 0, 0);
        const srcData = srcCtx.getImageData(0, 0, img.width, img.height);

        // Create output image data
        const dstData = this.ctx.createImageData(targetWidth, targetHeight);

        // Apply inverse transform for each destination pixel
        for (let dy = 0; dy < targetHeight; dy++) {
            for (let dx = 0; dx < targetWidth; dx++) {
                // Apply inverse perspective transform
                const srcPoint = this.applyPerspectiveMatrix(matrix, dx, dy);

                // Bilinear interpolation
                const sx = srcPoint.x;
                const sy = srcPoint.y;

                if (sx >= 0 && sx < img.width - 1 && sy >= 0 && sy < img.height - 1) {
                    const x0 = Math.floor(sx);
                    const y0 = Math.floor(sy);
                    const x1 = x0 + 1;
                    const y1 = y0 + 1;

                    const fx = sx - x0;
                    const fy = sy - y0;

                    for (let c = 0; c < 4; c++) {
                        const v00 = srcData.data[(y0 * img.width + x0) * 4 + c];
                        const v10 = srcData.data[(y0 * img.width + x1) * 4 + c];
                        const v01 = srcData.data[(y1 * img.width + x0) * 4 + c];
                        const v11 = srcData.data[(y1 * img.width + x1) * 4 + c];

                        const value = v00 * (1 - fx) * (1 - fy) +
                            v10 * fx * (1 - fy) +
                            v01 * (1 - fx) * fy +
                            v11 * fx * fy;

                        dstData.data[(dy * targetWidth + dx) * 4 + c] = value;
                    }
                }
            }
        }

        this.ctx.putImageData(dstData, 0, 0);
    }

    /**
     * Calculate perspective transform matrix (3x3 homography)
     */
    private getPerspectiveTransform(src: Point[], dst: Point[]): number[] {
        // Build the 8x8 matrix for solving homography
        const A: number[][] = [];
        const b: number[] = [];

        for (let i = 0; i < 4; i++) {
            const sx = src[i].x, sy = src[i].y;
            const dx = dst[i].x, dy = dst[i].y;

            A.push([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy]);
            A.push([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy]);
            b.push(sx);
            b.push(sy);
        }

        // Solve using Gaussian elimination
        const h = this.solveLinearSystem(A, b);

        // Return 3x3 matrix as flat array [h0, h1, h2, h3, h4, h5, h6, h7, 1]
        return [...h, 1];
    }

    /**
     * Apply perspective matrix to get source coordinates
     */
    private applyPerspectiveMatrix(H: number[], x: number, y: number): Point {
        const w = H[6] * x + H[7] * y + H[8];
        return {
            x: (H[0] * x + H[1] * y + H[2]) / w,
            y: (H[3] * x + H[4] * y + H[5]) / w
        };
    }

    /**
     * Solve linear system Ax = b using Gaussian elimination
     */
    private solveLinearSystem(A: number[][], b: number[]): number[] {
        const n = b.length;
        const augmented = A.map((row, i) => [...row, b[i]]);

        // Forward elimination
        for (let col = 0; col < n; col++) {
            // Find pivot
            let maxRow = col;
            for (let row = col + 1; row < n; row++) {
                if (Math.abs(augmented[row][col]) > Math.abs(augmented[maxRow][col])) {
                    maxRow = row;
                }
            }
            [augmented[col], augmented[maxRow]] = [augmented[maxRow], augmented[col]];

            // Eliminate
            for (let row = col + 1; row < n; row++) {
                const factor = augmented[row][col] / augmented[col][col];
                for (let j = col; j <= n; j++) {
                    augmented[row][j] -= factor * augmented[col][j];
                }
            }
        }

        // Back substitution
        const x = new Array(n).fill(0);
        for (let i = n - 1; i >= 0; i--) {
            x[i] = augmented[i][n];
            for (let j = i + 1; j < n; j++) {
                x[i] -= augmented[i][j] * x[j];
            }
            x[i] /= augmented[i][i];
        }

        return x;
    }

    /**
     * Auto-detect corner markers (black squares) in the image
     */
    async detectCorners(imageUrl: string): Promise<Point[] | null> {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                // Downscale for detection performance; scale results back to original image coords.
                const maxDim = 1200;
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                const scaledW = Math.max(1, Math.round(img.width * scale));
                const scaledH = Math.max(1, Math.round(img.height * scale));

                this.canvas.width = scaledW;
                this.canvas.height = scaledH;
                this.ctx.drawImage(img, 0, 0, scaledW, scaledH);

                const imageData = this.ctx.getImageData(0, 0, scaledW, scaledH);
                const grayData = this.toGrayscale(imageData);
                const baseThreshold = this.calculateOtsuThreshold(grayData);

                const tryThresholds = [baseThreshold, baseThreshold + 20, baseThreshold - 20, baseThreshold + 40, baseThreshold - 40]
                    .map((t) => Math.max(5, Math.min(250, t)));

                let corners: Point[] | null = null;
                for (const t of tryThresholds) {
                    const binaryData = this.applyThreshold(grayData, t);
                    corners = this.findCornerMarkers(binaryData, scaledW, scaledH);
                    if (corners) break;
                }

                if (!corners) return resolve(null);

                if (scale === 1) {
                    resolve(corners);
                    return;
                }

                const invScale = 1 / scale;
                resolve(
                    corners.map((c) => ({
                        x: c.x * invScale,
                        y: c.y * invScale,
                    }))
                );
            };
            img.onerror = () => resolve(null);
            img.src = imageUrl;
        });
    }

    /**
     * Find the 4 corner markers (black squares) in binary image
     * Turkish OMR forms have distinct black square markers at each corner
     */
    private findCornerMarkers(binaryData: Uint8ClampedArray, width: number, height: number): Point[] | null {
        const corners: Point[] = [];
        const minDim = Math.min(width, height);
        const expectedMarkerSide = Math.floor(minDim * 0.025); // ~2.5% of image size
        const minSide = Math.max(4, Math.floor(expectedMarkerSide * 0.6));
        const maxSide = Math.max(minSide + 2, Math.floor(expectedMarkerSide * 2.4));
        const searchMargin = Math.max(Math.floor(minDim * 0.18), maxSide * 3); // Search a bit wider; algorithm is stricter

        const visited = new Uint8Array(width * height);

        // Search regions for each corner
        const regions = [
            { name: 'top-left', x1: 0, y1: 0, x2: searchMargin, y2: searchMargin },
            { name: 'top-right', x1: width - searchMargin, y1: 0, x2: width, y2: searchMargin },
            { name: 'bottom-right', x1: width - searchMargin, y1: height - searchMargin, x2: width, y2: height },
            { name: 'bottom-left', x1: 0, y1: height - searchMargin, x2: searchMargin, y2: height }
        ];

        for (const region of regions) {
            const corner = this.findCornerMarkerInRegion(
                binaryData, width, height,
                region.x1, region.y1, region.x2, region.y2,
                minSide, maxSide,
                expectedMarkerSide,
                visited,
                region.name as any
            );

            // Be strict: wrong corners break perspective correction. If we can't find all 4 reliably,
            // fall back to manual selection in the UI.
            if (!corner) return null;
            corners.push(corner);
        }

        return corners.length === 4 ? corners : null;
    }

    /**
     * Find a corner marker in a region by extracting connected components of dark pixels
     * and choosing the most square, dense component closest to the expected corner.
     */
    private findCornerMarkerInRegion(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number,
        x1: number, y1: number,
        x2: number, y2: number,
        minSide: number,
        maxSide: number,
        expectedSide: number,
        visited: Uint8Array,
        cornerName: 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left'
    ): Point | null {
        const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
        const rx1 = clamp(Math.floor(x1), 0, width);
        const ry1 = clamp(Math.floor(y1), 0, height);
        const rx2 = clamp(Math.floor(x2), 0, width);
        const ry2 = clamp(Math.floor(y2), 0, height);
        if (rx2 <= rx1 || ry2 <= ry1) return null;

        const targetX = cornerName.includes('right') ? rx2 - 1 : rx1;
        const targetY = cornerName.includes('bottom') ? ry2 - 1 : ry1;

        const stack: number[] = [];
        let best: { x: number; y: number; score: number } | null = null;

        const maxDist = Math.hypot(rx2 - rx1, ry2 - ry1) || 1;

        for (let y = ry1; y < ry2; y++) {
            for (let x = rx1; x < rx2; x++) {
                const startIdx = y * width + x;
                if (visited[startIdx]) continue;
                if (binaryData[startIdx] !== 0) continue; // not dark

                visited[startIdx] = 1;
                stack.length = 0;
                stack.push(startIdx);

                let area = 0;
                let minX = x, maxX = x;
                let minY = y, maxY = y;

                while (stack.length) {
                    const current = stack.pop() as number;
                    area++;

                    const cx = current % width;
                    const cy = (current / width) | 0;

                    if (cx < minX) minX = cx;
                    if (cx > maxX) maxX = cx;
                    if (cy < minY) minY = cy;
                    if (cy > maxY) maxY = cy;

                    // 8-neighborhood improves robustness under noise / anti-aliasing.
                    for (let ny = cy - 1; ny <= cy + 1; ny++) {
                        if (ny < ry1 || ny >= ry2) continue;
                        for (let nx = cx - 1; nx <= cx + 1; nx++) {
                            if (nx < rx1 || nx >= rx2) continue;
                            const nIdx = ny * width + nx;
                            if (visited[nIdx]) continue;
                            if (binaryData[nIdx] !== 0) continue;
                            visited[nIdx] = 1;
                            stack.push(nIdx);
                        }
                    }
                }

                const boxW = maxX - minX + 1;
                const boxH = maxY - minY + 1;

                if (boxW < minSide || boxH < minSide) continue;
                if (boxW > maxSide || boxH > maxSide) continue;

                const aspect = boxW / boxH;
                if (aspect < 0.7 || aspect > 1.4) continue;

                const boxArea = boxW * boxH;
                const density = boxArea > 0 ? area / boxArea : 0;
                if (density < 0.35) continue;

                const centerX = minX + boxW / 2;
                const centerY = minY + boxH / 2;

                const dist = Math.hypot(centerX - targetX, centerY - targetY);
                const cornerScore = 1 - Math.min(1, dist / maxDist);
                if (cornerScore < 0.15) continue;

                const size = (boxW + boxH) / 2;
                const sizeScore = 1 - Math.min(1, Math.abs(size - expectedSide) / Math.max(1, expectedSide));

                // Multiply scores to favor candidates that are simultaneously dense, square-ish, and near the corner.
                const score = density * (0.6 + 0.4 * sizeScore) * (0.6 + 0.4 * cornerScore);

                if (!best || score > best.score) {
                    best = { x: centerX, y: centerY, score };
                }
            }
        }

        // Require a minimum score to avoid confidently returning wrong corners.
        if (!best || best.score < 0.25) return null;

        return { x: best.x, y: best.y };
    }

    /**
     * Detect filled bubbles from image data
     */
    private detectBubbles(imageData: ImageData): OMRResult {
        const { width, height } = imageData;

        // Convert to grayscale
        const grayData = this.toGrayscale(imageData);

        // Apply threshold
        const threshold = this.calculateOtsuThreshold(grayData);
        const binaryData = this.applyThreshold(grayData, threshold);

        // Detect answer bubbles (simplified grid detection)
        const answers = this.detectAnswerBubbles(binaryData, width, height);

        // Calculate quality metrics
        const quality = this.calculateQuality(binaryData, width, height);

        return {
            answers,
            quality,
            booklet: this.detectBooklet(binaryData, width, height),
            classNumber: '0000',
            studentNumber: '0000000000',
        };
    }

    /**
     * Convert image to grayscale
     */
    private toGrayscale(imageData: ImageData): Uint8ClampedArray {
        const { data, width, height } = imageData;
        const gray = new Uint8ClampedArray(width * height);

        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            gray[i / 4] = Math.floor(0.299 * r + 0.587 * g + 0.114 * b);
        }

        return gray;
    }

    /**
     * Calculate Otsu's threshold for binarization
     */
    private calculateOtsuThreshold(grayData: Uint8ClampedArray): number {
        const histogram = new Array(256).fill(0);

        // Build histogram
        for (let i = 0; i < grayData.length; i++) {
            histogram[grayData[i]]++;
        }

        const total = grayData.length;
        let sum = 0;
        for (let i = 0; i < 256; i++) {
            sum += i * histogram[i];
        }

        let sumB = 0;
        let wB = 0;
        let wF = 0;
        let maxVariance = 0;
        let threshold = 0;

        for (let i = 0; i < 256; i++) {
            wB += histogram[i];
            if (wB === 0) continue;

            wF = total - wB;
            if (wF === 0) break;

            sumB += i * histogram[i];
            const mB = sumB / wB;
            const mF = (sum - sumB) / wF;

            const variance = wB * wF * (mB - mF) * (mB - mF);

            if (variance > maxVariance) {
                maxVariance = variance;
                threshold = i;
            }
        }

        return threshold;
    }

    /**
     * Apply threshold to create binary image
     */
    private applyThreshold(grayData: Uint8ClampedArray, threshold: number): Uint8ClampedArray {
        const binary = new Uint8ClampedArray(grayData.length);

        for (let i = 0; i < grayData.length; i++) {
            binary[i] = grayData[i] < threshold ? 0 : 255;
        }

        return binary;
    }

    /**
   * Detect answer bubbles in a grid pattern
   * Calibrated for the actual form template
   * Includes skew compensation for rotated forms
   */
    private detectAnswerBubbles(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): Array<{ question: number; answer: string; confidence: number }> {
        const answers: Array<{ question: number; answer: string; confidence: number; }> = [];

        // Use calibration if available
        if (this.calibration) {
            const grid = this.calibration.calculatedGrid;
            const options = ['A', 'B', 'C', 'D', 'E'];
            let questionNum = 1;

            // Get skew compensation value
            const skew = grid.skewPerRow || 0;

            for (const col of grid.columns) {
                for (let row = 0; row < col.questions; row++) {
                    const y = grid.startY + row * grid.verticalSpacing;

                    // Apply skew compensation: X shifts as row increases
                    const skewOffset = row * skew;

                    let selectedOption = '';
                    let maxDarkness = 0;

                    for (let opt = 0; opt < 5; opt++) {
                        const x = col.startX + skewOffset + opt * grid.horizontalSpacing;
                        const darkness = this.getBubbleDarkness(binaryData, width, x, y, grid.bubbleSize);

                        // Threshold 0.55 - very high to ignore empty bubble outlines
                        if (darkness > 0.55 && darkness > maxDarkness) {
                            maxDarkness = darkness;
                            selectedOption = options[opt];
                        }
                    }

                    answers.push({
                        question: questionNum++,
                        answer: selectedOption || '',
                        confidence: maxDarkness,
                    });
                }
            }

            return answers;
        }

        // Fallback to default coordinates with SKEW COMPENSATION
        // The form may be slightly rotated, causing answers to shift horizontally as we go down

        const options = ['A', 'B', 'C', 'D', 'E'];

        // Detect skew by analyzing the form edges
        const skewInfo = this.detectFormSkew(binaryData, width, height);

        // For this specific form (Turkish OMR with 52 questions in single column):
        // - First answer column starts around 37% from left
        // - Each bubble is about 2.5% apart horizontally
        // - Vertical: starts at ~6.5%, each row ~1.54% apart
        // - 52 questions in single column, 5 options (A-E)

        // First column parameters (Q1-52)
        const col1StartX = 0.370;    // A bubble center for Q1
        const col1StartY = 0.065;    // Q1 row center
        const col1EndY = 0.86;       // Q52 row center (approximate)

        const numQuestions = 52;     // Fixed 52 questions
        const verticalSpacing = (col1EndY - col1StartY) / 51; // 52 rows, 51 gaps
        const horizontalSpacing = 0.025; // Space between A-B-C-D-E

        // Apply skew compensation per row
        const skewPerRow = skewInfo.pixelShiftPerRow / width;

        const bubbleSize = Math.floor(Math.min(width, height) * 0.014);

        console.log('Grid params:', {
            startX: col1StartX * width,
            startY: col1StartY * height,
            vSpacing: verticalSpacing * height,
            hSpacing: horizontalSpacing * width,
            bubbleSize,
            skewPerRow: skewPerRow * width
        });

        let questionNum = 1;
        const colBaseX = Math.floor(width * col1StartX);

        for (let row = 0; row < numQuestions; row++) {
            const y = Math.floor(height * (col1StartY + row * verticalSpacing));

            // Apply skew compensation: X shifts based on row number
            const skewOffset = Math.floor(row * skewPerRow * width);
            const rowStartX = colBaseX + skewOffset;

            let selectedOption = '';
            let maxDarkness = 0;
            const bubbleScores: { opt: string; darkness: number; x: number }[] = [];

            for (let opt = 0; opt < 5; opt++) {
                const x = rowStartX + Math.floor(opt * horizontalSpacing * width);
                const darkness = this.getBubbleDarkness(binaryData, width, x, y, bubbleSize);

                bubbleScores.push({ opt: options[opt], darkness, x });

                // Threshold: 55% for detection (very high to avoid false positives)
                if (darkness > 0.55 && darkness > maxDarkness) {
                    maxDarkness = darkness;
                    selectedOption = options[opt];
                }
            }

            // Debug: log first few questions
            if (row < 5) {
                console.log(`Q${questionNum}: y=${y}, scores=`, bubbleScores.map(b => `${b.opt}:${(b.darkness * 100).toFixed(0)}%`).join(' '));
            }

            answers.push({
                question: questionNum++,
                answer: selectedOption || '',
                confidence: maxDarkness,
            });
        }

        return answers;
    }

    /**
     * Detect form skew by analyzing multiple reference points
     */
    private detectFormSkew(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): { angle: number; pixelShiftPerRow: number } {
        // Find the left edge of the answer area at top and bottom
        const topY = Math.floor(height * 0.07);
        const bottomY = Math.floor(height * 0.43);
        const searchStartX = Math.floor(width * 0.33); // Adjusted for new column position
        const searchEndX = Math.floor(width * 0.42);   // Adjusted for new column position

        // Find first dark region (answer bubbles) at top row
        let topEdgeX = -1;
        for (let x = searchStartX; x < searchEndX; x++) {
            let darkCount = 0;
            for (let dy = -5; dy <= 5; dy++) {
                const idx = (topY + dy) * width + x;
                if (idx >= 0 && idx < binaryData.length && binaryData[idx] === 0) {
                    darkCount++;
                }
            }
            if (darkCount > 3) {
                topEdgeX = x;
                break;
            }
        }

        // Find first dark region at bottom row
        let bottomEdgeX = -1;
        for (let x = searchStartX; x < searchEndX; x++) {
            let darkCount = 0;
            for (let dy = -5; dy <= 5; dy++) {
                const idx = (bottomY + dy) * width + x;
                if (idx >= 0 && idx < binaryData.length && binaryData[idx] === 0) {
                    darkCount++;
                }
            }
            if (darkCount > 3) {
                bottomEdgeX = x;
                break;
            }
        }

        if (topEdgeX === -1 || bottomEdgeX === -1) {
            console.log('Could not detect skew edges, using default');
            return { angle: 0, pixelShiftPerRow: 0 };
        }

        const deltaX = bottomEdgeX - topEdgeX;
        const deltaY = bottomY - topY;
        const numRows = 25; // Approximate rows between top and bottom
        const pixelShiftPerRow = deltaX / numRows;

        const angleRad = Math.atan2(deltaX, deltaY);
        const angleDeg = angleRad * (180 / Math.PI);

        console.log(`Skew detection: topX=${topEdgeX}, bottomX=${bottomEdgeX}, shift=${deltaX}px over ${numRows} rows = ${pixelShiftPerRow.toFixed(2)}px/row`);

        return {
            angle: angleDeg,
            pixelShiftPerRow: Math.max(-5, Math.min(5, pixelShiftPerRow)) // Clamp to reasonable range
        };
    }

    /**
     * Detect the skew angle of the form by analyzing vertical edges
     * Returns angle in degrees (positive = clockwise rotation)
     */
    private detectSkewAngle(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): number {
        // Sample vertical lines on the left side of the form to detect skew
        const sampleX = Math.floor(width * 0.15); // Left edge area
        const topY = Math.floor(height * 0.1);
        const bottomY = Math.floor(height * 0.8);

        // Find the leftmost dark pixel at top and bottom
        let topEdgeX = this.findEdgeX(binaryData, width, sampleX, topY, 50);
        let bottomEdgeX = this.findEdgeX(binaryData, width, sampleX, bottomY, 50);

        if (topEdgeX === -1 || bottomEdgeX === -1) {
            return 0; // Can't detect, assume no skew
        }

        // Calculate angle from the difference
        const deltaX = bottomEdgeX - topEdgeX;
        const deltaY = bottomY - topY;
        const angleRad = Math.atan2(deltaX, deltaY);
        const angleDeg = angleRad * (180 / Math.PI);

        // Clamp to reasonable range (-10 to 10 degrees)
        return Math.max(-10, Math.min(10, angleDeg));
    }

    /**
     * Find the X position of a dark edge near given coordinates
     */
    private findEdgeX(
        binaryData: Uint8ClampedArray,
        width: number,
        startX: number,
        y: number,
        searchRange: number
    ): number {
        // Search for a transition from white to dark
        for (let x = startX; x < startX + searchRange && x < width; x++) {
            const idx = y * width + x;
            if (idx < binaryData.length && binaryData[idx] === 0) {
                return x;
            }
        }
        return -1;
    }

    /**
     * Calculate how dark/filled a bubble region is
     */
    private getBubbleDarkness(
        binaryData: Uint8ClampedArray,
        width: number,
        x: number,
        y: number,
        size: number
    ): number {
        let darkPixels = 0;
        let totalPixels = 0;

        for (let dy = -size / 2; dy < size / 2; dy++) {
            for (let dx = -size / 2; dx < size / 2; dx++) {
                const px = Math.floor(x + dx);
                const py = Math.floor(y + dy);

                if (px >= 0 && px < width && py >= 0) {
                    const idx = py * width + px;
                    if (idx < binaryData.length) {
                        totalPixels++;
                        if (binaryData[idx] === 0) { // Dark pixel
                            darkPixels++;
                        }
                    }
                }
            }
        }

        return totalPixels > 0 ? darkPixels / totalPixels : 0;
    }

    /**
   * Detect booklet type (A/B/C/D/E)
   */
    private detectBooklet(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): string {
        // Booklet bubbles are in top-left, horizontal row
        const startX = Math.floor(width * 0.055);
        const startY = Math.floor(height * 0.038);
        const bubbleSize = Math.floor(Math.min(width, height) * 0.006);
        const spacing = Math.floor(width * 0.0145);

        const options = ['A', 'B', 'C', 'D', 'E'];

        for (let i = 0; i < 5; i++) {
            const x = startX + i * spacing;
            const darkness = this.getBubbleDarkness(binaryData, width, x, startY, bubbleSize);

            if (darkness > 0.35) {
                return options[i];
            }
        }

        return 'A'; // Default
    }

    /**
     * Calculate image quality metrics
     */
    private calculateQuality(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): { overall: number; alignment: number; clarity: number } {
        // Simple quality check: ratio of black to white pixels
        let darkPixels = 0;
        for (let i = 0; i < binaryData.length; i++) {
            if (binaryData[i] === 0) darkPixels++;
        }

        const fillRatio = darkPixels / binaryData.length;

        // Good quality forms should have 10-30% dark pixels
        const clarity = fillRatio > 0.1 && fillRatio < 0.3 ? 0.9 : 0.6;

        return {
            overall: clarity,
            alignment: 0.85,
            clarity,
        };
    }
}
