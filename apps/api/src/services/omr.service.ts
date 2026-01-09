/**
 * OMR (Optical Mark Recognition) Service
 * Backend image processing for mobile OMR scanning
 * Ported from web's omr-processor.ts logic using Sharp for Node.js
 * 
 * THIS VERSION MATCHES WEB'S ALGORITHM EXACTLY FOR IDENTICAL RESULTS
 */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const sharp = require('sharp');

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

export interface CalibrationConfig {
    calculatedGrid: {
        columns: Array<{ startX: number; questions: number }>;
        startY: number;
        bubbleSize: number;
        verticalSpacing: number;
        horizontalSpacing: number;
        skewPerRow: number;
        bookletPosition: { x: number; y: number };
    };
}

/**
 * OMR Processing Service for Backend
 * Matches web's OMRProcessor class exactly
 */
export class OMRService {
    private calibration: CalibrationConfig | null = null;
    private perspectiveCorners: Point[] | null = null;

    /**
     * Set corner points for perspective correction
     */
    setPerspectiveCorners(corners: Point[] | null) {
        this.perspectiveCorners = corners;
    }

    /**
     * Set calibration config for custom coordinates
     */
    setCalibration(config: CalibrationConfig | null) {
        this.calibration = config;
    }

    /**
     * Process Base64 image and detect filled bubbles
     */
    async processImageFromBase64(base64Data: string): Promise<OMRResult> {
        // Remove data URL prefix if present
        const base64Clean = base64Data.replace(/^data:image\/\w+;base64,/, '');
        const imageBuffer = Buffer.from(base64Clean, 'base64');

        return this.processImage(imageBuffer);
    }

    /**
     * Process image buffer and detect filled bubbles
     * EXACTLY MATCHES WEB'S processImage LOGIC
     */
    async processImage(imageBuffer: Buffer): Promise<OMRResult> {
        // Get image metadata
        const image = sharp(imageBuffer);
        const metadata = await image.metadata();
        const width = metadata.width || 800;
        const height = metadata.height || 1131;

        // Apply perspective correction if corners are set
        let grayBuffer: Buffer;
        let processedWidth = width;
        let processedHeight = height;

        if (this.perspectiveCorners && this.perspectiveCorners.length === 4) {
            // Full perspective correction matching web's algorithm
            const targetWidth = 800;
            const targetHeight = Math.round(targetWidth * 1.414);
            processedWidth = targetWidth;
            processedHeight = targetHeight;

            // Get source grayscale pixels
            const srcGrayBuffer = await image.grayscale().raw().toBuffer();

            // Apply perspective transform pixel by pixel
            grayBuffer = this.applyFullPerspectiveCorrection(
                srcGrayBuffer,
                width,
                height,
                this.perspectiveCorners,
                targetWidth,
                targetHeight
            );
        } else {
            // No perspective correction, just convert to grayscale
            grayBuffer = await image.grayscale().raw().toBuffer();
        }

        // Convert to binary using Otsu's threshold
        const threshold = this.calculateOtsuThreshold(grayBuffer);
        const binaryData = this.applyThreshold(grayBuffer, threshold);

        // Detect skew angle for compensation
        const skewInfo = this.detectFormSkew(binaryData, processedWidth, processedHeight);

        // Detect answer bubbles with skew compensation
        const answers = this.detectAnswerBubbles(binaryData, processedWidth, processedHeight, skewInfo.pixelShiftPerRow);

        // Calculate quality metrics
        const quality = this.calculateQuality(binaryData);

        // Detect booklet type
        const booklet = this.detectBooklet(binaryData, processedWidth, processedHeight);

        return {
            answers,
            quality,
            booklet,
            classNumber: '0000',
            studentNumber: '0000000000',
        };
    }

