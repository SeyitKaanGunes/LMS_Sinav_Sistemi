/**
 * Calculation Question Validator & Grader
 * 
 * Matematiksel formül soruları için validation ve grading
 * 
 * Format:
 * {
 *   formula: "2x + 3",
 *   variables: {
 *     x: { min: 1, max: 10 }
 *   },
 *   correctAnswer: "dependent on variables",
 *   tolerance: 0.01,  // Hata payı (0.01 = %1)
 *   decimalPlaces: 2
 * }
 */

export interface CalculationQuestionData {
    formula: string;          // Örnek: "2*x + 3*y"
    variables: {
        [key: string]: {
            min: number;
            max: number;
        };
    };
    tolerance: number;        // Hata payı (0.01 = %1)
    decimalPlaces?: number;   // Ondalık basamak sayısı
    unit?: string;            // Birim (örn: "cm", "kg")
}

export interface CalculationAnswer {
    result: number;
    generatedValues?: {      // Öğrenciye gösterilen değerler
        [key: string]: number;
    };
}

/**
 * Validate calculation question data
 */
export function validateCalculationQuestion(data: any): {
    valid: boolean;
    error?: string;
    data?: CalculationQuestionData;
} {
    if (!data || typeof data !== 'object') {
        return { valid: false, error: 'Invalid question data' };
    }

    const { formula, variables, tolerance, decimalPlaces, unit } = data;

    // Formula zorunlu
    if (!formula || typeof formula !== 'string') {
        return { valid: false, error: 'Formula is required' };
    }

    // Variables zorunlu ve valid olmalı
    if (!variables || typeof variables !== 'object') {
        return { valid: false, error: 'Variables are required' };
    }

    // Her variable için min/max kontrol et
    for (const [varName, range] of Object.entries(variables)) {
        if (typeof range !== 'object' || range === null) {
            return { valid: false, error: `Invalid range for variable: ${varName}` };
        }

        const { min, max } = range as any;

        if (typeof min !== 'number' || typeof max !== 'number') {
            return { valid: false, error: `Min/Max must be numbers for variable: ${varName}` };
        }

        if (min >= max) {
            return { valid: false, error: `Min must be less than Max for variable: ${varName}` };
        }
    }

    // Tolerance kontrolü
    if (tolerance !== undefined && (typeof tolerance !== 'number' || tolerance < 0 || tolerance > 1)) {
        return { valid: false, error: 'Tolerance must be between 0 and 1' };
    }

    // DecimalPlaces kontrolü
    if (decimalPlaces !== undefined && (typeof decimalPlaces !== 'number' || decimalPlaces < 0)) {
        return { valid: false, error: 'DecimalPlaces must be a non-negative number' };
    }

    return {
        valid: true,
        data: {
            formula,
            variables,
            tolerance: tolerance ?? 0.01,
            decimalPlaces,
            unit,
        },
    };
}

/**
 * Generate random values for variables
 * Supports step, decimals, and exclude
 */
export function generateVariableValues(variables: CalculationQuestionData['variables']): {
    [key: string]: number;
} {
    const values: { [key: string]: number } = {};

    for (const [varName, range] of Object.entries(variables)) {
        let value: number;
        let attempts = 0;
        const maxAttempts = 100;

        do {
            // Random değer üret (min ve max dahil)
            const raw = Math.random() * (range.max - range.min) + range.min;

            // Apply step if specified
            if (range.step) {
                value = Math.round(raw / range.step) * range.step;
                // Ensure within bounds after stepping
                value = Math.max(range.min, Math.min(range.max, value));
            } else {
                value = raw;
            }

            // Apply decimals if specified
            if (range.decimals !== undefined) {
                const factor = Math.pow(10, range.decimals);
                value = Math.round(value * factor) / factor;
            }

            attempts++;

            // Check if value is excluded
            const isExcluded = range.exclude?.includes(value) ?? false;

            if (!isExcluded) {
                break;
            }

            if (attempts >= maxAttempts) {
                // Fallback: use min value if can't find non-excluded
                value = range.min;
                break;
            }
        } while (true);

        values[varName] = value;
    }

    return values;
}

/**
 * Evaluate formula with variable values
 * Supports advanced math functions: trig, log, exp, stats
 */
