'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

export default function SCORMUploadPage() {
    const router = useRouter();
    const [file, setFile] = useState<File | null>(null);
    const [courseId, setCourseId] = useState('');
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');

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

            const response = await fetch('/api/scorm/upload', {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`,
                },
                body: formData,
            });

            if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error || 'Upload failed');
            }

            const data = await response.json();

            alert('SCORM package uploaded successfully!');
            router.push(`/scorm/${data.package.id}`);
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
                        <label htmlFor="courseId" className="block text-sm font-medium mb-2">
                            Course ID
                        </label>
                        <input
                            type="text"
                            id="courseId"
                            value={courseId}
                            onChange={(e) => setCourseId(e.target.value)}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                            placeholder="Enter course ID"
                            required
                        />
                    </div>

                    {/* File Input */}
                    <div>
                        <label htmlFor="file" className="block text-sm font-medium mb-2">
                            SCORM Package (ZIP)
                        </label>
                        <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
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
                                        <p className="text-sm text-gray-500">
                                            {(file.size / 1024 / 1024).toFixed(2)} MB
                                        </p>
                                    </div>
                                ) : (
                                    <div>
                                        <p className="text-lg mb-2">📦 Click to select SCORM package</p>
                                        <p className="text-sm text-gray-500">ZIP file, max 100MB</p>
                                    </div>
                                )}
                            </label>
                        </div>
                    </div>

                    {/* Error Message */}
                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                            {error}
                        </div>
                    )}

                    {/* Submit Button */}
                    <button
                        type="submit"
                        disabled={uploading || !file || !courseId}
                        className="w-full bg-blue-600 text-white py-3 px-6 rounded-lg font-medium hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition"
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
                <div className="mt-8 p-4 bg-blue-50 rounded-lg">
                    <h3 className="font-medium text-blue-900 mb-2">ℹ️ SCORM Package Requirements</h3>
                    <ul className="text-sm text-blue-800 space-y-1">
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
