'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import LoadingSpinner from '@/components/LoadingSpinner';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

interface Rubric {
    id: string;
    name: string;
    description?: string;
    criteria: RubricCriterion[];
    createdAt: string;
}

interface RubricCriterion {
    id: string;
    title: string;
    description?: string;
    weight: number;
    order: number;
    levels: RubricLevel[];
}

interface RubricLevel {
    id: string;
    label: string;
    points: number;
    description?: string;
    order: number;
}

export default function RubricsPage() {
    const params = useParams();
    const courseId = params?.id as string;

    const [rubrics, setRubrics] = useState<Rubric[]>([]);
    const [selectedRubric, setSelectedRubric] = useState<Rubric | null>(null);
    const [loading, setLoading] = useState(true);
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [showCriterionModal, setShowCriterionModal] = useState(false);
    const [newRubric, setNewRubric] = useState({ name: '', description: '' });
    const [newCriterion, setNewCriterion] = useState({
        title: '',
        description: '',
        weight: 1,
    });

    useEffect(() => {
        loadRubrics();
    }, [courseId]);

    const loadRubrics = async () => {
        try {
            const res = await fetch(`${API_URL}/courses/${courseId}/rubrics`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
            });
            const data = await res.json();
            setRubrics(data.rubrics || []);
        } catch (error) {
            console.error('Failed to load rubrics:', error);
        } finally {
            setLoading(false);
        }
    };

    const loadRubricDetails = async (rubricId: string) => {
        try {
            const res = await fetch(`${API_URL}/rubrics/${rubricId}`, {
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
            });
            const data = await res.json();
            setSelectedRubric(data.rubric);
        } catch (error) {
            console.error('Failed to load rubric:', error);
        }
    };

    const handleCreateRubric = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const res = await fetch(`${API_URL}/courses/${courseId}/rubrics`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}`,
                },
                body: JSON.stringify(newRubric),
            });
            if (res.ok) {
                setShowCreateModal(false);
                setNewRubric({ name: '', description: '' });
                loadRubrics();
            }
        } catch (error) {
            console.error('Failed to create rubric:', error);
        }
    };

    const handleAddCriterion = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedRubric) return;

        try {
            const res = await fetch(`${API_URL}/rubrics/${selectedRubric.id}/criteria`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}`,
                },
                body: JSON.stringify({
                    ...newCriterion,
                    levels: [
                        { label: 'Yetersiz', points: 0, order: 0 },
                        { label: 'Geliştirilmeli', points: 1, order: 1 },
                        { label: 'İyi', points: 2, order: 2 },
                        { label: 'Mükemmel', points: 3, order: 3 },
                    ],
                }),
            });
            if (res.ok) {
                setShowCriterionModal(false);
                setNewCriterion({ title: '', description: '', weight: 1 });
                loadRubricDetails(selectedRubric.id);
            }
        } catch (error) {
            console.error('Failed to add criterion:', error);
        }
    };

    const handleDeleteRubric = async (rubricId: string) => {
        if (!confirm('Bu rubriği silmek istediğinizden emin misiniz?')) return;

        try {
            await fetch(`${API_URL}/rubrics/${rubricId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${localStorage.getItem('accessToken') || localStorage.getItem('token')}` },
            });
            loadRubrics();
            setSelectedRubric(null);
        } catch (error) {
            console.error('Failed to delete rubric:', error);
        }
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
                        📋 Rubrikler
                    </h1>
                    <p className="text-gray-600 dark:text-gray-400">
                        Değerlendirme kriterlerini yönetin
                    </p>
                </div>
                <button
                    onClick={() => setShowCreateModal(true)}
                    className="btn btn-primary"
                >
                    + Yeni Rubrik
                </button>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
                {/* Rubrics List */}
                <div className="md:col-span-1">
                    <div className="card">
                        <h2 className="font-semibold mb-4 text-gray-900 dark:text-white">Rubrikler</h2>
                        {rubrics.length === 0 ? (
                            <p className="text-gray-500 text-sm">Henüz rubrik yok</p>
                        ) : (
                            <div className="space-y-2">
                                {rubrics.map((rubric) => (
                                    <div
                                        key={rubric.id}
                                        onClick={() => loadRubricDetails(rubric.id)}
                                        className={`p-3 rounded-lg cursor-pointer transition ${selectedRubric?.id === rubric.id
                                            ? 'bg-purple-100 dark:bg-purple-900/50 border-2 border-purple-500'
                                            : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600'
                                            }`}
                                    >
                                        <p className="font-medium text-gray-900 dark:text-white">{rubric.name}</p>
                                        {rubric.description && (
                                            <p className="text-xs text-gray-500 mt-1 line-clamp-2">{rubric.description}</p>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Rubric Details */}
                <div className="md:col-span-2">
                    {selectedRubric ? (
                        <div className="card">
                            <div className="flex justify-between items-start mb-6">
                                <div>
                                    <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                                        {selectedRubric.name}
                                    </h2>
                                    {selectedRubric.description && (
                                        <p className="text-gray-600 dark:text-gray-400 mt-1">
                                            {selectedRubric.description}
                                        </p>
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        onClick={() => setShowCriterionModal(true)}
                                        className="btn btn-primary text-sm"
                                    >
                                        + Kriter Ekle
                                    </button>
                                    <button
                                        onClick={() => handleDeleteRubric(selectedRubric.id)}
                                        className="btn btn-danger text-sm"
                                    >
                                        Sil
                                    </button>
                                </div>
                            </div>

                            {/* Criteria Table */}
                            {selectedRubric.criteria?.length > 0 ? (
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse">
                                        <thead>
                                            <tr className="bg-gray-100 dark:bg-gray-700">
                                                <th className="text-left p-3 font-medium text-gray-700 dark:text-gray-300">
                                                    Kriter
                                                </th>
                                                {selectedRubric.criteria[0]?.levels?.map((level) => (
                                                    <th key={level.id} className="text-center p-3 font-medium text-gray-700 dark:text-gray-300 min-w-[120px]">
                                                        {level.label} ({level.points} puan)
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {selectedRubric.criteria.map((criterion) => (
                                                <tr key={criterion.id} className="border-b dark:border-gray-600">
                                                    <td className="p-3">
                                                        <p className="font-medium text-gray-900 dark:text-white">
                                                            {criterion.title}
                                                        </p>
                                                        {criterion.description && (
                                                            <p className="text-xs text-gray-500 mt-1">
                                                                {criterion.description}
                                                            </p>
                                                        )}
                                                        <p className="text-xs text-blue-600 mt-1">
                                                            Ağırlık: {criterion.weight}x
                                                        </p>
                                                    </td>
                                                    {criterion.levels?.map((level) => (
                                                        <td key={level.id} className="p-3 text-center text-sm text-gray-600 dark:text-gray-400 border-l dark:border-gray-600">
                                                            {level.description || '-'}
                                                        </td>
                                                    ))}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <div className="text-center py-8 text-gray-500">
                                    <p>Bu rubrikte henüz kriter yok</p>
                                    <button
                                        onClick={() => setShowCriterionModal(true)}
                                        className="mt-2 text-purple-600 hover:underline"
                                    >
                                        İlk kriteri ekle
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="card text-center py-12">
                            <p className="text-gray-500">
                                {rubrics.length === 0
                                    ? 'Başlamak için bir rubrik oluşturun'
                                    : 'Detayları görüntülemek için bir rubrik seçin'}
                            </p>
                        </div>
                    )}
                </div>
            </div>

            {/* Create Rubric Modal */}
            {showCreateModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
                        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">
                            Yeni Rubrik
                        </h3>
                        <form onSubmit={handleCreateRubric} className="space-y-4">
                            <div>
                                <label className="label">İsim</label>
                                <input
                                    type="text"
                                    value={newRubric.name}
                                    onChange={(e) => setNewRubric({ ...newRubric, name: e.target.value })}
                                    className="input"
                                    placeholder="Örn: Essay Değerlendirme Rubriği"
                                    required
                                />
                            </div>
                            <div>
                                <label className="label">Açıklama</label>
                                <textarea
                                    value={newRubric.description}
                                    onChange={(e) => setNewRubric({ ...newRubric, description: e.target.value })}
                                    className="input"
                                    rows={3}
                                    placeholder="Bu rubriğin ne için kullanılacağını açıklayın"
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

            {/* Add Criterion Modal */}
            {showCriterionModal && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 w-full max-w-md">
                        <h3 className="text-lg font-semibold mb-4 text-gray-900 dark:text-white">
                            Yeni Kriter
                        </h3>
                        <form onSubmit={handleAddCriterion} className="space-y-4">
                            <div>
                                <label className="label">Kriter Başlığı</label>
                                <input
                                    type="text"
                                    value={newCriterion.title}
                                    onChange={(e) => setNewCriterion({ ...newCriterion, title: e.target.value })}
                                    className="input"
                                    placeholder="Örn: İçerik Kalitesi"
                                    required
                                />
                            </div>
                            <div>
                                <label className="label">Açıklama</label>
                                <textarea
                                    value={newCriterion.description}
                                    onChange={(e) => setNewCriterion({ ...newCriterion, description: e.target.value })}
                                    className="input"
                                    rows={2}
                                    placeholder="Bu kriterin neyi değerlendirdiğini açıklayın"
                                />
                            </div>
                            <div>
                                <label className="label">Ağırlık</label>
                                <input
                                    type="number"
                                    min={0.1}
                                    step={0.1}
                                    value={newCriterion.weight}
                                    onChange={(e) => setNewCriterion({ ...newCriterion, weight: parseFloat(e.target.value) })}
                                    className="input"
                                />
                                <p className="text-xs text-gray-500 mt-1">
                                    Bu kriterin toplam puana katkısı
                                </p>
                            </div>
                            <div className="text-sm text-gray-500 bg-gray-50 dark:bg-gray-700 p-3 rounded">
                                <p className="font-medium mb-1">Varsayılan Seviyeler:</p>
                                <ul className="list-disc list-inside">
                                    <li>Yetersiz (0 puan)</li>
                                    <li>Geliştirilmeli (1 puan)</li>
                                    <li>İyi (2 puan)</li>
                                    <li>Mükemmel (3 puan)</li>
                                </ul>
                            </div>
                            <div className="flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowCriterionModal(false)}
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
