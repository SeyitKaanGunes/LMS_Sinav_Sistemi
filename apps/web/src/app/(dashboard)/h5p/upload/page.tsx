'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';

export default function H5PUploadPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [file, setFile] = useState<File | null>(null);
  const [courseId, setCourseId] = useState('');
  const [moduleId, setModuleId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const initialCourseId = searchParams?.get('courseId');
    const initialModuleId = searchParams?.get('moduleId');
    if (initialCourseId) setCourseId(initialCourseId);
    if (initialModuleId) setModuleId(initialModuleId);
  }, [searchParams]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!file) {
      setError('Please select an H5P file (.h5p)');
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
      formData.append('h5pFile', file);
      formData.append('courseId', courseId);
      if (moduleId) formData.append('moduleId', moduleId);
      if (title) formData.append('title', title);
      if (description) formData.append('description', description);

      const data = await api.request<{ id: string }>('/h5p/upload', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });

      alert('H5P uploaded successfully!');
      router.push(`/h5p/${data.id}/player`);
    } catch (err: any) {
      setError(err.message || 'Failed to upload H5P');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="max-w-2xl mx-auto">
        <h1 className="text-3xl font-bold mb-8">Upload H5P</h1>

        <form onSubmit={handleUpload} className="space-y-6">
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

          <div>
            <label htmlFor="moduleId" className="label">
              Module ID (optional)
            </label>
            <input
              type="text"
              id="moduleId"
              value={moduleId}
              onChange={(e) => setModuleId(e.target.value)}
              className="input"
              placeholder="Enter module ID (optional)"
            />
          </div>

          <div>
            <label htmlFor="title" className="label">
              Title (optional)
            </label>
            <input
              type="text"
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="input"
              placeholder="Override title (optional)"
            />
          </div>

          <div>
            <label htmlFor="description" className="label">
              Description (optional)
            </label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="input min-h-[120px] resize-y"
              placeholder="Description (optional)"
              rows={4}
            />
          </div>

          <div>
            <label htmlFor="file" className="label">
              H5P File (.h5p)
            </label>
            <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center bg-white/60 dark:bg-gray-800/60">
              <input
                type="file"
                id="file"
                accept=".h5p"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="hidden"
              />
              <label htmlFor="file" className="cursor-pointer text-green-600 hover:text-green-700">
                {file ? (
                  <div>
                    <p className="font-medium">{file.name}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {(file.size / 1024 / 1024).toFixed(2)} MB
                    </p>
                  </div>
                ) : (
                  <div>
                    <p className="text-lg mb-2">🧩 Click to select H5P file</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">.h5p file, max 100MB</p>
                  </div>
                )}
              </label>
            </div>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={uploading || !file || !courseId}
            className="w-full btn btn-primary py-3 disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            {uploading ? (
              <span className="flex items-center justify-center">
                <svg
                  className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                  xmlns="http://www.w3.org/2000/svg"
                  fill="none"
                  viewBox="0 0 24 24"
                >
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                Uploading...
              </span>
            ) : (
              'Upload H5P'
            )}
          </button>
        </form>

        <div className="mt-8 p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
          <h3 className="font-medium text-blue-900 mb-2">ℹ️ H5P Requirements</h3>
          <ul className="text-sm text-blue-800 dark:text-blue-300 space-y-1">
            <li> Must be an `.h5p` file</li>
            <li> Must include `h5p.json` and `content/content.json`</li>
            <li> Maximum file size: 100MB</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

