// OMR Calibration Configuration
// Manages calibration templates and LocalStorage persistence

export interface ReferencePoints {
    bookletA: { x: number; y: number };
    q1a: { x: number; y: number };
    q1e: { x: number; y: number };
    q52a: { x: number; y: number };  // Last question of column 1 (was q20a)
    q53a: { x: number; y: number };  // First question of column 2 (was q21a)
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
        skewPerRow: number; // Horizontal drift per row for skew compensation
        bookletPosition: { x: number; y: number };
    };
    createdAt: string;
}

const STORAGE_KEY = 'omr-calibration-templates';

/**
 * Calculate grid from reference points
 * Calibrated for Turkish OMR form with 52 questions per column (156 total)
 * Includes skew compensation for tilted forms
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
    // If Q52-A is to the right of Q1-A, the form tilts right going down
    const skewPerRow = (points.q52a.x - points.q1a.x) / 51;

    // Column offset (distance between column 1 and 2, at row 1)
    const colOffset = points.q53a.x - points.q1a.x;

    // Estimate bubble size (70% of smaller spacing for tighter fit)
    const bubbleSize = Math.min(hSpacing, vSpacing) * 0.7;

    return {
        columns: [
            { startX: points.q1a.x, questions: 52 },      // Q1-52
            { startX: points.q53a.x, questions: 52 },     // Q53-104
            { startX: points.q53a.x + colOffset, questions: 52 }, // Q105-156
        ],
        startY: points.q1a.y,
        bubbleSize,
        verticalSpacing: vSpacing,
        horizontalSpacing: hSpacing,
        skewPerRow, // NEW: horizontal drift per row for skew compensation
        bookletPosition: points.bookletA,
    };
}

/**
 * Save calibration template to LocalStorage
 */
export function saveCalibrationTemplate(config: CalibrationConfig): void {
    const templates = getCalibrationTemplates();
    const existingIndex = templates.findIndex(t => t.id === config.id);

    if (existingIndex >= 0) {
        templates[existingIndex] = config;
    } else {
        templates.push(config);
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

/**
 * Get all calibration templates
 */
export function getCalibrationTemplates(): CalibrationConfig[] {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];

    try {
        return JSON.parse(stored);
    } catch {
        return [];
    }
}

/**
 * Get specific template by ID
 */
export function getCalibrationTemplate(id: string): CalibrationConfig | null {
    const templates = getCalibrationTemplates();
    return templates.find(t => t.id === id) || null;
}

/**
 * Delete template
 */
export function deleteCalibrationTemplate(id: string): void {
    const templates = getCalibrationTemplates();
    const filtered = templates.filter(t => t.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered));
}

/**
 * Create default template (fallback)
 * Calibrated for Turkish OMR form (Gelişmiş 156 soru format)
 */
export function createDefaultTemplate(
    imageWidth: number,
    imageHeight: number
): CalibrationConfig {
    // Default reference points (calibrated for Turkish OMR form)
    // First answer column starts at ~37% from left, questions 1-52
    // Each bubble ~2.5% apart horizontally, ~1.54% apart vertically
    const refPoints: ReferencePoints = {
        bookletA: { x: imageWidth * 0.055, y: imageHeight * 0.038 },
        q1a: { x: imageWidth * 0.370, y: imageHeight * 0.065 },
        q1e: { x: imageWidth * 0.370 + imageWidth * 0.025 * 4, y: imageHeight * 0.065 },
        q52a: { x: imageWidth * 0.370, y: imageHeight * 0.065 + imageHeight * 0.0156 * 51 }, // Q52 (last of col 1)
        q53a: { x: imageWidth * 0.55, y: imageHeight * 0.065 }, // Second column start (Q53)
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
