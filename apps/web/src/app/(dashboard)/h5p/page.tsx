'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';

interface H5PContent {
  id: string;
  title: string;
  description: string | null;
  libraryName: string;
  majorVersion: number;
  minorVersion: number;
  createdAt: string;
  course?: { id: string; title: string } | null;
  module?: { id: string; title: string } | null;
}

export default function H5PContentsPage() {
  const searchParams = useSearchParams();
  const courseId = searchParams?.get('courseId') || '';

  const [contents, setContents] = useState<H5PContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  const loadContents = async () => {
    try {
      setLoading(true);
      setError('');
      const query = courseId ? `?courseId=${encodeURIComponent(courseId)}` : '';
      const data = await api.request<H5PContent[]>(`/h5p${query}`);
      setContents(data || []);
    } catch (err: any) {
      setError(err.message || 'Failed to load H5P contents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContents();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId]);

  const filteredContents = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return contents;
    return contents.filter((c) =>
      c.title.toLowerCase().includes(q) ||
      c.course?.title?.toLowerCase().includes(q) ||
      c.module?.title?.toLowerCase().includes(q) ||
      c.libraryName.toLowerCase().includes(q)
    );
  }, [contents, filter]);

  const handleDelete = async (id: string) => {
    const ok = confirm('Delete this H5P content? This cannot be undone.');
    if (!ok) return;

    try {
      await api.request(`/h5p/${id}`, { method: 'DELETE' });
      await loadContents();
    } catch (err: any) {
      alert(err.message || 'Failed to delete H5P content');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">H5P Contents</h1>
        <Link href={`/h5p/upload${courseId ? `?courseId=${encodeURIComponent(courseId)}` : ''}`} className="btn btn-primary">
          + Upload H5P
        </Link>
      </div>

      <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <input
          type="text"
          placeholder="Search..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="input max-w-md"
        />
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300 px-4 py-2 rounded-lg">
            {error}
          </div>
        )}
      </div>

      {filteredContents.length === 0 ? (
        <div className="text-center py-12">
          <p className="text-gray-500 text-lg mb-4">
            {filter ? 'No contents found' : 'No H5P content uploaded yet'}
          </p>
          {!filter && (
            <Link href="/h5p/upload" className="text-blue-600 hover:text-blue-700 font-medium">
              Upload your first H5P 
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredContents.map((content) => (
            <div key={content.id} className="border border-gray-200 rounded-lg p-6 hover:shadow-lg transition">
              <div className="flex items-center justify-center w-16 h-16 bg-green-100 rounded-lg mb-4">
                <span className="text-3xl">🧩</span>
              </div>

              <h3 className="text-xl font-semibold mb-2 line-clamp-2">{content.title}</h3>

              {content.description && (
                <p className="text-gray-600 dark:text-gray-300 text-sm mb-4 line-clamp-2">
                  {content.description}
                </p>
              )}

              <div className="space-y-2 text-sm text-gray-500 dark:text-gray-400">
                {content.course && (
                  <div className="flex items-center">
                    <span className="mr-2">📚</span>
                    <span className="line-clamp-1">{content.course.title}</span>
                  </div>
                )}
                {content.module && (
                  <div className="flex items-center">
                    <span className="mr-2">📦</span>
                    <span className="line-clamp-1">{content.module.title}</span>
                  </div>
                )}
                <div className="flex items-center">
                  <span className="mr-2">🔧</span>
                  <span className="line-clamp-1">
                    {content.libraryName} {content.majorVersion}.{content.minorVersion}
                  </span>
                </div>
                <div className="flex items-center">
                  <span className="mr-2">🕒</span>
                  <span>{new Date(content.createdAt).toLocaleString()}</span>
                </div>
              </div>

              <div className="mt-4 flex gap-2">
                <Link
                  href={`/h5p/${content.id}/player`}
                  className="flex-1 bg-green-600 text-white py-2 rounded-lg hover:bg-green-700 transition text-center"
                >
                  Play 
                </Link>
                <button
                  onClick={() => handleDelete(content.id)}
                  className="px-3 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 dark:border-red-800 dark:text-red-300 dark:hover:bg-red-900/20 transition"
                  title="Delete"
                >
                  🗑️
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

