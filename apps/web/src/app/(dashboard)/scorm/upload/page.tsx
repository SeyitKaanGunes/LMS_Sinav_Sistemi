'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';

export default function SCORMUploadPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [file, setFile] = useState<File | null>(null);
    const [courseId, setCourseId] = useState('');
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const initialCourseId = searchParams?.get('courseId');
        if (initialCourseId) setCourseId(initialCourseId);
    }, [searchParams]);

    const handleUpload = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!file) {
            setError('Please select a SCORM package (ZIP file)');
            return;
        }

        if (!courseId) {
            setError('Please enter a course ID');
            return;
        }

        try {
            setUploading(true);
            setError('');

            const formData = new FormData();
            formData.append('file', file);
            formData.append('courseId', courseId);

            const data = await api.request<{ package: { id: string } }>('/scorm/upload', {
                method: 'POST',
                body: formData,
                isFormData: true,
            });

            alert('SCORM package uploaded successfully!');
            router.push(`/scorm/${data.package.id}/player`);
        } catch (err: any) {
            setError(err.message || 'Failed to upload SCORM package');
        } finally {
            setUploading(false);
        }
    };

    return (
        <div className="container mx-auto px-4 py-8">
            <div className="max-w-2xl mx-auto">
                <h1 className="text-3xl font-bold mb-8">Upload SCORM Package</h1>

                <form onSubmit={handleUpload} className="space-y-6">
                    {/* Course ID Input */}
                    <div>
                        <label htmlFor="courseId" className="label">
                            Course ID
                        </label>
                        <input
                            type="text"
                            id="courseId"
                            value={courseId}
                            onChange={(e) => setCourseId(e.target.value)}
                            className="input"
                            placeholder="Enter course ID"
                            required
                        />
                    </div>

                    {/* File Input */}
                    <div>
                        <label htmlFor="file" className="label">
                            SCORM Package (ZIP)
                        </label>
                        <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center bg-white/60 dark:bg-gray-800/60">
                            <input
                                type="file"
                                id="file"
                                accept=".zip"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                className="hidden"
                            />
                            <label
                                htmlFor="file"
                                className="cursor-pointer text-blue-600 hover:text-blue-700"
                            >
                                {file ? (
                                    <div>
                                        <p className="font-medium">{file.name}</p>
                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                            {(file.size / 1024 / 1024).toFixed(2)} MB
                                        </p>
                                    </div>
                                ) : (
                                    <div>
                                        <p className="text-lg mb-2">📦 Click to select SCORM package</p>
                                        <p className="text-sm text-gray-500 dark:text-gray-400">ZIP file, max 100MB</p>
                                    </div>
                                )}
                            </label>
                        </div>
                    </div>

                    {/* Error Message */}
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300 px-4 py-3 rounded-lg">
                            {error}
                        </div>
                    )}

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={uploading || !file || !courseId}
                        className="w-full btn btn-primary py-3 disabled:bg-gray-400 disabled:cursor-not-allowed"
                    >
                        {uploading ? (
                            <span className="flex items-center justify-center">
                                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                </svg>
                                Uploading...
                            </span>
                        ) : (
                            'Upload SCORM Package'
                        )}
                    </button>
                </form>

                {/* Info */}
                <div className="mt-8 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <h3 className="font-medium text-blue-900 mb-2">ℹ️ SCORM Package Requirements</h3>
                    <ul className="text-sm text-blue-800 dark:text-blue-300 space-y-1">
                        <li>• Must be a ZIP file</li>
                        <li>• Must contain imsmanifest.xml</li>
                        <li>• Supports SCORM 1.2 and SCORM 2004</li>
                        <li>• Maximum file size: 100MB</li>
                    </ul>
                </div>
            </div>
        </div>
    );
}
