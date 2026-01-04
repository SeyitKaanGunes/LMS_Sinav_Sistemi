/**
 * Fill-in-the-Blank Question Validator
 */

export interface FillInBlankData {
    text: string;
    blanks: Array<{
        id: string;
        correctAnswers: string[];
        caseSensitive: boolean;
        position?: number;
    }>;
}

export interface FillInBlankAnswer {
    answers: Array<{ blankId: string; answer: string }>;
}

/**
 * Validate fill-in-blank question structure
 */
export function validateFillInBlankQuestion(data: FillInBlankData): {
    valid: boolean;
    errors: string[];
} {
    const errors: string[] = [];

    // Check text
    if (!data.text || data.text.trim().length === 0) {
        errors.push('Fill-in-blank question must have text');
    }

    // Check for blanks marker
    const blankCount = (data.text.match(/_____/g) || []).length;
    if (blankCount === 0) {
        errors.push('Text must contain at least one blank (_____)');
    }

    // Check blanks array
    if (!data.blanks || data.blanks.length === 0) {
        errors.push('Fill-in-blank question must have at least 1 blank');
    }

    if (data.blanks && blankCount !== data.blanks.length) {
        errors.push(`Number of blanks in text (${blankCount}) doesn't match blanks array (${data.blanks.length})`);
    }

    // Validate each blank
    if (data.blanks) {
        data.blanks.forEach((blank, idx) => {
            if (!blank.id) {
                errors.push(`Blank ${idx}: missing id`);
            }
            if (!blank.correctAnswers || blank.correctAnswers.length === 0) {
                errors.push(`Blank ${idx}: must have at least 1 correct answer`);
            }
            if (blank.caseSensitive === undefined) {
                errors.push(`Blank ${idx}: caseSensitive must be specified`);
            }
        });
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Grade fill-in-blank answer
 */
export function gradeFillInBlankAnswer(
    blanks: FillInBlankData['blanks'],
    userAnswer: FillInBlankAnswer,
    maxPoints: number
): { score: number; isCorrect: boolean; feedback?: string } {
    if (!userAnswer.answers || userAnswer.answers.length === 0) {
        return { score: 0, isCorrect: false, feedback: 'No answer provided' };
    }

    let correctCount = 0;
    const totalBlanks = blanks.length;

    userAnswer.answers.forEach(ua => {
        const blank = blanks.find(b => b.id === ua.blankId);
        if (!blank) return;

        const userAns = blank.caseSensitive ? ua.answer : ua.answer.toLowerCase();

        const isCorrect = blank.correctAnswers.some(ca => {
            const correctAns = blank.caseSensitive ? ca : ca.toLowerCase();
            return userAns.trim() === correctAns.trim();
        });

        if (isCorrect) correctCount++;
    });

    const score = (correctCount / totalBlanks) * maxPoints;
    const isCorrect = correctCount === totalBlanks;

    return {
        score,
        isCorrect,
        feedback: `${correctCount}/${totalBlanks} blanks correct`,
    };
}
