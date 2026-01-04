/**
 * OMR Template Definition
 * Defines the structure and coordinates for the optical mark reading template
 */

export interface BubbleRegion {
    x: number;
    y: number;
    width: number;
    height: number;
    rows: number;
    cols: number;
    spacing: { row: number; col: number };
}

export interface OMRTemplate {
    id: string;
    name: string;
    width: number;
    height: number;

    // 4 corner markers for alignment
    corners: {
        topLeft: { x: number; y: number; size: number };
        topRight: { x: number; y: number; size: number };
        bottomLeft: { x: number; y: number; size: number };
        bottomRight: { x: number; y: number; size: number };
    };

    // Booklet type (A/B/C/D/E)
    booklet: BubbleRegion & {
        options: string[];
    };

    // Class number (5 digits)
    classNumber: BubbleRegion & {
        digits: number;
    };

    // Student number (10 digits)
    studentNumber: BubbleRegion & {
        digits: number;
    };

    // Answer bubbles (52 questions × 5 options)
    answers: BubbleRegion & {
        questions: number;
        options: string[];
    };

    // Name bubbles (alphabetic)
    name?: BubbleRegion & {
        letters: number;
        alphabet: string[];
    };
}

/**
 * Standard template based on the uploaded image
 * Coordinates are normalized (0-1) relative to form dimensions
 */
export const STANDARD_TEMPLATE: OMRTemplate = {
    id: 'standard-52q',
    name: 'Standart 52 Soruluk Form',
    width: 2480,  // A4 at 300 DPI
    height: 3508,

    corners: {
        topLeft: { x: 0.02, y: 0.02, size: 40 },
        topRight: { x: 0.98, y: 0.02, size: 40 },
        bottomLeft: { x: 0.02, y: 0.98, size: 40 },
        bottomRight: { x: 0.98, y: 0.98, size: 40 },
    },

    booklet: {
        x: 0.08,
        y: 0.05,
        width: 0.08,
        height: 0.03,
        rows: 1,
        cols: 5,
        spacing: { row: 0, col: 12 },
        options: ['A', 'B', 'C', 'D', 'E'],
    },

    classNumber: {
        x: 0.08,
        y: 0.10,
        width: 0.05,
        height: 0.15,
        rows: 10,
        cols: 5,
        spacing: { row: 12, col: 10 },
        digits: 5,
    },

    studentNumber: {
        x: 0.15,
        y: 0.10,
        width: 0.10,
        height: 0.15,
        rows: 10,
        cols: 10,
        spacing: { row: 12, col: 10 },
        digits: 10,
    },

    answers: {
        x: 0.35,
        y: 0.08,
        width: 0.60,
        height: 0.85,
        rows: 52,
        cols: 5,
        spacing: { row: 15, col: 12 },
        questions: 52,
        options: ['A', 'B', 'C', 'D', 'E'],
    },
};

export const TEMPLATES: Record<string, OMRTemplate> = {
    'standard-52q': STANDARD_TEMPLATE,
    // Add more templates as needed
};
