/**
 * Matching Question Validator
 */

export interface MatchingPairs {
    items: Array<{ id: string; text: string }>;
    matches: Array<{ id: string; text: string }>;
    correctPairs: Array<{ itemId: string; matchId: string }>;
}

export interface MatchingAnswer {
    pairs: Array<{ itemId: string; matchId: string }>;
}

/**
 * Validate matching question structure
 */
export function validateMatchingQuestion(data: MatchingPairs): {
    valid: boolean;
    errors: string[];
} {
    const errors: string[] = [];

    // Check items
    if (!data.items || data.items.length < 2) {
        errors.push('Matching question must have at least 2 items');
    }

    // Check matches
    if (!data.matches || data.matches.length < 2) {
        errors.push('Matching question must have at least 2 matches');
    }

    // Check correct pairs
    if (!data.correctPairs || data.correctPairs.length === 0) {
        errors.push('Matching question must have at least 1 correct pair');
    }

    // Validate pair references
    if (data.items && data.matches && data.correctPairs) {
        const itemIds = new Set(data.items.map(i => i.id));
        const matchIds = new Set(data.matches.map(m => m.id));

        data.correctPairs.forEach((pair, idx) => {
            if (!itemIds.has(pair.itemId)) {
                errors.push(`Correct pair ${idx}: itemId '${pair.itemId}' not found in items`);
            }
            if (!matchIds.has(pair.matchId)) {
                errors.push(`Correct pair ${idx}: matchId '${pair.matchId}' not found in matches`);
            }
        });
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Grade matching answer
 */
export function gradeMatchingAnswer(
    correctPairs: Array<{ itemId: string; matchId: string }>,
    userAns wer: MatchingAnswer,
    maxPoints: number
): { score: number; isCorrect: boolean; feedback?: string } {
    if (!userAnswer.pairs || userAnswer.pairs.length === 0) {
        return { score: 0, isCorrect: false, feedback: 'No answer provided' };
    }

    let correctCount = 0;
    const totalPairs = correctPairs.length;

    userAnswer.pairs.forEach(userPair => {
        const isCorrect = correctPairs.some(
            cp => cp.itemId === userPair.itemId && cp.matchId === userPair.matchId
        );
        if (isCorrect) correctCount++;
    });

    const score = (correctCount / totalPairs) * maxPoints;
    const isCorrect = correctCount === totalPairs;

    return {
        score,
        isCorrect,
        feedback: `${correctCount}/${totalPairs} pairs correct`,
    };
}
