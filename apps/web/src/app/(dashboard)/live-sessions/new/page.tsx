'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

interface Course {
    id: string;
    title: string;
}

export default function NewLiveSessionPage() {
    const router = useRouter();
    const [courses, setCourses] = useState<Course[]>([]);
    const [loading, setLoading] = useState(false);

    const [formData, setFormData] = useState({
        title: '',
        description: '',
        courseId: '',
        startTime: '',
        maxParticipants: '',
        password: '',
    });

    useEffect(() => {
        loadCourses();
    }, []);

    const loadCourses = async () => {
        try {
            const response = await api.request<{ courses: Course[] }>('/courses', {
                method: 'GET',
            });
            setCourses(response.courses);
        } catch (error) {
            console.error('Failed to load courses');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        try {
            setLoading(true);

            const data: any = {
                title: formData.title,
                description: formData.description || undefined,
                startTime: new Date(formData.startTime).toISOString(),
            };

            if (formData.courseId) {
                data.courseId = formData.courseId;
            }

            if (formData.maxParticipants) {
                data.maxParticipants = parseInt(formData.maxParticipants);
            }

            if (formData.password) {
                data.password = formData.password;
            }

            const response = await api.request<{ session: any; joinUrl: string }>(
                '/live-sessions',
                {
                    method: 'POST',
                    body: data,
                }
            );

            alert('Live session created successfully!');
            router.push('/live-sessions');
        } catch (error: any) {
            alert('Failed to create session: ' + error.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="container mx-auto px-4 py-8 max-w-2xl">
            <div className="mb-8">
                <button
                    onClick={() => router.back()}
                    className="text-blue-600 hover:underline mb-4"
                >
                    ← Back to Live Sessions
                </button>
                <h1 className="text-3xl font-bold">Create Live Session</h1>
                <p className="text-gray-600 mt-2">
                    Schedule a live class with Jitsi Meet video conferencing
                </p>
            </div>

            <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-md p-6 space-y-6">
                {/* Title */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Session Title *
                    </label>
                    <input
                        type="text"
                        required
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="e.g., Math 101 - Live Lecture"
                    />
                </div>

                {/* Description */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Description
                    </label>
                    <textarea
                        value={formData.description}
                        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        rows={4}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="What will you cover in this session?"
                    />
                </div>

                {/* Course Selection */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Link to Course (Optional)
                    </label>
                    <select
                        value={formData.courseId}
                        onChange={(e) => setFormData({ ...formData, courseId: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                        <option value="">No course</option>
                        {courses.map((course) => (
                            <option key={course.id} value={course.id}>
                                {course.title}
                            </option>
                        ))}
                    </select>
                </div>

                {/* Start Time */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Start Time *
                    </label>
                    <input
                        type="datetime-local"
                        required
                        value={formData.startTime}
                        onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                </div>

                {/* Max Participants */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Max Participants (Optional)
                    </label>
                    <input
                        type="number"
                        min="1"
                        value={formData.maxParticipants}
                        onChange={(e) => setFormData({ ...formData, maxParticipants: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Unlimited"
                    />
                </div>

                {/* Password */}
                <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                        Password Protection (Optional)
                    </label>
                    <input
                        type="password"
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                        placeholder="Leave empty for no password"
                    />
                </div>

                {/* Submit Buttons */}
                <div className="flex gap-4 pt-4">
                    <button
                        type="button"
                        onClick={() => router.back()}
                        className="flex-1 px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 font-semibold"
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={loading}
                        className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {loading ? 'Creating...' : 'Create Session'}
                    </button>
                </div>
            </form>
        </div>
    );
}
