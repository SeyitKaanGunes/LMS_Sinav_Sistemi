'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
import LoadingSpinner from '@/components/LoadingSpinner';
import PlagiarismReport, { AttemptPlagiarismReport } from '@/components/PlagiarismReport';

export default function QuizGradingPage() {
    const { id } = useParams();
    const router = useRouter();

    const [loading, setLoading] = useState(true);
    const [quiz, setQuiz] = useState<any>(null);
    const [attempts, setAttempts] = useState<any[]>([]);
    const [selectedAttempt, setSelectedAttempt] = useState<any>(null);
    const [attemptDetails, setAttemptDetails] = useState<any>(null);
    const [grading, setGrading] = useState<Record<string, number>>({});
    const [saving, setSaving] = useState(false);
    const [plagiarismLoading, setPlagiarismLoading] = useState(false);
    const [plagiarismError, setPlagiarismError] = useState('');
    const [plagiarismReport, setPlagiarismReport] = useState<AttemptPlagiarismReport | null>(null);

    useEffect(() => {
        loadResults();
    }, [id]);

    const loadResults = async () => {
        try {
            const data = await api.getQuizResults(id as string);
            setQuiz(data.quiz);
            setAttempts(data.attempts);
        } catch (error) {
            console.error('Failed to load results:', error);
            router.push('/courses');
        } finally {
            setLoading(false);
        }
    };

    const loadAttemptDetails = async (attemptId: string) => {
        try {
            setPlagiarismReport(null);
            setPlagiarismError('');
            const data = await api.getAttempt(attemptId);
            setAttemptDetails(data);
            setSelectedAttempt(attemptId);

            // Initialize grading scores
            const scores: Record<string, number> = {};
            data.answers?.forEach((answer: any) => {
                scores[answer.questionId] = answer.scoreAwarded || 0;
            });
            setGrading(scores);
        } catch (error) {
            console.error('Failed to load attempt details:', error);
        }
    };

    const loadPlagiarism = async () => {
        if (!selectedAttempt) return;

        setPlagiarismLoading(true);
        setPlagiarismError('');
        try {
            const data = await api.getPlagiarismReport(selectedAttempt);
            setPlagiarismReport(data as any);
        } catch (error: any) {
            setPlagiarismError(error.message || 'Plagiarism raporu alinamadi');
        } finally {
            setPlagiarismLoading(false);
        }
    };

    const handleGradeChange = (questionId: string, score: number) => {
        setGrading(prev => ({ ...prev, [questionId]: score }));
    };

    const handleSaveGrade = async (answerId: string, questionId: string) => {
        setSaving(true);
        try {
            await api.gradeAnswer(selectedAttempt, answerId, grading[questionId]);
            alert('Puan kaydedildi');
            loadAttemptDetails(selectedAttempt); // Reload to show updated score
        } catch (error: any) {
            alert('Hata: ' + (error.message || 'Puan kaydedilemedi'));
        } finally {
            setSaving(false);
        }
    };

    const renderAnswer = (question: any, answer: any) => {
        if (!answer?.userAnswer) {
            return <p className="text-gray-400 italic">Cevap verilmedi</p>;
        }

        switch (question.type) {
            case 'FILE_UPLOAD':
                const files = answer.userAnswer?.files || [];
                if (files.length === 0) {
                    return <p className="text-gray-400 italic">Dosya yüklenmedi</p>;
                }
                return (
                    <div className="space-y-2">
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
                            Yüklenen Dosyalar ({files.length}):
                        </p>
                        <div className="space-y-1">
                            {files.map((file: any, idx: number) => (
                                <div key={idx} className="flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-800 rounded-md">
                                    <svg className="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                    </svg>
                                    <div className="flex-1">
                                        <p className="text-sm font-medium text-gray-900 dark:text-white">
                                            {file.originalName}
                                        </p>
                                        <p className="text-xs text-gray-500">
                                            {(file.sizeBytes / 1024).toFixed(1)} KB • {new Date(file.uploadedAt).toLocaleString('tr-TR')}
                                        </p>
                                    </div>
                                    {file.path && (
                                        <a
                                            href={`${process.env.NEXT_PUBLIC_API_URL}${file.path}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="btn btn-secondary btn-sm"
                                        >
                                            İndir
                                        </a>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                );

            case 'SHORT_ANSWER':
            case 'FILL_BLANK':
                return <p className="text-gray-900 dark:text-white">{answer.userAnswer}</p>;

            case 'LONG_ANSWER':
                return (
                    <div className="bg-gray-50 dark:bg-gray-800 p-4 rounded-md">
                        <p className="text-gray-900 dark:text-white whitespace-pre-wrap">{answer.userAnswer}</p>
                    </div>
                );

            case 'SINGLE_CHOICE':
            case 'MULTI_CHOICE':
                return (
                    <div>
                        <p className="text-gray-900 dark:text-white">
                            {Array.isArray(answer.userAnswer)
                                ? answer.userAnswer.join(', ')
                                : answer.userAnswer}
                        </p>
                    </div>
                );

            case 'TRUE_FALSE':
                return <p className="text-gray-900 dark:text-white">{answer.userAnswer ? 'Doğru' : 'Yanlış'}</p>;

            default:
                return <p className="text-gray-900 dark:text-white">{JSON.stringify(answer.userAnswer)}</p>;
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center py-12">
                <LoadingSpinner size="lg" />
            </div>
        );
    }

    if (!quiz) return null;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div>
                <Link href={`/courses/${quiz.courseId}`} className="text-blue-600 hover:text-blue-700 text-sm mb-2 inline-block">
                    ← Geri
                </Link>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                    {quiz.title} - Puanlama
                </h1>
                <p className="text-gray-600 dark:text-gray-400 mt-1">
                    {attempts.length} deneme • Maksimum Puan: {quiz.maxScore}
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Attempts List */}
                <div className="lg:col-span-1 space-y-3">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Denemeler</h2>
                    {attempts.length === 0 ? (
                        <div className="card text-center py-8">
                            <p className="text-gray-500">Henüz deneme yok</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {attempts.map((attempt: any) => (
                                <button
                                    key={attempt.id}
                                    onClick={() => loadAttemptDetails(attempt.id)}
                                    className={`w-full text-left p-4 rounded-lg border-2 transition ${selectedAttempt === attempt.id
                                            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                                            : 'border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800'
                                        }`}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <p className="font-medium text-gray-900 dark:text-white">
                                            {attempt.user.name}
                                        </p>
                                        <span className="text-sm font-semibold text-blue-600">
                                            {attempt.scoreTotal ?? 0} / {quiz.maxScore}
                                        </span>
                                    </div>
                                    <p className="text-xs text-gray-500">
                                        {new Date(attempt.submittedAt).toLocaleString('tr-TR')}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        %{attempt.scorePercentage}
                                    </p>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Grading Panel */}
                <div className="lg:col-span-2">
                    {!attemptDetails ? (
                        <div className="card text-center py-12">
                            <p className="text-gray-500">Puanlamak için bir deneme seçin</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div className="card">
                                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                                    {attemptDetails.attempt.user.name}
                                </h3>
                                <p className="text-sm text-gray-600 dark:text-gray-400">
                                    {new Date(attemptDetails.attempt.submittedAt).toLocaleString('tr-TR')}
                                </p>
                            </div>

                            <div className="card">
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                                        Plagiarism
                                    </h3>
                                    <button
                                        type="button"
                                        onClick={loadPlagiarism}
                                        disabled={plagiarismLoading}
                                        className="btn btn-secondary btn-sm"
                                    >
                                        {plagiarismLoading ? 'Analiz ediliyor...' : 'Raporu Getir'}
                                    </button>
                                </div>
                                {plagiarismError && (
                                    <p className="text-sm text-red-600 dark:text-red-400 mt-3">
                                        {plagiarismError}
                                    </p>
                                )}
                                {plagiarismReport && (
                                    <div className="mt-4">
                                        <PlagiarismReport report={plagiarismReport} />
                                    </div>
                                )}
                            </div>

                            {/* Questions and Answers */}
                            {attemptDetails.answers?.map((answer: any, index: number) => {
                                const question = answer;
                                const requiresManualGrading =
                                    question.type === 'SHORT_ANSWER' ||
                                    question.type === 'LONG_ANSWER' ||
                                    question.type === 'FILE_UPLOAD';

                                return (
                                    <div key={answer.questionId} className="card">
                                        <div className="flex items-start gap-3 mb-4">
                                            <span className="flex-shrink-0 w-8 h-8 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center font-medium text-sm">
                                                {index + 1}
                                            </span>
                                            <div className="flex-1">
                                                <p className="text-gray-900 dark:text-white font-medium mb-2">
                                                    {question.prompt}
                                                </p>
                                                <p className="text-sm text-gray-500 mb-3">
                                                    Puan: {question.points}
                                                </p>

                                                {/* User Answer */}
                                                <div className="mb-4">
                                                    <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                                                        Öğrenci Cevabı:
                                                    </p>
                                                    {renderAnswer(question, answer)}
                                                </div>

                                                {question.correctAnswer && question.type !== 'FILE_UPLOAD' && (
                                                    <div className="mb-4">
                                                        <p className="text-sm font-medium text-green-700 dark:text-green-300 mb-1">
                                                            Doğru Cevap:
                                                        </p>
                                                        <p className="text-sm text-green-600 dark:text-green-400">
                                                            {JSON.stringify(question.correctAnswer)}
                                                        </p>
                                                    </div>
                                                )}

                                                {/* Grading Section */}
                                                <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
                                                    <div className="flex items-center gap-3">
                                                        <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
                                                            Verilen Puan:
                                                        </label>
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max={question.points}
                                                            step="0.5"
                                                            value={grading[answer.questionId] || 0}
                                                            onChange={(e) => handleGradeChange(answer.questionId, parseFloat(e.target.value))}
                                                            className="input w-24"
                                                            disabled={!requiresManualGrading}
                                                        />
                                                        <span className="text-sm text-gray-500">/ {question.points}</span>
                                                        {requiresManualGrading && (
                                                            <button
                                                                onClick={() => handleSaveGrade(answer.questionId, answer.questionId)}
                                                                disabled={saving}
                                                                className="btn btn-primary btn-sm ml-auto"
                                                            >
                                                                {saving ? 'Kaydediliyor...' : 'Kaydet'}
                                                            </button>
                                                        )}
                                                        {!requiresManualGrading && (
                                                            <span className="text-xs text-gray-500 ml-auto">
                                                                (Otomatik puanlandı)
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
