/**
 * OMR Calibration Configuration for Mobile
 * Matches web's omr-config.ts structure for compatibility
 */

export interface ReferencePoints {
    bookletA: { x: number; y: number };
    q1a: { x: number; y: number };
    q1e: { x: number; y: number };
    q52a: { x: number; y: number };
    q53a: { x: number; y: number };
}

export interface CalibrationConfig {
    id: string;
    name: string;
    imageWidth: number;
    imageHeight: number;
    referencePoints: ReferencePoints;
    calculatedGrid: {
        columns: Array<{ startX: number; questions: number }>;
        startY: number;
        bubbleSize: number;
        verticalSpacing: number;
        horizontalSpacing: number;
        skewPerRow: number;
        bookletPosition: { x: number; y: number };
    };
    createdAt: string;
}

/**
 * Calculate grid from reference points
 * Calibrated for Turkish OMR form with 52 questions per column (156 total)
 */
export function calculateGridFromPoints(
    points: ReferencePoints,
    imageWidth: number,
    imageHeight: number
): CalibrationConfig['calculatedGrid'] {
    // Horizontal spacing between bubbles A-E (4 gaps between 5 options)
    const hSpacing = (points.q1e.x - points.q1a.x) / 4;

    // Vertical spacing between rows (51 gaps for 52 questions in column 1)
    const vSpacing = (points.q52a.y - points.q1a.y) / 51;

    // SKEW COMPENSATION: Calculate horizontal drift per row
    const skewPerRow = (points.q52a.x - points.q1a.x) / 51;

    // Column offset (distance between column 1 and 2, at row 1)
    const colOffset = points.q53a.x - points.q1a.x;

    // Estimate bubble size (70% of smaller spacing for tighter fit)
    const bubbleSize = Math.min(hSpacing, vSpacing) * 0.7;

    return {
        columns: [
            { startX: points.q1a.x, questions: 52 },
            { startX: points.q53a.x, questions: 52 },
            { startX: points.q53a.x + colOffset, questions: 52 },
        ],
        startY: points.q1a.y,
        bubbleSize,
        verticalSpacing: vSpacing,
        horizontalSpacing: hSpacing,
        skewPerRow,
        bookletPosition: points.bookletA,
    };
}

/**
 * Create default template (fallback)
 * Calibrated for Turkish OMR form (Gelişmiş 156 soru format)
 */
export function createDefaultTemplate(
    imageWidth: number,
    imageHeight: number
): CalibrationConfig {
    const refPoints: ReferencePoints = {
        bookletA: { x: imageWidth * 0.055, y: imageHeight * 0.038 },
        q1a: { x: imageWidth * 0.370, y: imageHeight * 0.065 },
        q1e: { x: imageWidth * 0.370 + imageWidth * 0.025 * 4, y: imageHeight * 0.065 },
        q52a: { x: imageWidth * 0.370, y: imageHeight * 0.065 + imageHeight * 0.0156 * 51 },
        q53a: { x: imageWidth * 0.55, y: imageHeight * 0.065 },
    };

    return {
        id: 'default',
        name: 'Default Template',
        imageWidth,
        imageHeight,
        referencePoints: refPoints,
        calculatedGrid: calculateGridFromPoints(refPoints, imageWidth, imageHeight),
        createdAt: new Date().toISOString(),
    };
}
