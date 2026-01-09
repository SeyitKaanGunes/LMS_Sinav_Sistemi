'use client';

import { useState, useRef } from 'react';

interface FileUploadAnswerProps {
    questionData: {
        instructions: string;
        allowedFileTypes: string[];
        maxFileSizeMB: number;
        maxFiles: number;
    };
    onAnswer: (answer: { files: File[] }) => void;
    initialAnswer?: { files: any[] };
    disabled?: boolean;
}

export default function FileUploadAnswer({
    questionData,
    onAnswer,
    initialAnswer,
    disabled = false,
}: FileUploadAnswerProps) {
    const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
    const [submittedFiles] = useState(initialAnswer?.files || []);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);

        // Validate file count
        if (files.length + selectedFiles.length > questionData.maxFiles) {
            alert(`Maximum ${questionData.maxFiles} file(s) allowed`);
            return;
        }

        // Validate each file
        const validFiles: File[] = [];
        const errors: string[] = [];

        for (const file of files) {
            // Check file size
            const fileSizeMB = file.size / (1024 * 1024);
            if (fileSizeMB > questionData.maxFileSizeMB) {
                errors.push(`${file.name}: exceeds ${questionData.maxFileSizeMB} MB`);
                continue;
            }

            // Check file type
            const extension = file.name.split('.').pop()?.toLowerCase();
            if (!extension || !questionData.allowedFileTypes.includes(extension)) {
                errors.push(
                    `${file.name}: type not allowed (allowed: ${questionData.allowedFileTypes.join(', ')})`
                );
                continue;
            }

            validFiles.push(file);
        }

        if (errors.length > 0) {
            alert('Some files were rejected:\n' + errors.join('\n'));
        }

        if (validFiles.length > 0) {
            const newFiles = [...selectedFiles, ...validFiles];
            setSelectedFiles(newFiles);
            onAnswer({ files: newFiles });
        }

        // Reset input
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const removeFile = (index: number) => {
        const newFiles = selectedFiles.filter((_, i) => i !== index);
        setSelectedFiles(newFiles);
        onAnswer({ files: newFiles });
    };

    const formatFileSize = (bytes: number) => {
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    };

    return (
        <div className="space-y-4">
            {/* Instructions */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-sm text-blue-900">{questionData.instructions}</p>
            </div>

            {/* File Requirements */}
            <div className="text-sm text-gray-600 space-y-1">
                <p>
                    <strong>Allowed types:</strong> {questionData.allowedFileTypes.join(', ')}
                </p>
                <p>
                    <strong>Max size:</strong> {questionData.maxFileSizeMB} MB per file
                </p>
                <p>
                    <strong>Max files:</strong> {questionData.maxFiles}
                </p>
            </div>

            {/* Already Submitted Files */}
            {submittedFiles.length > 0 && (
                <div>
                    <h4 className="text-sm font-semibold mb-2">Submitted Files:</h4>
                    <div className="space-y-2">
                        {submittedFiles.map((file, idx) => (
                            <div
                                key={idx}
                                className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-lg"
                            >
                                <span className="text-green-600">✓</span>
                                <div className="flex-1">
                                    <p className="text-sm font-medium text-gray-900">
                                        {file.originalName}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        {formatFileSize(file.sizeBytes)} • {file.mimeType}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* File Upload (if not disabled) */}
            {!disabled && (
                <>
                    {/* Selected Files */}
                    {selectedFiles.length > 0 && (
                        <div className="space-y-2">
                            {selectedFiles.map((file, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg"
                                >
                                    <div className="flex-1">
                                        <p className="text-sm font-medium text-gray-900">{file.name}</p>
                                        <p className="text-xs text-gray-500">
                                            {formatFileSize(file.size)} • {file.type || 'Unknown type'}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => removeFile(idx)}
                                        className="text-red-600 hover:bg-red-50 p-2 rounded"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Upload Button */}
                    {selectedFiles.length < questionData.maxFiles && (
                        <div>
                            <input
                                ref={fileInputRef}
                                type="file"
                                onChange={handleFileSelect}
                                multiple={questionData.maxFiles > 1}
                                accept={questionData.allowedFileTypes.map((t) => `.${t}`).join(',')}
                                className="hidden"
                            />
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full px-4 py-3 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 hover:bg-blue-50 transition-colors"
                            >
                                <div className="text-center">
                                    <span className="text-2xl">📁</span>
                                    <p className="text-sm font-medium text-gray-700 mt-2">
                                        Click to upload file{questionData.maxFiles > 1 ? 's' : ''}
                                    </p>
                                    <p className="text-xs text-gray-500 mt-1">
                                        {selectedFiles.length} / {questionData.maxFiles} file(s) selected
                                    </p>
                                </div>
                            </button>
                        </div>
                    )}
                </>
            )}

            {disabled && submittedFiles.length === 0 && (
                <p className="text-sm text-gray-500 italic">No files uploaded</p>
            )}
        </div>
    );
}
