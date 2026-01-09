'use client';

import { useState, useEffect } from 'react';

interface ManualGradingProps {
    attemptId: string;
    questionId: string;
    studentAnswer: {
        files: {
            filename: string;
            originalName: string;
            mimeType: string;
            sizeBytes: number;
        }[];
    };
    maxPoints: number;
    currentGrade?: {
        score: number;
        feedback: string;
    };
    onGradeSubmit: (score: number, feedback: string) => Promise<void>;
}

export default function ManualGradingInterface({
    attemptId,
    questionId,
    studentAnswer,
    maxPoints,
    currentGrade,
    onGradeSubmit,
}: ManualGradingProps) {
    const [score, setScore] = useState(currentGrade?.score ?? 0);
    const [feedback, setFeedback] = useState(currentGrade?.feedback ?? '');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async () => {
        if (score < 0 || score > maxPoints) {
            alert(`Score must be between 0 and ${maxPoints}`);
            return;
        }

        setLoading(true);
        try {
            await onGradeSubmit(score, feedback);
            alert('Grade saved successfully!');
        } catch (error) {
            console.error('Grading error:', error);
            alert('Failed to save grade');
        } finally {
            setLoading(false);
        }
    };

    const formatFileSize = (bytes: number) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    const getFileUrl = (filename: string) => {
        return `http://localhost:4000/storage/uploads/${filename}`;
    };

    return (
        <div className="border border-gray-200 rounded-lg p-6 bg-white">
            <h3 className="text-lg font-semibold mb-4">Manual Grading</h3>

            {/* Uploaded Files */}
            <div className="mb-6">
                <h4 className="text-sm font-medium mb-3">Student Submission:</h4>
                <div className="space-y-2">
                    {studentAnswer.files.map((file, idx) => (
                        <div
                            key={idx}
                            className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg"
                        >
                            <span className="text-2xl">📄</span>
                            <div className="flex-1">
                                <p className="text-sm font-medium text-gray-900">
                                    {file.originalName}
                                </p>
                                <p className="text-xs text-gray-500">
                                    {formatFileSize(file.sizeBytes)} • {file.mimeType}
                                </p>
                            </div>
                            <a
                                href={getFileUrl(file.filename)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                            >
                                Download
                            </a>
                        </div>
                    ))}
                </div>
            </div>

            {/* Score Input */}
            <div className="mb-4">
                <label className="block text-sm font-medium mb-2">
                    Score (out of {maxPoints})
                </label>
                <input
                    type="number"
                    value={score}
                    onChange={(e) => setScore(Number(e.target.value))}
                    min={0}
                    max={maxPoints}
                    step={0.5}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
            </div>

            {/* Feedback */}
            <div className="mb-4">
                <label className="block text-sm font-medium mb-2">Feedback</label>
                <textarea
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Provide feedback to the student..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg min-h-[100px]"
                />
            </div>

            {/* Quick Score Buttons */}
            <div className="flex gap-2 mb-4">
                <button
                    type="button"
                    onClick={() => setScore(0)}
                    className="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50"
                >
                    0
                </button>
                <button
                    type="button"
                    onClick={() => setScore(maxPoints / 2)}
                    className="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50"
                >
                    {maxPoints / 2}
                </button>
                <button
                    type="button"
                    onClick={() => setScore(maxPoints)}
                    className="px-3 py-1 text-sm border border-gray-300 rounded hover:bg-gray-50"
                >
                    {maxPoints}
                </button>
            </div>

            {/* Submit Button */}
            <button
                onClick={handleSubmit}
                disabled={loading}
                className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
            >
                {loading ? 'Saving...' : currentGrade ? 'Update Grade' : 'Submit Grade'}
            </button>

            {currentGrade && (
                <p className="text-xs text-gray-500 mt-2 text-center">
                    Previously graded: {currentGrade.score}/{maxPoints}
                </p>
            )}
        </div>
    );
}
