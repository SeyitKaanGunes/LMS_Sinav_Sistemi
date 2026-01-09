'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface QuizAttempt {
    id: string;
    score: number;
    totalPoints: number;
    startedAt: string;
    submittedAt: string | null;
    status: string;
    quiz: {
        id: string;
        title: string;
        course: {
            id: string;
            title: string;
        };
    };
}

export default function QuizHistoryPage() {
    const { user } = useAuth();
    const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState<'all' | 'passed' | 'failed'>('all');

    useEffect(() => {
        loadAttempts();
    }, []);

    const loadAttempts = async () => {
        try {
            const token = localStorage.getItem('accessToken');
            const res = await fetch(`${API_URL}/attempts/my-history`, {
                headers: { Authorization: `Bearer ${token}` },
            });

            if (res.ok) {
                const data = await res.json();
                setAttempts(data.attempts || []);
            }
        } catch (error) {
            console.error('Failed to load attempts:', error);
        } finally {
            setLoading(false);
        }
    };

    const getScorePercentage = (score: number, total: number) => {
        if (total === 0) return 0;
        return Math.round((score / total) * 100);
    };

    const getScoreColor = (percentage: number) => {
        if (percentage >= 70) return 'text-green-600 dark:text-green-400';
        if (percentage >= 50) return 'text-yellow-600 dark:text-yellow-400';
        return 'text-red-600 dark:text-red-400';
    };

    const filteredAttempts = attempts.filter((attempt) => {
        if (filter === 'all') return true;
        const percentage = getScorePercentage(attempt.score, attempt.totalPoints);
        if (filter === 'passed') return percentage >= 50;
        return percentage < 50;
    });

    const stats = {
        total: attempts.length,
        passed: attempts.filter(a => getScorePercentage(a.score, a.totalPoints) >= 50).length,
        avgScore: attempts.length > 0
            ? Math.round(attempts.reduce((acc, a) => acc + getScorePercentage(a.score, a.totalPoints), 0) / attempts.length)
            : 0,
    };

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <LoadingSpinner size="lg" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                    📊 Quiz Geçmişim
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                    Tüm quiz denemelerinizi ve sonuçlarınızı görüntüleyin
                </p>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-3 gap-4">
                <div className="card text-center">
                    <p className="text-3xl font-bold text-blue-600 dark:text-blue-400">{stats.total}</p>
                    <p className="text-sm text-gray-500">Toplam Deneme</p>
                </div>
                <div className="card text-center">
                    <p className="text-3xl font-bold text-green-600 dark:text-green-400">{stats.passed}</p>
                    <p className="text-sm text-gray-500">Başarılı</p>
                </div>
                <div className="card text-center">
                    <p className="text-3xl font-bold text-purple-600 dark:text-purple-400">%{stats.avgScore}</p>
                    <p className="text-sm text-gray-500">Ortalama</p>
                </div>
            </div>

            {/* Filter */}
            <div className="flex gap-2">
                {(['all', 'passed', 'failed'] as const).map((f) => (
                    <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition ${filter === f
                                ? 'bg-blue-600 text-white'
                                : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                            }`}
                    >
                        {f === 'all' ? 'Tümü' : f === 'passed' ? '✓ Başarılı' : '✗ Başarısız'}
                    </button>
                ))}
            </div>

            {/* Attempts List */}
            {filteredAttempts.length === 0 ? (
                <div className="card text-center py-12">
                    <p className="text-gray-500 dark:text-gray-400">
                        {filter === 'all'
                            ? 'Henüz quiz denemesi yapmadınız'
                            : 'Bu kategoride deneme bulunamadı'}
                    </p>
                    <Link href="/courses" className="text-blue-600 hover:underline mt-2 inline-block">
                        Kurslara göz at
                    </Link>
                </div>
            ) : (
                <div className="space-y-3">
                    {filteredAttempts.map((attempt) => {
                        const percentage = getScorePercentage(attempt.score, attempt.totalPoints);
                        return (
                            <div key={attempt.id} className="card">
                                <div className="flex justify-between items-center">
                                    <div className="flex-1">
                                        <Link
                                            href={`/quizzes/${attempt.quiz.id}`}
                                            className="font-medium text-gray-900 dark:text-white hover:text-blue-600"
                                        >
                                            {attempt.quiz.title}
                                        </Link>
                                        <p className="text-sm text-gray-500 dark:text-gray-400">
                                            {attempt.quiz.course.title}
                                        </p>
                                        <p className="text-xs text-gray-400 mt-1">
                                            {new Date(attempt.submittedAt || attempt.startedAt).toLocaleDateString('tr-TR', {
                                                day: 'numeric',
                                                month: 'long',
                                                year: 'numeric',
                                                hour: '2-digit',
                                                minute: '2-digit',
                                            })}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className={`text-2xl font-bold ${getScoreColor(percentage)}`}>
                                            %{percentage}
                                        </p>
                                        <p className="text-sm text-gray-500">
                                            {attempt.score} / {attempt.totalPoints} puan
                                        </p>
                                    </div>
                                </div>
                                {/* Progress Bar */}
                                <div className="mt-3 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full rounded-full ${percentage >= 70 ? 'bg-green-500' : percentage >= 50 ? 'bg-yellow-500' : 'bg-red-500'
                                            }`}
                                        style={{ width: `${percentage}%` }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
