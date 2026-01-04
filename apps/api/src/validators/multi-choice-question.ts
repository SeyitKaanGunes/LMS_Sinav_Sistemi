/**
 * Multi-Choice Question Validator and Grader
 * Handles questions with multiple correct answers
 */

export interface MultiChoiceAnswer {
    correctAnswers: string[]; // ['a', 'c', 'd']
    gradingType?: 'PARTIAL' | 'ALL_OR_NOTHING';
}

export interface MultiChoiceOptions {
    options: Array<{ id: string; text: string }>;
}

/**
 * Validate multi-choice question structure
 */
export function validateMultiChoiceQuestion(
    optionsJson: string,
    answerJson: string
): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    try {
        const options: MultiChoiceOptions = JSON.parse(optionsJson);
        const answer: MultiChoiceAnswer = JSON.parse(answerJson);

        // Check options
        if (!options.options || options.options.length < 2) {
            errors.push('Multi-choice question must have at least 2 options');
        }

        // Check correct answers
        if (!answer.correctAnswers || answer.correctAnswers.length < 1) {
            errors.push('Must have at least 1 correct answer');
        }

        // Validate all correct answers exist in options
        if (options.options && answer.correctAnswers) {
            const optionIds = new Set(options.options.map((o) => o.id));
            answer.correctAnswers.forEach((ca) => {
                if (!optionIds.has(ca)) {
                    errors.push(`Invalid correct answer ID: ${ca}`);
                }
            });
        }

        // Check for duplicate option IDs
        if (options.options) {
            const ids = options.options.map((o) => o.id);
            const uniqueIds = new Set(ids);
            if (ids.length !== uniqueIds.size) {
                errors.push('Duplicate option IDs found');
            }
        }
    } catch (error) {
        errors.push('Invalid JSON format');
    }

    return {
        valid: errors.length === 0,
        errors,
    };
}

/**
 * Grade multi-choice answer with partial credit
 */
export function gradeMultiChoiceAnswer(
    correctAnswers: string[],
    userAnswers: string[],
    maxPoints: number,
    gradingType: 'PARTIAL' | 'ALL_OR_NOTHING' = 'PARTIAL'
): { score: number; isCorrect: boolean; feedback: string } {
    const correctSet = new Set(correctAnswers);
    const userSet = new Set(userAnswers);

    // Calculate metrics
    let truePositives = 0; // Correct selections
    let falsePositives = 0; // Wrong selections
    let falseNegatives = 0; // Missed correct answers

    userAnswers.forEach((ua) => {
        if (correctSet.has(ua)) {
            truePositives++;
        } else {
            falsePositives++;
        }
    });

    correctAnswers.forEach((ca) => {
        if (!userSet.has(ca)) {
            falseNegatives++;
        }
    });

    const isCorrect =
        truePositives === correctAnswers.length && falsePositives === 0;

    let score: number;

    if (gradingType === 'ALL_OR_NOTHING') {
        // All or nothing: must get everything correct
        score = isCorrect ? maxPoints : 0;
    } else {
        // Partial credit: (correct - wrong) / total * points
        // Ensure score is not negative
        const rawScore =
            (truePositives - falsePositives) / correctAnswers.length;
        score = Math.max(0, rawScore * maxPoints);
    }

    // Generate feedback
    const feedback = `${truePositives}/${correctAnswers.length} correct answers selected${falsePositives > 0 ? `, ${falsePositives} wrong` : ''
        }`;

    return {
        score,
        isCorrect,
        feedback,
    };
}

/**
 * Check if user answer is empty
 */
export function isEmptyMultiChoiceAnswer(userAnswers: string[]): boolean {
    return !userAnswers || userAnswers.length === 0;
}
