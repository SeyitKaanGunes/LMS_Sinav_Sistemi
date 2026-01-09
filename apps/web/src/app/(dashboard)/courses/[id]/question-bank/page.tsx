'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/context/AuthContext';
import LoadingSpinner from '@/components/LoadingSpinner';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface QuestionBank {
    id: string;
    name: string;
    description?: string;
    _count?: { questions: number };
    createdAt: string;
}

interface BankQuestion {
    id: string;
    type: string;
    prompt: string;
    points: number;
    difficulty: string;
    category?: { name: string };
}

export default function QuestionBankPage() {
    const params = useParams();
    const courseId = params?.id as string;
    const router = useRouter();
    const { isAdmin, isInstructor } = useAuth();

    const [banks, setBanks] = useState<QuestionBank[]>([]);
    const [selectedBank, setSelectedBank] = useState<string | null>(null);
    const [questions, setQuestions] = useState<BankQuestion[]>([]);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [newBank, setNewBank] = useState({ name: '', description: '' });
    const [showQuestionModal, setShowQuestionModal] = useState(false);
    const [newQuestion, setNewQuestion] = useState({
        type: 'SINGLE_CHOICE',
        prompt: '',
        points: 1,
        difficulty: 'MEDIUM',
        optionsJson: '[]',
        answerJson: '""',
    });

    useEffect(() => {
        loadBanks();
    }, [courseId]);

    useEffect(() => {
        if (selectedBank) {
            loadQuestions(selectedBank);
        }
    }, [selectedBank]);

    const loadBanks = async () => {
        try {
            const res = await fetch(`${API_URL}/courses/${courseId}/banks`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
            });
            const data = await res.json();
            setBanks(data.banks || []);
            if (data.banks?.length > 0) {
                setSelectedBank(data.banks[0].id);
            }
        } catch (error) {
            console.error('Failed to load banks:', error);
        } finally {
            setLoading(false);
        }
    };

    const loadQuestions = async (bankId: string) => {
        try {
            const res = await fetch(`${API_URL}/banks/${bankId}/questions`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
            });
            const data = await res.json();
            setQuestions(data.questions || []);
        } catch (error) {
            console.error('Failed to load questions:', error);
        }
    };

    const handleCreateBank = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch(`${API_URL}/courses/${courseId}/banks`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}`,
                },
                body: JSON.stringify(newBank),
            });
            if (res.ok) {
                setShowCreateModal(false);
                setNewBank({ name: '', description: '' });
                loadBanks();
            }
        } catch (error) {
            console.error('Failed to create bank:', error);
        }
    };

    const handleCreateQuestion = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedBank) return;

        try {
            const res = await fetch(`${API_URL}/banks/${selectedBank}/questions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}`,
                },
                body: JSON.stringify({
                    ...newQuestion,
                    optionsJson: newQuestion.optionsJson,
                    answerJson: newQuestion.answerJson,
                }),
            });
            if (res.ok) {
                setShowQuestionModal(false);
                setNewQuestion({
                    type: 'SINGLE_CHOICE',
                    prompt: '',
                    points: 1,
                    difficulty: 'MEDIUM',
                    optionsJson: '[]',
                    answerJson: '""',
                });
                loadQuestions(selectedBank);
            }
        } catch (error) {
            console.error('Failed to create question:', error);
        }
    };

    const handleDeleteBank = async (bankId: string) => {
        if (!confirm('Bu soru havuzunu silmek istediğinizden emin misiniz?')) return;

        try {
            await fetch(`${API_URL}/banks/${bankId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
            });
            loadBanks();
            setSelectedBank(null);
            setQuestions([]);
        } catch (error) {
            console.error('Failed to delete bank:', error);
        }
    };

    const getDifficultyColor = (difficulty: string) => {
        switch (difficulty) {
            case 'EASY': return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
            case 'MEDIUM': return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
            case 'HARD': return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
            default: return 'bg-gray-100 text-gray-800';
        }
    };

    const getTypeLabel = (type: string) => {
        const labels: Record<string, string> = {
            SINGLE_CHOICE: 'Tek Seçim',
            MULTI_CHOICE: 'Çoklu Seçim',
            TRUE_FALSE: 'Doğru/Yanlış',
            FILL_BLANK: 'Boşluk Doldurma',
            SHORT_ANSWER: 'Kısa Cevap',
            LONG_ANSWER: 'Uzun Cevap',
            MATCHING: 'Eşleştirme',
            ORDERING: 'Sıralama',
            FILE_UPLOAD: 'Dosya Yükleme',
            CALCULATION: 'Hesaplama',
            HOTSPOT: 'Hotspot',
            CODE_EXECUTION: 'Kod Çalıştırma',
        };
        return labels[type] || type;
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
            {/* Header */}
            <div className="flex justify-between items-center">
                <div>
                    <Link href={`/courses/${courseId}`} className="text-blue-600 hover:text-blue-700 text-sm mb-2 inline-block">
                        ← Kursa Dön
                    </Link>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                        ❓ Soru Havuzu
                    </h1>
                    <p className="text-gray-600 dark:text-gray-400">
                        Kurs için soru bankalarını yönetin
                    </p>
                </div>
                <button
                    onClick={() => setShowCreateModal(true)}
                    className="btn btn-primary"
                >
                    + Yeni Havuz
                </button>
            </div>

            <div className="grid md:grid-cols-4 gap-6">
                {/* Banks List */}
                <div className="md:col-span-1">
                    <div className="card">
                        <h2 className="font-semibold mb-4 text-gray-900 dark:text-white">Soru Havuzları</h2>
                        {banks.length === 0 ? (
                            <p className="text-gray-500 text-sm">Henüz soru havuzu yok</p>
                        ) : (
                            <div className="space-y-2">
                                {banks.map((bank) => (
                                    <div
                                        key={bank.id}
                                        onClick={() => setSelectedBank(bank.id)}
                                        className={`p-3 rounded-lg cursor-pointer transition ${selectedBank === bank.id
                                            ? 'bg-blue-100 dark:bg-blue-900/50 border-2 border-blue-500'
                                            : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600'
                                            }`}
                                    >
                                        <p className="font-medium text-gray-900 dark:text-white">{bank.name}</p>
                                        <p className="text-xs text-gray-500">
                                            {bank._count?.questions || 0} soru
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Questions List */}
                <div className="md:col-span-3">
                    {selectedBank ? (
                        <div className="card">
                            <div className="flex justify-between items-center mb-4">
                                <h2 className="font-semibold text-gray-900 dark:text-white">
                                    Sorular ({questions.length})
                                </h2>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setShowQuestionModal(true)}
                                        className="btn btn-primary text-sm"
                                    >
                                        + Soru Ekle
                                    </button>
                                    <button
                                        onClick={() => handleDeleteBank(selectedBank)}
                                        className="btn btn-danger text-sm"
                                    >
                                        Havuzu Sil
                                    </button>
                                </div>
                            </div>

                            {questions.length === 0 ? (
                                <div className="text-center py-8 text-gray-500">
                                    <p>Bu havuzda henüz soru yok</p>
                                    <button
                                        onClick={() => setShowQuestionModal(true)}
                                        className="mt-2 text-blue-600 hover:underline"
                                    >
                                        İlk soruyu ekle
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {questions.map((q, index) => (
                                        <div
                                            key={q.id}
                                            className="p-4 bg-gray-50 dark:bg-gray-700 rounded-lg"
                                        >
                                            <div className="flex justify-between items-start">
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-2 mb-2">
                                                        <span className="text-sm font-medium text-gray-500">#{index + 1}</span>
                                                        <span className="text-xs px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200">
                                                            {getTypeLabel(q.type)}
                                                        </span>
                                                        <span className={`text-xs px-2 py-0.5 rounded ${getDifficultyColor(q.difficulty)}`}>
                                                            {q.difficulty}
                                                        </span>
                                                        <span className="text-xs text-gray-500">
                                                            {q.points} puan
                                                        </span>
                                                    </div>
                                                    <p className="text-gray-900 dark:text-white">{q.prompt}</p>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="card text-center py-12">
                            <p className="text-gray-500">
                                {banks.length === 0
                                    ? 'Başlamak için bir soru havuzu oluşturun'
                                    : 'Soruları görüntülemek için bir havuz seçin'}
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Create Bank Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
                        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">
                            Yeni Soru Havuzu
                        </h3>
                        <form onSubmit={handleCreateBank} className="space-y-4">
                            <div>
                                <label className="label">İsim</label>
                                <input
                                    type="text"
                                    value={newBank.name}
                                    onChange={(e) => setNewBank({ ...newBank, name: e.target.value })}
                                    className="input"
                                    required
                                />
                            </div>
                            <div>
                                <label className="label">Açıklama</label>
                                <textarea
                                    value={newBank.description}
                                    onChange={(e) => setNewBank({ ...newBank, description: e.target.value })}
                                    className="input"
                                    rows={3}
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCreateModal(false)}
                                    className="btn btn-secondary"
                                >
                                    İptal
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Oluştur
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Create Question Modal */}
            {showQuestionModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
                        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">
                            Yeni Soru
                        </h3>
                        <form onSubmit={handleCreateQuestion} className="space-y-4">
                            <div>
                                <label className="label">Soru Tipi</label>
                                <select
                                    value={newQuestion.type}
                                    onChange={(e) => setNewQuestion({ ...newQuestion, type: e.target.value })}
                                    className="input"
                                >
                                    <option value="SINGLE_CHOICE">Tek Seçim</option>
                                    <option value="MULTI_CHOICE">Çoklu Seçim</option>
                                    <option value="TRUE_FALSE">Doğru/Yanlış</option>
                                    <option value="FILL_BLANK">Boşluk Doldurma</option>
                                    <option value="SHORT_ANSWER">Kısa Cevap</option>
                                    <option value="LONG_ANSWER">Uzun Cevap</option>
                                    <option value="MATCHING">Eşleştirme</option>
                                    <option value="ORDERING">Sıralama</option>
                                </select>
                            </div>
                            <div>
                                <label className="label">Soru Metni</label>
                                <textarea
                                    value={newQuestion.prompt}
                                    onChange={(e) => setNewQuestion({ ...newQuestion, prompt: e.target.value })}
                                    className="input"
                                    rows={3}
                                    required
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="label">Puan</label>
                                    <input
                                        type="number"
                                        min={1}
                                        value={newQuestion.points}
                                        onChange={(e) => setNewQuestion({ ...newQuestion, points: parseInt(e.target.value) })}
                                        className="input"
                                    />
                                </div>
                                <div>
                                    <label className="label">Zorluk</label>
                                    <select
                                        value={newQuestion.difficulty}
                                        onChange={(e) => setNewQuestion({ ...newQuestion, difficulty: e.target.value })}
                                        className="input"
                                    >
                                        <option value="EASY">Kolay</option>
                                        <option value="MEDIUM">Orta</option>
                                        <option value="HARD">Zor</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="label">Seçenekler (JSON)</label>
                                <textarea
                                    value={newQuestion.optionsJson}
                                    onChange={(e) => setNewQuestion({ ...newQuestion, optionsJson: e.target.value })}
                                    className="input font-mono text-sm"
                                    rows={3}
                                    placeholder='["A", "B", "C", "D"]'
                                />
                            </div>
                            <div>
                                <label className="label">Doğru Cevap (JSON)</label>
                                <textarea
                                    value={newQuestion.answerJson}
                                    onChange={(e) => setNewQuestion({ ...newQuestion, answerJson: e.target.value })}
                                    className="input font-mono text-sm"
                                    rows={2}
                                    placeholder='"A" veya ["A", "B"]'
                                />
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowQuestionModal(false)}
                                    className="btn btn-secondary"
                                >
                                    İptal
                                </button>
                                <button type="submit" className="btn btn-primary">
                                    Ekle
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
