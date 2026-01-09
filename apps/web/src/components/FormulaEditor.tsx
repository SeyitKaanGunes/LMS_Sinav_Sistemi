'use client';

import { useState, useEffect } from 'react';

interface FormulaEditorProps {
    value: string;
    variables: string[];
    onChange: (value: string) => void;
    onValidate?: (valid: boolean, error?: string) => void;
}

const MATH_FUNCTIONS = [
    // Trig
    'sin', 'cos', 'tan', 'asin', 'acos', 'atan',
    // Log/Exp
    'log', 'log10', 'log2', 'ln', 'exp', 'pow',
    // Stats
    'abs', 'min', 'max', 'round', 'floor', 'ceil',
    // Roots
    'sqrt', 'cbrt',
    // Constants
    'PI', 'E',
    // Helpers
    'deg2rad', 'rad2deg',
];

const OPERATORS = ['+', '-', '*', '/', '^', '(', ')'];

export default function FormulaEditor({
    value,
    variables,
    onChange,
    onValidate,
}: FormulaEditorProps) {
    const [error, setError] = useState<string | null>(null);
    const [showHelp, setShowHelp] = useState(false);

    useEffect(() => {
        validateFormula(value);
    }, [value]);

    const validateFormula = (formula: string) => {
        if (!formula) {
            setError(null);
            onValidate?.(true);
            return;
        }

        try {
            // Check for invalid characters
            if (!/^[a-zA-Z0-9\s+\-*/().^_,]+$/.test(formula)) {
                throw new Error('Formula contains invalid characters');
            }

            // Check balanced parentheses
            let balance = 0;
            for (const char of formula) {
                if (char === '(') balance++;
                if (char === ')') balance--;
                if (balance < 0) throw new Error('Unbalanced parentheses');
            }
            if (balance !== 0) throw new Error('Unbalanced parentheses');

            setError(null);
            onValidate?.(true);
        } catch (err: any) {
            setError(err.message);
            onValidate?.(false, err.message);
        }
    };

    const insertText = (text: string) => {
        onChange(value + text);
    };

    const highlightSyntax = (formula: string) => {
        if (!formula) return <span className="text-gray-400">Enter formula...</span>;

        const parts: React.ReactNode[] = [];
        let currentToken = '';
        let index = 0;

        const pushToken = (token: string, type: string) => {
            if (!token) return;

            let className = 'text-gray-900 dark:text-white';

            if (variables.includes(token)) {
                className = 'text-blue-600 dark:text-blue-400 font-semibold'; // Variables
            } else if (MATH_FUNCTIONS.includes(token)) {
                className = 'text-purple-600 dark:text-purple-400'; // Functions
            } else if (OPERATORS.includes(token)) {
                className = 'text-orange-600 dark:text-orange-400'; // Operators
            } else if (!isNaN(Number(token))) {
                className = 'text-green-600 dark:text-green-400'; // Numbers
            }

            parts.push(
                <span key={index++} className={className}>
                    {token}
                </span>
            );
        };

        for (let i = 0; i < formula.length; i++) {
            const char = formula[i];

            if (/[a-zA-Z_]/.test(char)) {
                currentToken += char;
            } else {
                if (currentToken) {
                    pushToken(currentToken, 'identifier');
                    currentToken = '';
                }

                if (char === ' ') {
                    parts.push(<span key={index++}> </span>);
                } else if (OPERATORS.includes(char)) {
                    pushToken(char, 'operator');
                } else if (/\d/.test(char)) {
                    let num = char;
                    while (i + 1 < formula.length && /[\d.]/.test(formula[i + 1])) {
                        num += formula[++i];
                    }
                    pushToken(num, 'number');
                } else {
                    parts.push(<span key={index++}>{char}</span>);
                }
            }
        }

        if (currentToken) {
            pushToken(currentToken, 'identifier');
        }

        return parts;
    };

    return (
        <div className="space-y-3">
            {/* Formula Input with Syntax Highlighting */}
            <div className="relative">
                <div className="absolute inset-0 pointer-events-none font-mono text-sm p-3 whitespace-pre-wrap break-words">
                    {highlightSyntax(value)}
                </div>
                <textarea
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    className="w-full font-mono text-sm p-3 border-2 border-gray-300 dark:border-gray-600 rounded-lg bg-transparent text-transparent caret-blue-600 resize-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                    style={{ caretColor: '#2563eb' }}
                    rows={3}
                    placeholder="Example: sqrt(a^2 + b^2)"
                />
            </div>

            {/* Error Message */}
            {error && (
                <div className="bg-red-50 dark:bg-red-900/20 p-2 rounded text-sm text-red-600 dark:text-red-400">
                    ⚠️ {error}
                </div>
            )}

            {/* Quick Insert Buttons */}
            <div className="space-y-2">
                <div className="flex flex-wrap gap-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 mr-2">Functions:</span>
                    {['sin', 'cos', 'tan', 'log', 'sqrt', 'pow', 'abs'].map((func) => (
                        <button
                            key={func}
                            onClick={() => insertText(`${func}()`)}
                            className="px-2 py-1 text-xs bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 rounded hover:bg-purple-200 dark:hover:bg-purple-900/50"
                        >
                            {func}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap gap-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 mr-2">Constants:</span>
                    {['PI', 'E'].map((constant) => (
                        <button
                            key={constant}
                            onClick={() => insertText(constant)}
                            className="px-2 py-1 text-xs bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 rounded hover:bg-green-200 dark:hover:bg-green-900/50"
                        >
                            {constant}
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap gap-1">
                    <span className="text-xs font-semibold text-gray-600 dark:text-gray-400 mr-2">Operators:</span>
                    {['+', '-', '*', '/', '^', '(', ')'].map((op) => (
                        <button
                            key={op}
                            onClick={() => insertText(op)}
                            className="px-2 py-1 text-xs bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300 rounded hover:bg-orange-200 dark:hover:bg-orange-900/50"
                        >
                            {op}
                        </button>
                    ))}
                </div>
            </div>

            {/* Help Toggle */}
            <button
                onClick={() => setShowHelp(!showHelp)}
                className="text-xs text-blue-600 dark:text-blue-400 hover:underline"
            >
                {showHelp ? '▼ Hide' : '▶ Show'} Available Functions
            </button>

            {/* Help Panel */}
            {showHelp && (
                <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded text-xs space-y-2">
                    <div>
                        <strong>Trigonometric:</strong> sin, cos, tan, asin, acos, atan
                    </div>
                    <div>
                        <strong>Logarithmic:</strong> log (natural), log10, log2, ln
                    </div>
                    <div>
                        <strong>Exponential:</strong> exp(x) = e^x, pow(base, exp)
                    </div>
                    <div>
                        <strong>Statistical:</strong> abs, min, max, round, floor, ceil
                    </div>
                    <div>
                        <strong>Roots:</strong> sqrt, cbrt (cube root)
                    </div>
                    <div>
                        <strong>Constants:</strong> PI (3.14159...), E (2.71828...)
                    </div>
                    <div>
                        <strong>Helpers:</strong> deg2rad(degrees), rad2deg(radians)
                    </div>
                </div>
            )}
        </div>
    );
}
