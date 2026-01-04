'use client';

import { useState } from 'react';

export interface FillInBlankData {
    text: string;
    blanks: Array<{
        id: string;
        correctAnswers: string[];
        caseSensitive: boolean;
        position?: number;
    }>;
}

interface Props {
    value: FillInBlankData | null;
    onChange: (value: FillInBlankData) => void;
}

export default function FillInBlankQuestionCreator({ value, onChange }: Props) {
    const [text, setText] = useState(value?.text || '');
    const [blanks, setBlanks] = useState(value?.blanks || []);

    const detectBlanks = (inputText: string) => {
        const blankCount = (inputText.match(/_____/g) || []).length;
        const newBlanks = [];

        for (let i = 0; i < blankCount; i++) {
            const existingBlank = blanks[i];
            newBlanks.push({
                id: existingBlank?.id || `blank_${Date.now()}_${i}`,
                correctAnswers: existingBlank?.correctAnswers || [''],
                caseSensitive: existingBlank?.caseSensitive ?? false,
            });
        }

        return newBlanks;
    };

    const handleTextChange = (newText: string) => {
        setText(newText);
        const newBlanks = detectBlanks(newText);
        setBlanks(newBlanks);
        onChange({ text: newText, blanks: newBlanks });
    };

    const updateBlankAnswer = (blankIdx: number, answerIdx: number, value: string) => {
        const newBlanks = [...blanks];
        newBlanks[blankIdx].correctAnswers[answerIdx] = value;
        setBlanks(newBlanks);
        onChange({ text, blanks: newBlanks });
    };

    const addAlternativeAnswer = (blankIdx: number) => {
        const newBlanks = [...blanks];
        newBlanks[blankIdx].correctAnswers.push('');
        setBlanks(newBlanks);
        onChange({ text, blanks: newBlanks });
    };

    const removeAlternativeAnswer = (blankIdx: number, answerIdx: number) => {
        const newBlanks = [...blanks];
        newBlanks[blankIdx].correctAnswers = newBlanks[blankIdx].correctAnswers.filter(
            (_, i) => i !== answerIdx
        );
        setBlanks(newBlanks);
        onChange({ text, blanks: newBlanks });
    };

    const toggleCaseSensitive = (blankIdx: number) => {
        const newBlanks = [...blanks];
        newBlanks[blankIdx].caseSensitive = !newBlanks[blankIdx].caseSensitive;
        setBlanks(newBlanks);
        onChange({ text, blanks: newBlanks });
    };

    return (
        <div className="space-y-6">
            {/* Question Text */}
            <div>
                <label className="block text-sm font-medium mb-2">
                    Question Text (use _____ for blanks)
                </label>
                <textarea
                    value={text}
                    onChange={(e) => handleTextChange(e.target.value)}
                    placeholder="Example: The capital of France is _____ and it's on the _____ river."
                    rows={4}
                    className="w-full px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-sm text-gray-500 mt-1">
                    {blanks.length} blank{blanks.length !== 1 ? 's' : ''} detected
                </p>
            </div>

            {/* Blank Configuration */}
            {blanks.length > 0 && (
                <div className="space-y-4">
                    <h3 className="text-lg font-semibold">Configure Blanks</h3>
                    {blanks.map((blank, blankIdx) => (
                        <div key={blank.id} className="border border-gray-200 rounded-lg p-4">
                            <div className="flex justify-between items-center mb-3">
                                <h4 className="font-medium">Blank {blankIdx + 1}</h4>
                                <label className="flex items-center text-sm">
                                    <input
                                        type="checkbox"
                                        checked={blank.caseSensitive}
                                        onChange={() => toggleCaseSensitive(blankIdx)}
                                        className="mr-2"
                                    />
                                    Case sensitive
                                </label>
                            </div>

                            <div className="space-y-2">
                                {blank.correctAnswers.map((answer, answerIdx) => (
                                    <div key={answerIdx} className="flex gap-2">
                                        <input
                                            type="text"
                                            value={answer}
                                            onChange={(e) => updateBlankAnswer(blankIdx, answerIdx, e.target.value)}
                                            placeholder={answerIdx === 0 ? 'Correct answer' : 'Alternative answer'}
                                            className="flex-1 px-3 py-2 border border-gray-300 rounded focus:ring-2 focus:ring-blue-500"
                                        />
                                        {answerIdx > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => removeAlternativeAnswer(blankIdx, answerIdx)}
                                                className="text-red-600 hover:text-red-700 px-2"
                                            >
                                                ✕
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>

                            <button
                                type="button"
                                onClick={() => addAlternativeAnswer(blankIdx)}
                                className="mt-2 text-sm text-blue-600 hover:text-blue-700"
                            >
                                + Add alternative answer
                            </button>
                        </div>
                    ))}
                </div>
            )}

            {/* Preview */}
            {text && blanks.length > 0 && (
                <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                    <h4 className="font-semibold mb-2">Preview</h4>
                    <div className="text-sm">
                        {text.split('_____').map((part, idx) => (
                            <span key={idx}>
                                {part}
                                {idx < blanks.length && (
                                    <span className="inline-block px-2 py-1 bg-blue-100 text-blue-600 rounded mx-1">
                                        [blank {idx + 1}]
                                    </span>
                                )}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
