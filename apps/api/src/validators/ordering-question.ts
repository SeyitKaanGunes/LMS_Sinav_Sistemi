/**
 * Ordering Question Validator and Grader
 * Students must arrange items in the correct order
 */

interface OrderingQuestionData {
    items: string[];           // Items to be ordered
    correctOrder: number[];    // Correct indices (0-based)
    partialCredit: boolean;    // Award partial credit or all-or-nothing
}

interface OrderingAnswer {
    order: number[];  // Student's answer (array of indices)
}

/**
 * Validate ordering question data
 */
export function validateOrderingQuestion(data: any): {
    valid: boolean;
    error?: string;
    data?: OrderingQuestionData;
} {
    if (!data.items || !Array.isArray(data.items)) {
        return { valid: false, error: 'Items array is required' };
    }

    if (data.items.length < 2) {
        return { valid: false, error: 'At least 2 items are required' };
    }

    if (data.items.some((item: any) => typeof item !== 'string' || !item.trim())) {
        return { valid: false, error: 'All items must be non-empty strings' };
    }

    if (!data.correctOrder || !Array.isArray(data.correctOrder)) {
        return { valid: false, error: 'Correct order array is required' };
    }

    if (data.correctOrder.length !== data.items.length) {
        return { valid: false, error: 'Correct order length must match items length' };
    }

    // Validate correct order contains valid indices
    const sortedOrder = [...data.correctOrder].sort((a, b) => a - b);
    const expectedOrder = Array.from({ length: data.items.length }, (_, i) => i);
    if (JSON.stringify(sortedOrder) !== JSON.stringify(expectedOrder)) {
        return { valid: false, error: 'Correct order must contain all indices 0 to n-1' };
    }

    const partialCredit = data.partialCredit ?? true;

    return {
        valid: true,
        data: {
            items: data.items,
            correctOrder: data.correctOrder,
            partialCredit,
        },
    };
}

/**
 * Grade ordering question
 * 
 * Partial credit calculation:
 * - Exact match: 100%
 * - Partial: Based on number of items in correct position
 * 
 * All-or-nothing: 100% if exact match, 0% otherwise
 */
export function gradeOrderingQuestion(
    questionData: OrderingQuestionData,
    studentAnswer: OrderingAnswer,
    maxPoints: number
): {
    score: number;
    feedback: string;
    isCorrect: boolean;
} {
    // Validate answer format
    if (!studentAnswer.order || !Array.isArray(studentAnswer.order)) {
        return {
            score: 0,
            feedback: 'Invalid answer format',
            isCorrect: false,
        };
    }

    if (studentAnswer.order.length !== questionData.correctOrder.length) {
        return {
            score: 0,
            feedback: 'Answer length does not match question',
            isCorrect: false,
        };
    }

    const { correctOrder, partialCredit } = questionData;
    const { order: studentOrder } = studentAnswer;

    // Check for exact match
    const isExactMatch = JSON.stringify(studentOrder) === JSON.stringify(correctOrder);

    if (isExactMatch) {
        return {
            score: maxPoints,
            feedback: 'Perfect! All items in correct order.',
            isCorrect: true,
        };
    }

    // All-or-nothing grading
    if (!partialCredit) {
        return {
            score: 0,
            feedback: 'Incorrect order. All items must be in the correct position.',
            isCorrect: false,
        };
    }

    // Partial credit: count items in correct position
    let correctPositions = 0;
    for (let i = 0; i < correctOrder.length; i++) {
        if (studentOrder[i] === correctOrder[i]) {
            correctPositions++;
        }
    }

    const percentage = correctPositions / correctOrder.length;
    const score = Math.round(percentage * maxPoints * 100) / 100;

    return {
        score,
        feedback: `${correctPositions} out of ${correctOrder.length} items in correct position.`,
        isCorrect: false,
    };
}

/**
 * Get longest increasing subsequence (LIS) - alternative grading metric
 * More sophisticated: rewards partially correct ordering
 */
export function gradeLIS(
    questionData: OrderingQuestionData,
    studentAnswer: OrderingAnswer,
    maxPoints: number
): {
    score: number;
    feedback: string;
    isCorrect: boolean;
} {
    const { correctOrder } = questionData;
    const { order: studentOrder } = studentAnswer;

    // Map student order to correct order positions
    const correctPositions: number[] = [];
    for (let i = 0; i < studentOrder.length; i++) {
        const correctPos = correctOrder.indexOf(studentOrder[i]);
        correctPositions.push(correctPos);
    }

    // Calculate LIS length
    const lisLength = calculateLIS(correctPositions);
    const percentage = lisLength / correctOrder.length;
    const score = Math.round(percentage * maxPoints * 100) / 100;

    const isExact = lisLength === correctOrder.length;

    return {
        score,
        feedback: isExact
            ? 'Perfect ordering!'
            : `${lisLength} items in correct relative order out of ${correctOrder.length}.`,
        isCorrect: isExact,
    };
}

/**
 * Calculate Longest Increasing Subsequence length
 */
function calculateLIS(arr: number[]): number {
    if (arr.length === 0) return 0;

    const dp: number[] = new Array(arr.length).fill(1);

    for (let i = 1; i < arr.length; i++) {
        for (let j = 0; j < i; j++) {
            if (arr[j] < arr[i]) {
                dp[i] = Math.max(dp[i], dp[j] + 1);
            }
        }
    }

    return Math.max(...dp);
}