    /**
     * Apply full perspective correction using homography matrix
     * PORTED FROM WEB'S applyPerspectiveCorrection
     */
    private applyFullPerspectiveCorrection(
        srcGrayBuffer: Buffer,
        srcWidth: number,
        srcHeight: number,
        corners: Point[],
        targetWidth: number,
        targetHeight: number
    ): Buffer {
        // Destination corners (rectangular output)
        const dstCorners: Point[] = [
            { x: 0, y: 0 },                           // top-left
            { x: targetWidth, y: 0 },                 // top-right
            { x: targetWidth, y: targetHeight },      // bottom-right
            { x: 0, y: targetHeight }                 // bottom-left
        ];

        // Calculate perspective transform matrix
        const matrix = this.getPerspectiveTransform(corners, dstCorners);

        // Create output buffer
        const dstBuffer = Buffer.alloc(targetWidth * targetHeight);

        // Apply inverse transform for each destination pixel
        for (let dy = 0; dy < targetHeight; dy++) {
            for (let dx = 0; dx < targetWidth; dx++) {
                // Apply inverse perspective transform
                const srcPoint = this.applyPerspectiveMatrix(matrix, dx, dy);

                // Bilinear interpolation
                const sx = srcPoint.x;
                const sy = srcPoint.y;

                if (sx >= 0 && sx < srcWidth - 1 && sy >= 0 && sy < srcHeight - 1) {
                    const x0 = Math.floor(sx);
                    const y0 = Math.floor(sy);
                    const x1 = x0 + 1;
                    const y1 = y0 + 1;

                    const fx = sx - x0;
                    const fy = sy - y0;

                    const v00 = srcGrayBuffer[y0 * srcWidth + x0];
                    const v10 = srcGrayBuffer[y0 * srcWidth + x1];
                    const v01 = srcGrayBuffer[y1 * srcWidth + x0];
                    const v11 = srcGrayBuffer[y1 * srcWidth + x1];

                    const value = v00 * (1 - fx) * (1 - fy) +
                        v10 * fx * (1 - fy) +
                        v01 * (1 - fx) * fy +
                        v11 * fx * fy;

                    dstBuffer[dy * targetWidth + dx] = Math.round(value);
                }
            }
        }

        return dstBuffer;
    }

    /**
     * Calculate perspective transform matrix (3x3 homography)
     * PORTED FROM WEB'S getPerspectiveTransform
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
     * PORTED FROM WEB'S applyPerspectiveMatrix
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
     * PORTED FROM WEB'S solveLinearSystem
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
     * Apply perspective correction to image using 4 corner points
     * Returns corrected image as base64
     */
    async applyPerspectiveCorrection(
        imageBuffer: Buffer,
        corners: Point[]
    ): Promise<{ base64: string; width: number; height: number }> {
        const image = sharp(imageBuffer);
        const metadata = await image.metadata();
        const srcWidth = metadata.width || 800;
        const srcHeight = metadata.height || 1131;

        // Target dimensions (A4 ratio)
        const targetWidth = 800;
        const targetHeight = Math.round(targetWidth * 1.414);

        // Get source grayscale (we'll use RGB for output)
        const srcRgbBuffer = await image.raw().toBuffer();
        const channels = metadata.channels || 3;

        // Apply perspective transform
        const dstRgbBuffer = Buffer.alloc(targetWidth * targetHeight * 3);

        const dstCorners: Point[] = [
            { x: 0, y: 0 },
            { x: targetWidth, y: 0 },
            { x: targetWidth, y: targetHeight },
            { x: 0, y: targetHeight }
        ];

        const matrix = this.getPerspectiveTransform(corners, dstCorners);

        for (let dy = 0; dy < targetHeight; dy++) {
            for (let dx = 0; dx < targetWidth; dx++) {
                const srcPoint = this.applyPerspectiveMatrix(matrix, dx, dy);
                const sx = srcPoint.x;
                const sy = srcPoint.y;

                if (sx >= 0 && sx < srcWidth - 1 && sy >= 0 && sy < srcHeight - 1) {
                    const x0 = Math.floor(sx);
                    const y0 = Math.floor(sy);
                    const x1 = x0 + 1;
                    const y1 = y0 + 1;

                    const fx = sx - x0;
                    const fy = sy - y0;

                    for (let c = 0; c < 3; c++) {
                        const cIdx = Math.min(c, channels - 1);
                        const v00 = srcRgbBuffer[(y0 * srcWidth + x0) * channels + cIdx];
                        const v10 = srcRgbBuffer[(y0 * srcWidth + x1) * channels + cIdx];
                        const v01 = srcRgbBuffer[(y1 * srcWidth + x0) * channels + cIdx];
                        const v11 = srcRgbBuffer[(y1 * srcWidth + x1) * channels + cIdx];

                        const value = v00 * (1 - fx) * (1 - fy) +
                            v10 * fx * (1 - fy) +
                            v01 * (1 - fx) * fy +
                            v11 * fx * fy;

                        dstRgbBuffer[(dy * targetWidth + dx) * 3 + c] = Math.round(value);
                    }
                }
            }
        }

        const correctedBuffer = await sharp(dstRgbBuffer, {
            raw: { width: targetWidth, height: targetHeight, channels: 3 }
        }).jpeg({ quality: 90 }).toBuffer();

        return {
            base64: correctedBuffer.toString('base64'),
            width: targetWidth,
            height: targetHeight,
        };
    }

