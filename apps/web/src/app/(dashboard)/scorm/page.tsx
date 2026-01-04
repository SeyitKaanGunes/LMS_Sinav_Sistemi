'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';

interface SCORMPackage {
    id: string;
    title: string;
    description?: string;
    version: string;
    launchUrl: string;
    createdAt: string;
    course?: {
        id: string;
        title: string;
    };
    uploadedBy: {
        id: string;
        name: string;
    };
    _count?: {
        attempts: number;
    };
}

export default function SCORMPackagesPage() {
    const router = useRouter();
    const [packages, setPackages] = useState<SCORMPackage[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('');

    useEffect(() => {
        loadPackages();
    }, []);

    const loadPackages = async () => {
        try {
            const response = await api.request('/scorm/packages');
            setPackages(response.packages || []);
        } catch (error) {
            console.error('Failed to load SCORM packages:', error);
        } finally {
            setLoading(false);
        }
    };

    const filteredPackages = packages.filter(pkg =>
        pkg.title.toLowerCase().includes(filter.toLowerCase()) ||
        pkg.course?.title.toLowerCase().includes(filter.toLowerCase())
    );

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            </div>
        );
    }

    return (
        <div className="container mx-auto px-4 py-8">
            {/* Header */}
            <div className="flex justify-between items-center mb-8">
                <h1 className="text-3xl font-bold">SCORM Packages</h1>
                <Link
                    href="/scorm/upload"
                    className="bg-blue-600 text-white px-6 py-2 rounded-lg hover:bg-blue-700 transition"
                >
                    + Upload Package
                </Link>
            </div>

            {/* Search */}
            <div className="mb-6">
                <input
                    type="text"
                    placeholder="Search packages..."
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="w-full max-w-md px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
            </div>

            {/* Packages Grid */}
            {filteredPackages.length === 0 ? (
                <div className="text-center py-12">
                    <p className="text-gray-500 text-lg mb-4">
                        {filter ? 'No packages found' : 'No SCORM packages uploaded yet'}
                    </p>
                    {!filter && (
                        <Link
                            href="/scorm/upload"
                            className="text-blue-600 hover:text-blue-700 font-medium"
                        >
                            Upload your first package →
                        </Link>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredPackages.map((pkg) => (
                        <div
                            key={pkg.id}
                            className="border border-gray-200 rounded-lg p-6 hover:shadow-lg transition cursor-pointer"
                            onClick={() => router.push(`/scorm/${pkg.id}`)}
                        >
                            {/* Icon */}
                            <div className="flex items-center justify-center w-16 h-16 bg-blue-100 rounded-lg mb-4">
                                <span className="text-3xl">📦</span>
                            </div>

                            {/* Title */}
                            <h3 className="text-xl font-semibold mb-2 line-clamp-2">
                                {pkg.title}
                            </h3>

                            {/* Description */}
                            {pkg.description && (
                                <p className="text-gray-600 text-sm mb-4 line-clamp-2">
                                    {pkg.description}
                                </p>
                            )}

                            {/* Meta */}
                            <div className="space-y-2 text-sm text-gray-500">
                                {pkg.course && (
                                    <div className="flex items-center">
                                        <span className="mr-2">📚</span>
                                        <span>{pkg.course.title}</span>
                                    </div>
                                )}

                                <div className="flex items-center">
                                    <span className="mr-2">📝</span>
                                    <span>{pkg.version}</span>
                                </div>

                                {pkg._count && (
                                    <div className="flex items-center">
                                        <span className="mr-2">👥</span>
                                        <span>{pkg._count.attempts} attempts</span>
                                    </div>
                                )}

                                <div className="flex items-center">
                                    <span className="mr-2">👤</span>
                                    <span>{pkg.uploadedBy.name}</span>
                                </div>
                            </div>

                            {/* Launch Button */}
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    router.push(`/scorm/${pkg.id}/player`);
                                }}
                                className="mt-4 w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition"
                            >
                                Launch →
                            </button>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
