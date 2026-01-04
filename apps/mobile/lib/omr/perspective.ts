/**
 * OMR Perspective Correction
 * Detects form corners and applies perspective transform to correct skewed images
 */

export interface Point {
    x: number;
    y: number;
}

export interface Quadrilateral {
    topLeft: Point;
    topRight: Point;
    bottomRight: Point;
    bottomLeft: Point;
}

/**
 * Find the largest quadrilateral (form edges) in the image
 * Uses OpenCV.js contour detection
 */
export function findFormQuadrilateral(
    imageSrc: string,
    minArea: number = 10000
): Promise<Quadrilateral | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
            try {
                // @ts-ignore - OpenCV.js global
                const cv = window.cv;
                if (!cv) {
                    console.error('[OMR] OpenCV.js not loaded');
                    resolve(null);
                    return;
                }

                // Load image to cv.Mat
                const src = cv.imread(img);
                const gray = new cv.Mat();
                const blur = new cv.Mat();
                const edges = new cv.Mat();

                // Convert to grayscale
                cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);

                // Gaussian blur to reduce noise
                cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);

                // Canny edge detection
                cv.Canny(blur, edges, 50, 150);

                // Find contours
                const contours = new cv.MatVector();
                const hierarchy = new cv.Mat();
                cv.findContours(
                    edges,
                    contours,
                    hierarchy,
                    cv.RETR_EXTERNAL,
                    cv.CHAIN_APPROX_SIMPLE
                );

                // Find largest quadrilateral
                let maxArea = minArea;
                let bestQuad: Quadrilateral | null = null;

                for (let i = 0; i < contours.size(); i++) {
                    const contour = contours.get(i);
                    const area = cv.contourArea(contour);

                    // Only consider large contours
                    if (area < maxArea) continue;

                    // Approximate contour to polygon
                    const approx = new cv.Mat();
                    const perimeter = cv.arcLength(contour, true);
                    cv.approxPolyDP(contour, approx, 0.02 * perimeter, true);

                    // Check if it's a quadrilateral (4 corners)
                    if (approx.rows === 4) {
                        maxArea = area;

                        // Extract 4 corners
                        const points: Point[] = [];
                        for (let j = 0; j < 4; j++) {
                            points.push({
                                x: approx.data32S[j * 2],
                                y: approx.data32S[j * 2 + 1],
                            });
                        }

                        bestQuad = orderCorners(points);
                    }

                    approx.delete();
                    contour.delete();
                }

                // Cleanup
                src.delete();
                gray.delete();
                blur.delete();
                edges.delete();
                contours.delete();
                hierarchy.delete();

                resolve(bestQuad);
            } catch (error) {
                console.error('[OMR] Quadrilateral detection error:', error);
                resolve(null);
            }
        };

        img.onerror = () => {
            console.error('[OMR] Image load error');
            resolve(null);
        };

        img.src = imageSrc;
    });
}

/**
 * Order corners: top-left, top-right, bottom-right, bottom-left
 */
function orderCorners(points: Point[]): Quadrilateral {
    if (points.length !== 4) {
        throw new Error('Expected 4 points');
    }

    // Calculate sum and diff for each point
    const withMetrics = points.map(p => ({
        point: p,
        sum: p.x + p.y,
        diff: p.x - p.y,
    }));

    // Sort by sum: smallest = top-left, largest = bottom-right
    withMetrics.sort((a, b) => a.sum - b.sum);
    const topLeft = withMetrics[0].point;
    const bottomRight = withMetrics[3].point;

    // From remaining two, sort by diff
    const remaining = [withMetrics[1], withMetrics[2]];
    remaining.sort((a, b) => a.diff - b.diff);

    // Smallest diff = top-right, largest diff = bottom-left
    const bottomLeft = remaining[0].point;
    const topRight = remaining[1].point;

    return {
        topLeft,
        topRight,
        bottomRight,
        bottomLeft,
    };
}

/**
 * Calculate Euclidean distance between two points
 */
function distance(p1: Point, p2: Point): number {
    return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
}

/**
 * Apply perspective transform to correct skewed image
 */
export function applyPerspectiveTransform(
    imageSrc: string,
    quad: Quadrilateral
): Promise<string | null> {
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';

        img.onload = () => {
            try {
                // @ts-ignore
                const cv = window.cv;
                if (!cv) {
                    resolve(null);
                    return;
                }

                // Load image
                const src = cv.imread(img);

                // Calculate output dimensions
                const width = Math.max(
                    distance(quad.topLeft, quad.topRight),
                    distance(quad.bottomLeft, quad.bottomRight)
                );
                const height = Math.max(
                    distance(quad.topLeft, quad.bottomLeft),
                    distance(quad.topRight, quad.bottomRight)
                );

                // Source points (detected corners)
                const srcPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
                    quad.topLeft.x, quad.topLeft.y,
                    quad.topRight.x, quad.topRight.y,
                    quad.bottomRight.x, quad.bottomRight.y,
                    quad.bottomLeft.x, quad.bottomLeft.y,
                ]);

                // Destination points (rectangle)
                const dstPoints = cv.matFromArray(4, 1, cv.CV_32FC2, [
                    0, 0,
                    width, 0,
                    width, height,
                    0, height,
                ]);

                // Get perspective transform matrix
                const M = cv.getPerspectiveTransform(srcPoints, dstPoints);

                // Apply warp
                const dst = new cv.Mat();
                cv.warpPerspective(
                    src,
                    dst,
                    M,
                    new cv.Size(width, height),
                    cv.INTER_LINEAR,
                    cv.BORDER_CONSTANT,
                    new cv.Scalar(255, 255, 255, 255)
                );

                // Convert back to image
                const canvas = document.createElement('canvas');
                cv.imshow(canvas, dst);
                const result = canvas.toDataURL('image/png');

                // Cleanup
                src.delete();
                dst.delete();
                M.delete();
                srcPoints.delete();
                dstPoints.delete();

                resolve(result);
            } catch (error) {
                console.error('[OMR] Perspective transform error:', error);
                resolve(null);
            }
        };

        img.onerror = () => resolve(null);
        img.src = imageSrc;
    });
}

/**
 * Auto-detect and correct perspective in one step
 */
export async function autoCorrectPerspective(
    imageSrc: string
): Promise<string | null> {
    // 1. Find quadrilateral
    const quad = await findFormQuadrilateral(imageSrc);

    if (!quad) {
        console.log('[OMR] No quadrilateral detected, returning original');
        return imageSrc; // Return original if no quad found
    }

    console.log('[OMR] Quadrilateral detected:', quad);

    // 2. Apply perspective transform
    const corrected = await applyPerspectiveTransform(imageSrc, quad);

    return corrected;
}
