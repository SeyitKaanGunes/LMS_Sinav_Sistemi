'use client';

import { useState } from 'react';

interface FileUploadQuestionCreatorProps {
    onSave: (data: any) => void;
    initialData?: any;
}

const DEFAULT_FILE_TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx', 'txt'];

export default function FileUploadQuestionCreator({
    onSave,
    initialData,
}: FileUploadQuestionCreatorProps) {
    const [instructions, setInstructions] = useState(
        initialData?.instructions || ''
    );
    const [allowedFileTypes, setAllowedFileTypes] = useState<string[]>(
        initialData?.allowedFileTypes || ['pdf', 'jpg', 'jpeg', 'png', 'docx']
    );
    const [maxFileSizeMB, setMaxFileSizeMB] = useState(
        initialData?.maxFileSizeMB || 10
    );
    const [maxFiles, setMaxFiles] = useState(initialData?.maxFiles || 1);

    const toggleFileType = (type: string) => {
        setAllowedFileTypes((prev) =>
            prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
        );
    };

    const handleSave = () => {
        if (!instructions.trim()) {
            alert('Instructions are required');
            return;
        }

        if (allowedFileTypes.length === 0) {
            alert('At least one file type must be allowed');
            return;
        }

        onSave({
            instructions: instructions.trim(),
            allowedFileTypes,
            maxFileSizeMB,
            maxFiles,
            requiresManualGrading: true,
        });
    };

    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-lg font-semibold mb-4">File Upload Question</h3>
                <p className="text-sm text-gray-600 mb-4">
                    Students will upload files for manual instructor grading.
                </p>
            </div>

            {/* Instructions */}
            <div>
                <label className="block text-sm font-medium mb-2">
                    Instructions <span className="text-red-500">*</span>
                </label>
                <textarea
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="e.g., Upload your research paper as a PDF file..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg min-h-[100px]"
                    required
                />
            </div>

            {/* Allowed File Types */}
            <div>
                <label className="block text-sm font-medium mb-2">Allowed File Types</label>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                    {DEFAULT_FILE_TYPES.map((type) => (
                        <label
                            key={type}
                            className="flex items-center gap-2 p-2 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50"
                        >
                            <input
                                type="checkbox"
                                checked={allowedFileTypes.includes(type)}
                                onChange={() => toggleFileType(type)}
                                className="w-4 h-4"
                            />
                            <span className="text-sm">.{type}</span>
                        </label>
                    ))}
                </div>
                <p className="text-xs text-gray-500 mt-2">
                    Selected: {allowedFileTypes.join(', ') || 'None'}
                </p>
            </div>

            {/* Max File Size */}
            <div>
                <label className="block text-sm font-medium mb-2">
                    Max File Size (MB)
                </label>
                <input
                    type="number"
                    value={maxFileSizeMB}
                    onChange={(e) => setMaxFileSizeMB(Number(e.target.value))}
                    min={1}
                    max={50}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <p className="text-xs text-gray-500 mt-1">
                    Maximum: 50 MB per file
                </p>
            </div>

            {/* Max Files */}
            <div>
                <label className="block text-sm font-medium mb-2">
                    Max Number of Files
                </label>
                <input
                    type="number"
                    value={maxFiles}
                    onChange={(e) => setMaxFiles(Number(e.target.value))}
                    min={1}
                    max={10}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
                <p className="text-xs text-gray-500 mt-1">
                    Students can upload up to {maxFiles} file{maxFiles > 1 ? 's' : ''}
                </p>
            </div>

            {/* Manual Grading Notice */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                <div className="flex items-start gap-2">
                    <span className="text-yellow-600">⚠️</span>
                    <div>
                        <p className="text-sm font-medium text-yellow-800">
                            Manual Grading Required
                        </p>
                        <p className="text-xs text-yellow-700 mt-1">
                            File upload questions require instructor review and manual grading.
                        </p>
                    </div>
                </div>
            </div>

            {/* Save Button */}
            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={handleSave}
                    className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                >
                    Save Question
                </button>
            </div>
        </div>
    );
}