export function evaluateFormula(
    formula: string,
    values: { [key: string]: number }
): number {
    try {
        // Replace variable names with values
        let expression = formula;

        for (const [varName, value] of Object.entries(values)) {
            // Güvenlik: sadece alfanumerik variable isimlerine izin ver
            if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(varName)) {
                throw new Error(`Invalid variable name: ${varName}`);
            }

            // Global regex ile tüm occurence'ları değiştir
            const regex = new RegExp(`\\b${varName}\\b`, 'g');
            expression = expression.replace(regex, value.toString());
        }

        // Math functions object
        const mathFunctions = {
            // Trigonometric (radians)
            sin: Math.sin,
            cos: Math.cos,
            tan: Math.tan,
            asin: Math.asin,
            acos: Math.acos,
            atan: Math.atan,
            atan2: Math.atan2,
            sinh: Math.sinh,
            cosh: Math.cosh,
            tanh: Math.tanh,

            // Logarithmic
            log: Math.log,      // natural log
            log10: Math.log10,  // base 10
            log2: Math.log2,    // base 2
            ln: Math.log,       // alias for natural log

            // Exponential
            exp: Math.exp,      // e^x
            pow: Math.pow,

            // Statistical
            abs: Math.abs,
            min: Math.min,
            max: Math.max,
            round: (x: number, decimals = 0) => {
                const factor = Math.pow(10, decimals);
                return Math.round(x * factor) / factor;
            },
            floor: Math.floor,
            ceil: Math.ceil,

            // Root functions
            sqrt: Math.sqrt,
            cbrt: Math.cbrt,   // cube root

            // Constants
            PI: Math.PI,
            E: Math.E,

            // Degree/Radian conversion helpers
            deg2rad: (deg: number) => (deg * Math.PI) / 180,
            rad2deg: (rad: number) => (rad * 180) / Math.PI,
        };

        // Create safe evaluation context
        const context = {
            ...mathFunctions,
            Math, // Allow Math object for compatibility
        };

        // Güvenlik: Sadece güvenli karakterlere izin ver
        // Numbers, operators, parentheses, dots, function names
        if (!/^[a-zA-Z0-9\s+\-*/().,%_]+$/.test(expression)) {
            throw new Error('Invalid characters in formula');
        }

        // Evaluate using Function constructor with limited scope
        const evaluator = new Function(
            ...Object.keys(context),
            `'use strict'; return (${expression})`
        );

        const result = evaluator(...Object.values(context));

        if (typeof result !== 'number' || !isFinite(result)) {
            throw new Error('Formula evaluation resulted in non-number or infinite value');
        }

        return result;
    } catch (error: any) {
        throw new Error(`Formula evaluation error: ${error.message}`);
    }
}

/**
 * Grade calculation question
 */
export function gradeCalculationQuestion(
    questionData: CalculationQuestionData,
    studentAnswer: CalculationAnswer,
    maxPoints: number
): {
    score: number;
    feedback: string;
    correctAnswer: number;
} {
    try {
        // Student answer'dan generated values al
        const generatedValues = studentAnswer.generatedValues;

        if (!generatedValues) {
            return {
                score: 0,
                feedback: 'No variable values provided',
                correctAnswer: 0,
            };
        }

        // Doğru cevabı hesapla
        const correctAnswer = evaluateFormula(questionData.formula, generatedValues);

        // Öğrenci cevabı
        const studentResult = studentAnswer.result;

        if (typeof studentResult !== 'number') {
            return {
                score: 0,
                feedback: 'Invalid answer format',
                correctAnswer,
            };
        }

        // Hata payı kontrolü
        const tolerance = questionData.tolerance;
        const difference = Math.abs(correctAnswer - studentResult);
        const allowedError = Math.abs(correctAnswer * tolerance);

        const isCorrect = difference <= allowedError;

        if (isCorrect) {
            return {
                score: maxPoints,
                feedback: `Doğru! Cevabınız: ${studentResult}`,
                correctAnswer,
            };
        } else {
            return {
                score: 0,
                feedback: `Yanlış. Doğru cevap: ${correctAnswer.toFixed(questionData.decimalPlaces ?? 2)}`,
                correctAnswer,
            };
        }
    } catch (error: any) {
        return {
            score: 0,
            feedback: `Grading error: ${error.message}`,
            correctAnswer: 0,
        };
    }
}