    /**
     * Auto-detect corner markers in the image
     * PORTED FROM WEB'S detectCorners
     */
    async detectCorners(imageBuffer: Buffer): Promise<Point[] | null> {
        const image = sharp(imageBuffer);
        const metadata = await image.metadata();
        const width = metadata.width || 800;
        const height = metadata.height || 1131;

        console.log('[OMR detectCorners] Input image:', { width, height, format: metadata.format });

        // Downscale for performance
        const maxDim = 1200;
        const scale = Math.min(1, maxDim / Math.max(width, height));
        const scaledW = Math.max(1, Math.round(width * scale));
        const scaledH = Math.max(1, Math.round(height * scale));

        console.log('[OMR detectCorners] Scaled to:', { scaledW, scaledH, scale });

        const grayBuffer = await image
            .resize(scaledW, scaledH)
            .grayscale()
            .raw()
            .toBuffer();

        const baseThreshold = this.calculateOtsuThreshold(grayBuffer);
        console.log('[OMR detectCorners] Otsu threshold:', baseThreshold);

        // Try multiple thresholds like web does - with wider range
        const tryThresholds = [
            baseThreshold,
            baseThreshold + 20,
            baseThreshold - 20,
            baseThreshold + 40,
            baseThreshold - 40,
            baseThreshold + 60,
            baseThreshold - 60
        ].map((t) => Math.max(5, Math.min(250, t)));

        let corners: Point[] | null = null;
        for (const t of tryThresholds) {
            const binaryData = this.applyThreshold(grayBuffer, t);
            corners = this.findCornerMarkers(binaryData, scaledW, scaledH);
            if (corners) {
                console.log('[OMR detectCorners] Found corners at threshold:', t, corners);
                break;
            }
        }

        if (!corners) {
            console.log('[OMR detectCorners] No corners found after all threshold attempts');
            return null;
        }

        // Scale corners back to original dimensions
        if (scale === 1) return corners;

        const invScale = 1 / scale;
        const scaledCorners = corners.map(c => ({
            x: c.x * invScale,
            y: c.y * invScale,
        }));
        console.log('[OMR detectCorners] Scaled corners to original:', scaledCorners);
        return scaledCorners;
    }

