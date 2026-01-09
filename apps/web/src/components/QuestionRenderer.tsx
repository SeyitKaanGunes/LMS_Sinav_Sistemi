import React, { useState, useMemo, useEffect } from 'react';
import HotspotViewer from './HotspotViewer';

interface QuestionRendererProps {
    question: any;
    answer: any;
    onAnswerChange: (questionId: string, answer: any) => void;
    onFileUpload?: (questionId: string, files: FileList) => void;
    uploadingFiles?: boolean;
    uploadedFiles?: any[];
    t: (key: string) => string; // We accept generic string function to avoid type issues
}

const QuestionRenderer: React.FC<QuestionRendererProps> = ({
    question,
    answer,
    onAnswerChange,
    onFileUpload,
    uploadingFiles,
    uploadedFiles,
    t
}) => {
    // Stable state for Calculation variables
    const [calculationValues] = useState(() => {
        if (question.type !== 'CALCULATION') return null;
        const vars: Record<string, number> = {};
        Object.entries(question.answer?.variables || {}).forEach(([key, val]: [string, any]) => {
            vars[key] = Math.random() * (val.max - val.min) + val.min;
        });
        return vars;
    });

    if (question.type === 'SINGLE_CHOICE' && question.options) {
        return (
            <div className="space-y-2">
                {question.options.map((opt: string, i: number) => (
                    <label
                        key={i}
                        className={`flex items-center p-3 border rounded-lg cursor-pointer transition ${answer === opt
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                            : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                            }`}
                    >
                        <input
                            type="radio"
                            name={question.id}
                            value={opt}
                            checked={answer === opt}
                            onChange={() => onAnswerChange(question.id, opt)}
                            className="mr-3"
                        />
                        <span className="text-gray-700 dark:text-gray-300">{opt}</span>
                    </label>
                ))}
            </div>
        );
    }

    if (question.type === 'MULTI_CHOICE' && question.options) {
        return (
            <div className="space-y-2">
                {question.options.map((opt: string, i: number) => (
                    <label
                        key={i}
                        className={`flex items-center p-3 border rounded-lg cursor-pointer transition ${(answer || []).includes(opt)
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                            : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                            }`}
                    >
                        <input
                            type="checkbox"
                            checked={(answer || []).includes(opt)}
                            onChange={(e) => {
                                const current = answer || [];
                                if (e.target.checked) {
                                    onAnswerChange(question.id, [...current, opt]);
                                } else {
                                    onAnswerChange(question.id, current.filter((a: string) => a !== opt));
                                }
                            }}
                            className="mr-3"
                        />
                        <span className="text-gray-700 dark:text-gray-300">{opt}</span>
                    </label>
                ))}
            </div>
        );
    }

    if (question.type === 'TRUE_FALSE') {
        return (
            <div className="flex space-x-4">
                {[true, false].map((val) => (
                    <label
                        key={String(val)}
                        className={`flex-1 p-3 border rounded-lg cursor-pointer text-center transition ${answer === val
                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                            : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                            }`}
                    >
                        <input
                            type="radio"
                            name={question.id}
                            checked={answer === val}
                            onChange={() => onAnswerChange(question.id, val)}
                            className="sr-only"
                        />
                        <span className="text-gray-700 dark:text-gray-300">
                            {val ? t('yes') : t('no')}
                        </span>
                    </label>
                ))}
            </div>
        );
    }

    if (question.type === 'FILL_BLANK' || question.type === 'SHORT_ANSWER') {
        return (
            <input
                type="text"
                value={answer || ''}
                onChange={(e) => onAnswerChange(question.id, e.target.value)}
                className="input"
                placeholder="Cevabınızı yazın..."
            />
        );
    }

    if (question.type === 'LONG_ANSWER') {
        return (
            <div className="space-y-2">
                <textarea
                    value={answer || ''}
                    onChange={(e) => onAnswerChange(question.id, e.target.value)}
                    className="input min-h-[150px]"
                    placeholder="Cevabınızı buraya detaylı bir şekilde yazın..."
                />
                <div className="text-right text-xs text-gray-500">
                    {(answer || '').length} karakter
                </div>
            </div>
        );
    }

    if (question.type === 'CODE_EXECUTION') {
        return (
            <div className="space-y-2">
                <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                        Dil: {question.answer?.language || 'javascript'}
                    </span>
                </div>
                <textarea
                    value={answer ?? question.answer?.initialCode ?? ''}
                    onChange={(e) => onAnswerChange(question.id, e.target.value)}
                    className="input font-mono min-h-[200px] bg-gray-900 text-gray-100 border-gray-700"
                    placeholder="// Kodunuzu buraya yazın..."
                    spellCheck={false}
                />
            </div>
        );
    }

    if (question.type === 'MATCHING') {
        const leftItems = question.options || [];
        const rightItems = question.matches || question.answer?.matchOptions || question.answer?.rightOptions || [];
        const currentAnswer = answer || {};

        return (
            <div className="space-y-4">
                {leftItems.map((leftItem: string, idx: number) => {
                    const selectedMatch = currentAnswer[leftItem] || '';

                    return (
                        <div key={idx} className="flex flex-col md:flex-row md:items-center gap-4 p-3 border rounded-lg bg-gray-50 dark:bg-gray-800/50">
                            <div className="flex-1 font-medium text-gray-900 dark:text-white">
                                {leftItem}
                            </div>
                            <div className="hidden md:block text-gray-400">➡️</div>
                            <div className="flex-1">
                                <select
                                    value={selectedMatch}
                                    onChange={(e) => {
                                        onAnswerChange(question.id, {
                                            ...currentAnswer,
                                            [leftItem]: e.target.value
                                        });
                                    }}
                                    className="input"
                                >
                                    <option value="">Eşleşme seçin...</option>
                                    {rightItems.map((rightItem: string, rIdx: number) => (
                                        <option key={rIdx} value={rightItem}>
                                            {rightItem}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    );
                })}
            </div>
        );
    }

    if (question.type === 'ORDERING' && question.options) {
        const currentOrder = answer || question.options;

        const moveItem = (index: number, direction: 'up' | 'down') => {
            const newOrder = [...currentOrder];
            if (direction === 'up' && index > 0) {
                [newOrder[index], newOrder[index - 1]] = [newOrder[index - 1], newOrder[index]];
            } else if (direction === 'down' && index < newOrder.length - 1) {
                [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
            }
            onAnswerChange(question.id, newOrder);
        };

        return (
            <div className="space-y-2">
                {currentOrder.map((item: string, index: number) => (
                    <div key={`${item}-${index}`} className="flex items-center gap-3 p-3 border rounded-lg">
                        <div className="flex flex-col space-y-1">
                            <button
                                type="button"
                                onClick={() => moveItem(index, 'up')}
                                disabled={index === 0}
                                className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"
                            >
                                ▲
                            </button>
                            <button
                                type="button"
                                onClick={() => moveItem(index, 'down')}
                                disabled={index === currentOrder.length - 1}
                                className="p-1 rounded hover:bg-gray-100 disabled:opacity-30"
                            >
                                ▼
                            </button>
                        </div>
                        <div className="flex-1 font-medium">
                            {index + 1}. {item}
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (question.type === 'FILE_UPLOAD') {
        return (
            <div className="space-y-4">
                {/* Instructions */}
                {question.answer?.instructions && (
                    <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-md">
                        <p className="text-sm text-blue-800 dark:text-blue-200">
                            📋 {question.answer.instructions}
                        </p>
                    </div>
                )}

                {/* File constraints */}
                <div className="text-sm text-gray-600 dark:text-gray-400 space-y-1">
                    <p>• İzin verilen dosya tipleri: {question.answer?.allowedFileTypes?.join(', ') || 'tüm tipler'}</p>
                    <p>• Maksimum dosya boyutu: {question.answer?.maxFileSizeMB || 10} MB</p>
                    <p>• Maksimum dosya sayısı: {question.answer?.maxFiles || 1}</p>
                </div>

                {/* File input */}
                <div>
                    <input
                        type="file"
                        multiple={(question.answer?.maxFiles || 1) > 1}
                        accept={question.answer?.allowedFileTypes?.map((t: string) => `.${t}`).join(',')}
                        onChange={(e) => e.target.files && onFileUpload && onFileUpload(question.id, e.target.files)}
                        className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 dark:file:bg-blue-900/30 dark:file:text-blue-300"
                        disabled={uploadingFiles}
                    />
                </div>

                {/* Upload status */}
                {uploadingFiles && (
                    <div className="flex items-center gap-2 text-sm text-blue-600">
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                        <span>Dosyalar yükleniyor...</span>
                    </div>
                )}

                {/* Uploaded files list */}
                {uploadedFiles && uploadedFiles.length > 0 && (
                    <div className="space-y-2">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Yüklenen Dosyalar:</p>
                        <div className="space-y-1">
                            {uploadedFiles.map((file: any, idx: number) => (
                                <div key={idx} className="flex items-center gap-2 p-2 bg-green-50 dark:bg-green-900/20 rounded-md text-sm">
                                    <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span className="text-green-800 dark:text-green-200">
                                        {file.originalName} ({(file.sizeBytes / 1024).toFixed(1)} KB)
                                    </span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    }

    if (question.type === 'HOTSPOT') {
        const questionData = question.answer;
        // Map selected labels to indices for the viewer
        const selectedIndices = (answer?.selectedHotspots || [])
            .map((label: string) => questionData?.hotspots?.findIndex((h: any) => h.label === label))
            .filter((idx: number) => idx !== -1);

        return (
            <div className="space-y-4">
                <div className="border rounded-lg p-4 bg-gray-50 dark:bg-gray-900 overflow-hidden">
                    <HotspotViewer
                        imageUrl={(() => {
                            let url = questionData?.imageUrl;
                            if (url && url.startsWith('/')) {
                                // NEXT_PUBLIC_API_URL is like http://localhost:4000/api
                                // We need http://localhost:4000
                                const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';
                                const baseUrl = apiUrl.replace(/\/api\/?$/, '');
                                url = `${baseUrl}${url}`;
                            }
                            return url;
                        })()}
                        imageWidth={questionData?.imageWidth || 800}
                        imageHeight={questionData?.imageHeight || 600}
                        hotspots={questionData?.hotspots || []}
                        selectedHotspots={selectedIndices}
                        onSelectionChange={(indices: number[]) => {
                            // Map indices back to labels
                            const selectedLabels = indices.map((idx: number) => questionData?.hotspots[idx]?.label).filter(Boolean);
                            onAnswerChange(question.id, {
                                selectedHotspots: selectedLabels
                            });
                        }}
                        isMultiple={questionData?.isMultiple}
                    />
                </div>
                <div className="text-sm text-gray-500 text-center">
                    {questionData?.isMultiple ? 'Birden fazla seçim yapabilirsiniz.' : 'Tek bir seçim yapınız.'}
                </div>
            </div>
        );
    }

    if (question.type === 'CALCULATION') {
        const questionData = question.answer;
        // Use stable local state variables
        const values = calculationValues || {};

        return (
            <div className="space-y-4">
                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-lg">
                    <p className="text-sm font-semibold text-blue-900 dark:text-blue-300 mb-2">
                        Formül: <code className="font-mono">{questionData?.formula}</code>
                    </p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {Object.entries(values).map(([varName, value]) => (
                            <div key={varName} className="bg-white dark:bg-gray-800 p-2 rounded">
                                <span className="font-mono font-semibold">{varName}</span> = {' '}
                                <span className="font-mono">{(value as number).toFixed(questionData?.decimalPlaces || 2)}</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div>
                    <label className="label">
                        Cevabınız{questionData?.unit && ` (${questionData.unit})`}
                    </label>
                    <input
                        type="number"
                        step="0.01"
                        value={answer?.result ?? ''}
                        onChange={(e) => {
                            onAnswerChange(question.id, {
                                result: parseFloat(e.target.value),
                                generatedValues: values, // Pass strict values
                            });
                        }}
                        className="input"
                        placeholder="Hesaplanan değeri girin"
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="text-red-500">
            Desteklenmeyen soru tipi: {question.type}
        </div>
    );
};

export default React.memo(QuestionRenderer);