    /**
     * Calculate Otsu's threshold for binarization
     */
    private calculateOtsuThreshold(grayData: Buffer): number {
        const histogram = new Array(256).fill(0);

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
    private applyThreshold(grayData: Buffer, threshold: number): Uint8ClampedArray {
        const binary = new Uint8ClampedArray(grayData.length);

        for (let i = 0; i < grayData.length; i++) {
            binary[i] = grayData[i] < threshold ? 0 : 255;
        }

        return binary;
    }

    /**
     * Detect form skew by analyzing multiple reference points
     * PORTED FROM WEB'S detectFormSkew
     */
    private detectFormSkew(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): { angle: number; pixelShiftPerRow: number } {
        // Find the left edge of the answer area at top and bottom
        const topY = Math.floor(height * 0.07);
        const bottomY = Math.floor(height * 0.43);
        const searchStartX = Math.floor(width * 0.33);
        const searchEndX = Math.floor(width * 0.42);

        // Find first dark region at top row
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
            return { angle: 0, pixelShiftPerRow: 0 };
        }

        const deltaX = bottomEdgeX - topEdgeX;
        const deltaY = bottomY - topY;
        const numRows = 25;
        const pixelShiftPerRow = deltaX / numRows;

        const angleRad = Math.atan2(deltaX, deltaY);
        const angleDeg = angleRad * (180 / Math.PI);

        return {
            angle: angleDeg,
            pixelShiftPerRow: Math.max(-5, Math.min(5, pixelShiftPerRow))
        };
    }

    /**
     * Detect answer bubbles in a grid pattern
     * EXACTLY MATCHES WEB'S detectAnswerBubbles
     */
    private detectAnswerBubbles(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number,
        skewPixelShift: number = 0
    ): Array<{ question: number; answer: string; confidence: number }> {
        const answers: Array<{ question: number; answer: string; confidence: number }> = [];
        const options = ['A', 'B', 'C', 'D', 'E'];

        // Use calibration if available
        if (this.calibration) {
            const grid = this.calibration.calculatedGrid;
            let questionNum = 1;
            const skew = grid.skewPerRow || 0;

            console.log('[OMR] Using calibration grid:', {
                columns: grid.columns.length,
                startY: grid.startY,
                vSpacing: grid.verticalSpacing,
                hSpacing: grid.horizontalSpacing,
                bubbleSize: grid.bubbleSize,
                skew
            });

            for (const col of grid.columns) {
                for (let row = 0; row < col.questions; row++) {
                    const y = grid.startY + row * grid.verticalSpacing;
                    const skewOffset = row * skew;

                    let selectedOption = '';
                    let maxDarkness = 0;
                    const bubbleScores: number[] = [];

                    for (let opt = 0; opt < 5; opt++) {
                        const x = col.startX + skewOffset + opt * grid.horizontalSpacing;
                        const darkness = this.getBubbleDarkness(binaryData, width, x, y, grid.bubbleSize);
                        bubbleScores.push(darkness);

                        // Threshold 0.55 - optimal for this form
                        if (darkness > 0.55 && darkness > maxDarkness) {
                            maxDarkness = darkness;
                            selectedOption = options[opt];
                        }
                    }

                    // Debug first 5 questions
                    if (row < 5) {
                        console.log(`[OMR] Q${questionNum}: scores=${bubbleScores.map(d => (d * 100).toFixed(0) + '%').join(' ')}, answer=${selectedOption || '-'}`);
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

        // Fallback to default Turkish OMR form coordinates (52 questions, 5 options)
        // Single column, 52 questions
        const col1StartX = 0.370;
        const col1StartY = 0.065;
        const col1EndY = 0.86;
        const numQuestions = 52;  // Fixed 52 questions
        const verticalSpacing = (col1EndY - col1StartY) / 51;  // 51 gaps for 52 rows
        const horizontalSpacing = 0.025;
        const bubbleSize = Math.floor(Math.min(width, height) * 0.014);

        // Apply skew compensation per row
        const skewPerRow = skewPixelShift / width;

        let questionNum = 1;
        const colBaseX = Math.floor(width * col1StartX);

        for (let row = 0; row < numQuestions; row++) {
            const y = Math.floor(height * (col1StartY + row * verticalSpacing));

            // Apply skew compensation
            const skewOffset = Math.floor(row * skewPerRow * width);
            const rowStartX = colBaseX + skewOffset;

            let selectedOption = '';
            let maxDarkness = 0;

            for (let opt = 0; opt < 5; opt++) {
                const x = rowStartX + Math.floor(opt * horizontalSpacing * width);
                const darkness = this.getBubbleDarkness(binaryData, width, x, y, bubbleSize);

                // Threshold 0.55 - optimal for this form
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

        return answers;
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
                        if (binaryData[idx] === 0) {
                            darkPixels++;
                        }
                    }
                }
            }
        }

        return totalPixels > 0 ? darkPixels / totalPixels : 0;
    }

    /**
     * Find corner markers in binary image
     * PORTED FROM WEB'S findCornerMarkers
     */
    private findCornerMarkers(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): Point[] | null {
        const corners: Point[] = [];
        const minDim = Math.min(width, height);
        const expectedMarkerSide = Math.floor(minDim * 0.025);
        const minSide = Math.max(4, Math.floor(expectedMarkerSide * 0.6));
        const maxSide = Math.max(minSide + 2, Math.floor(expectedMarkerSide * 2.4));
        const searchMargin = Math.max(Math.floor(minDim * 0.18), maxSide * 3);

        const visited = new Uint8Array(width * height);

        const regions = [
            { name: 'top-left', x1: 0, y1: 0, x2: searchMargin, y2: searchMargin },
            { name: 'top-right', x1: width - searchMargin, y1: 0, x2: width, y2: searchMargin },
            { name: 'bottom-right', x1: width - searchMargin, y1: height - searchMargin, x2: width, y2: height },
            { name: 'bottom-left', x1: 0, y1: height - searchMargin, x2: searchMargin, y2: height }
        ];

        console.log('[OMR findCorners] Params:', {
            width, height, expectedMarkerSide, minSide, maxSide, searchMargin
        });

        for (const region of regions) {
            const corner = this.findCornerMarkerInRegion(
                binaryData, width, height,
                region.x1, region.y1, region.x2, region.y2,
                minSide, maxSide, expectedMarkerSide, visited,
                region.name as 'top-left' | 'top-right' | 'bottom-right' | 'bottom-left'
            );

            if (!corner) {
                console.log('[OMR findCorners] FAILED to find corner in region:', region.name);
                return null;
            }
            console.log('[OMR findCorners] Found corner in region:', region.name, corner);
            corners.push(corner);
        }

        return corners.length === 4 ? corners : null;
    }

    /**
     * Find a corner marker in a specific region
     * PORTED FROM WEB'S findCornerMarkerInRegion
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
                if (binaryData[startIdx] !== 0) continue;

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

                const score = density * (0.6 + 0.4 * sizeScore) * (0.6 + 0.4 * cornerScore);

                if (!best || score > best.score) {
                    best = { x: centerX, y: centerY, score };
                }
            }
        }

        if (!best || best.score < 0.25) return null;
        return { x: best.x, y: best.y };
    }

    /**
     * Detect booklet type (A/B/C/D/E)
     */
    private detectBooklet(
        binaryData: Uint8ClampedArray,
        width: number,
        height: number
    ): string {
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

        return 'A';
    }

    /**
     * Calculate image quality metrics
     */
    private calculateQuality(binaryData: Uint8ClampedArray): {
        overall: number;
        alignment: number;
        clarity: number;
    } {
        let darkPixels = 0;
        for (let i = 0; i < binaryData.length; i++) {
            if (binaryData[i] === 0) darkPixels++;
        }

        const fillRatio = darkPixels / binaryData.length;
        const clarity = fillRatio > 0.1 && fillRatio < 0.3 ? 0.9 : 0.6;

        return {
            overall: clarity,
            alignment: 0.85,
            clarity,
        };
    }
}

// Singleton instance
export const omrService = new OMRService();
