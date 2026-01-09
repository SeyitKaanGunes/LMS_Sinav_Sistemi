'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import HotspotImageEditor from '@/components/HotspotImageEditor';
import FormulaEditor from '@/components/FormulaEditor';
import VariableManager from '@/components/VariableManager';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';

const QUESTION_TYPES = [
  { value: 'SINGLE_CHOICE', label: 'Tek Seçenek' },
  { value: 'MULTI_CHOICE', label: 'Çoklu Seçenek' },
  { value: 'TRUE_FALSE', label: 'Doğru/Yanlış' },
  { value: 'FILL_BLANK', label: 'Boşluk Doldurma' },
  { value: 'SHORT_ANSWER', label: 'Kısa Cevap' },
  { value: 'MATCHING', label: 'Eşleştirme' },
  { value: 'ORDERING', label: 'Sıralama' },
  { value: 'LONG_ANSWER', label: 'Uzun Cevap' },
  { value: 'FILE_UPLOAD', label: 'Dosya Yükleme' },
  { value: 'CALCULATION', label: 'Hesaplama' },
  { value: 'HOTSPOT', label: 'Hotspot (Görsel)' },
];

export default function QuizEditPage() {
  const { id } = useParams();
  const router = useRouter();
  const { t } = useLocale();

  const [quiz, setQuiz] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showQuestionModal, setShowQuestionModal] = useState(false);
  const [newQuestion, setNewQuestion] = useState({
    type: 'SINGLE_CHOICE',
    prompt: '',
    options: ['', '', '', ''],
    answer: '',
    points: 10,
    matchingPairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }],
    orderingItems: ['', '', '', ''],
    fileUpload: {
      instructions: '',
      allowedFileTypes: ['pdf', 'docx', 'jpg', 'png'],
      maxFileSizeMB: 10,
      maxFiles: 1,
    },
    calculation: {
      formula: '',
      variables: {},
      tolerance: 0.01,
      decimalPlaces: 2,
      unit: '',
    },
    hotspot: {
      imageUrl: '',
      hotspots: [],
      correctHotspots: [],
      imageWidth: 800,
      imageHeight: 600,
      isMultiple: false,
    },
  });

  useEffect(() => {
    loadQuiz();
  }, [id]);

  const loadQuiz = async () => {
    try {
      const { quiz } = await api.getQuiz(id as string);
      setQuiz(quiz);
    } catch (error) {
      console.error('Failed to load quiz:', error);
      router.push('/courses');
    } finally {
      setLoading(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let answer: any = newQuestion.answer;
      let options: string[] | undefined = undefined;

      if (newQuestion.type === 'SINGLE_CHOICE' || newQuestion.type === 'MULTI_CHOICE') {
        options = newQuestion.options.filter(o => o.trim() !== '');
      }

      if (newQuestion.type === 'MULTI_CHOICE') {
        answer = newQuestion.answer.split(',').map(a => a.trim());
      } else if (newQuestion.type === 'TRUE_FALSE') {
        answer = newQuestion.answer === 'true';
      } else if (newQuestion.type === 'MATCHING') {
        // Format: { "A": "1", "B": "2" } where left items map to right items
        const pairs = newQuestion.matchingPairs.filter(p => p.left.trim() && p.right.trim());
        options = pairs.map(p => p.left); // Left side as options
        const rightOptions = pairs.map(p => p.right);
        answer = pairs.reduce((acc: any, p) => {
          acc[p.left] = p.right;
          return acc;
        }, {});
        // Include right options in options array for display
        options = [...options, '---', ...rightOptions];
      } else if (newQuestion.type === 'ORDERING') {
        // Format: ["A", "B", "C", "D"] (correct order)
        const items = newQuestion.orderingItems.filter(i => i.trim() !== '');
        options = items; // Items to order
        answer = items; // Correct order
      } else if (newQuestion.type === 'LONG_ANSWER') {
        // Answer can be empty or a sample answer for reference
        answer = newQuestion.answer || '';
      } else if (newQuestion.type === 'FILE_UPLOAD') {
        // Store file upload configuration in answer field
        answer = {
          instructions: newQuestion.fileUpload.instructions,
          allowedFileTypes: newQuestion.fileUpload.allowedFileTypes,
          maxFileSizeMB: newQuestion.fileUpload.maxFileSizeMB,
          maxFiles: newQuestion.fileUpload.maxFiles,
        };
      } else if (newQuestion.type === 'CALCULATION') {
        // Store calculation configuration
        answer = {
          formula: newQuestion.calculation.formula,
          variables: newQuestion.calculation.variables,
          tolerance: newQuestion.calculation.tolerance,
          decimalPlaces: newQuestion.calculation.decimalPlaces,
          unit: newQuestion.calculation.unit,
        };
      } else if (newQuestion.type === 'HOTSPOT') {
        // Store hotspot configuration
        answer = {
          imageUrl: newQuestion.hotspot.imageUrl,
          hotspots: newQuestion.hotspot.hotspots,
          correctHotspots: newQuestion.hotspot.correctHotspots,
          imageWidth: newQuestion.hotspot.imageWidth,
          imageHeight: newQuestion.hotspot.imageHeight,
          isMultiple: newQuestion.hotspot.isMultiple,
        };
      }

      await api.addQuestion(id as string, {
        type: newQuestion.type,
        prompt: newQuestion.prompt,
        options,
        answer,
        points: newQuestion.points,
      });

      setShowQuestionModal(false);
      setNewQuestion({
        type: 'SINGLE_CHOICE',
        prompt: '',
        options: ['', '', '', ''],
        answer: '',
        points: 10,
        matchingPairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }],
        orderingItems: ['', '', '', ''],
        fileUpload: {
          instructions: '',
          allowedFileTypes: ['pdf', 'docx', 'jpg', 'png'],
          maxFileSizeMB: 10,
          maxFiles: 1,
        },
        calculation: {
          formula: '',
          variables: {},
          tolerance: 0.01,
          decimalPlaces: 2,
          unit: '',
        },
        hotspot: {
          imageUrl: '',
          hotspots: [],
          correctHotspots: [],
          imageWidth: 800,
          imageHeight: 600,
          isMultiple: false,
        },
      });
      loadQuiz();
    } catch (error) {
      console.error('Failed to add question:', error);
    }
  };

  const handleDeleteQuestion = async (questionId: string) => {
    if (!confirm('Bu soruyu silmek istediğinize emin misiniz?')) return;
    try {
      await api.deleteQuestion(id as string, questionId);
      loadQuiz();
    } catch (error) {
      console.error('Failed to delete question:', error);
    }
  };

  const handleDownloadSebConfig = () => {
    const token = localStorage.getItem('accessToken');
    window.open(`${api.getSebConfigUrl(id as string)}?token=${token}`, '_blank');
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
      <div className="flex justify-between items-start">
        <div>
          <Link href={`/courses/${quiz.module?.course?.id}`} className="text-blue-600 hover:text-blue-700 text-sm mb-2 inline-block">
            ← {t('back')}
          </Link>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            {quiz.title}
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-1">
            {quiz.durationMinutes} dk • {quiz.questions?.length || 0} soru
            {quiz.sebRequired && ' • SEB Gerekli'}
          </p>
        </div>
        <div className="flex space-x-3">
          {quiz.sebRequired && (
            <button
              onClick={handleDownloadSebConfig}
              className="btn btn-secondary"
            >
              {t('downloadSebConfig')}
            </button>
          )}
          <button
            onClick={() => setShowQuestionModal(true)}
            className="btn btn-primary"
          >
            + {t('addQuestion')}
          </button>
        </div>
      </div>

      {/* Questions */}
      <div className="space-y-4">
        {quiz.questions?.length === 0 ? (
          <div className="card text-center py-12">
            <p className="text-gray-500 dark:text-gray-400">Henüz soru eklenmemiş</p>
          </div>
        ) : (
          quiz.questions?.map((question: any, index: number) => (
            <div key={question.id} className="card">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center space-x-2 mb-2">
                    <span className="text-sm font-medium text-gray-500">#{index + 1}</span>
                    <span className="text-xs px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded">
                      {QUESTION_TYPES.find(qt => qt.value === question.type)?.label}
                    </span>
                    <span className="text-xs text-gray-500">{question.points} puan</span>
                  </div>
                  <p className="text-gray-900 dark:text-white">{question.prompt}</p>

                  {question.optionsJson && (
                    <div className="mt-3 space-y-1">
                      {JSON.parse(question.optionsJson).map((opt: string, i: number) => (
                        <div key={i} className="text-sm text-gray-600 dark:text-gray-400">
                          • {opt}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="mt-3 text-sm text-green-600 dark:text-green-400">
                    Cevap: {JSON.stringify(JSON.parse(question.answerJson))}
                  </div>
                </div>
                <button
                  onClick={() => handleDeleteQuestion(question.id)}
                  className="text-red-600 hover:text-red-700 text-sm"
                >
                  {t('delete')}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add Question Modal */}
      <Modal
        isOpen={showQuestionModal}
        onClose={() => setShowQuestionModal(false)}
        title={t('addQuestion')}
      >
        <form onSubmit={handleAddQuestion} className="space-y-4">
          <div>
            <label className="label">{t('questionType')}</label>
            <select
              value={newQuestion.type}
              onChange={(e) => setNewQuestion({ ...newQuestion, type: e.target.value })}
              className="input"
            >
              {QUESTION_TYPES.map(qt => (
                <option key={qt.value} value={qt.value}>{qt.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">{t('questionPrompt')}</label>
            <textarea
              value={newQuestion.prompt}
              onChange={(e) => setNewQuestion({ ...newQuestion, prompt: e.target.value })}
              className="input"
              rows={2}
              required
            />
          </div>

          {(newQuestion.type === 'SINGLE_CHOICE' || newQuestion.type === 'MULTI_CHOICE') && (
            <div>
              <label className="label">{t('options')}</label>
              {newQuestion.options.map((opt, i) => (
                <input
                  key={i}
                  type="text"
                  value={opt}
                  onChange={(e) => {
                    const opts = [...newQuestion.options];
                    opts[i] = e.target.value;
                    setNewQuestion({ ...newQuestion, options: opts });
                  }}
                  className="input mb-2"
                  placeholder={`Seçenek ${i + 1}`}
                />
              ))}
            </div>
          )}

          {newQuestion.type === 'MATCHING' && (
            <div>
              <label className="label">Eşleştirme Çiftleri (Sol → Sağ)</label>
              {newQuestion.matchingPairs.map((pair, i) => (
                <div key={i} className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={pair.left}
                    onChange={(e) => {
                      const pairs = [...newQuestion.matchingPairs];
                      pairs[i].left = e.target.value;
                      setNewQuestion({ ...newQuestion, matchingPairs: pairs });
                    }}
                    className="input flex-1"
                    placeholder={`Sol ${i + 1}`}
                  />
                  <span className="self-center">→</span>
                  <input
                    type="text"
                    value={pair.right}
                    onChange={(e) => {
                      const pairs = [...newQuestion.matchingPairs];
                      pairs[i].right = e.target.value;
                      setNewQuestion({ ...newQuestion, matchingPairs: pairs });
                    }}
                    className="input flex-1"
                    placeholder={`Sağ ${i + 1}`}
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setNewQuestion({
                  ...newQuestion,
                  matchingPairs: [...newQuestion.matchingPairs, { left: '', right: '' }]
                })}
                className="text-sm text-blue-600 hover:text-blue-700"
              >
                + Çift Ekle
              </button>
            </div>
          )}

          {newQuestion.type === 'ORDERING' && (
            <div>
              <label className="label">Sıralanacak Öğeler (Doğru sırada girin)</label>
              {newQuestion.orderingItems.map((item, i) => (
                <input
                  key={i}
                  type="text"
                  value={item}
                  onChange={(e) => {
                    const items = [...newQuestion.orderingItems];
                    items[i] = e.target.value;
                    setNewQuestion({ ...newQuestion, orderingItems: items });
                  }}
                  className="input mb-2"
                  placeholder={`${i + 1}. sıradaki öğe`}
                />
              ))}
              <button
                type="button"
                onClick={() => setNewQuestion({
                  ...newQuestion,
                  orderingItems: [...newQuestion.orderingItems, '']
                })}
                className="text-sm text-blue-600 hover:text-blue-700"
              >
                + Öğe Ekle
              </button>
            </div>
          )}

          {newQuestion.type === 'FILE_UPLOAD' && (
            <div className="space-y-4">
              <div>
                <label className="label">Öğrenci Talimatları</label>
                <textarea
                  value={newQuestion.fileUpload.instructions}
                  onChange={(e) => setNewQuestion({
                    ...newQuestion,
                    fileUpload: { ...newQuestion.fileUpload, instructions: e.target.value }
                  })}
                  className="input"
                  rows={2}
                  placeholder="Örn: Proje raporunuzu PDF formatında yükleyin"
                  required
                />
              </div>

              <div>
                <label className="label">İzin Verilen Dosya Tipleri</label>
                <div className="flex flex-wrap gap-2">
                  {['pdf', 'docx', 'doc', 'jpg', 'jpeg', 'png', 'txt'].map(type => (
                    <label key={type} className="flex items-center space-x-2">
                      <input
                        type="checkbox"
                        checked={newQuestion.fileUpload.allowedFileTypes.includes(type)}
                        onChange={(e) => {
                          const types = e.target.checked
                            ? [...newQuestion.fileUpload.allowedFileTypes, type]
                            : newQuestion.fileUpload.allowedFileTypes.filter(t => t !== type);
                          setNewQuestion({
                            ...newQuestion,
                            fileUpload: { ...newQuestion.fileUpload, allowedFileTypes: types }
                          });
                        }}
                        className="rounded"
                      />
                      <span className="text-sm">.{type}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Maksimum Dosya Boyutu (MB)</label>
                  <input
                    type="number"
                    value={newQuestion.fileUpload.maxFileSizeMB}
                    onChange={(e) => setNewQuestion({
                      ...newQuestion,
                      fileUpload: { ...newQuestion.fileUpload, maxFileSizeMB: parseInt(e.target.value) }
                    })}
                    className="input"
                    min={1}
                    max={50}
                    required
                  />
                </div>

                <div>
                  <label className="label">Maksimum Dosya Sayısı</label>
                  <input
                    type="number"
                    value={newQuestion.fileUpload.maxFiles}
                    onChange={(e) => setNewQuestion({
                      ...newQuestion,
                      fileUpload: { ...newQuestion.fileUpload, maxFiles: parseInt(e.target.value) }
                    })}
                    className="input"
                    min={1}
                    max={10}
                    required
                  />
                </div>
              </div>

              <div className="bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-md">
                <p className="text-sm text-yellow-800 dark:text-yellow-200">
                  💡 FILE_UPLOAD soruları manuel puanlama gerektirir. Öğrenciler dosya yükledikten sonra instructor puanlama yapmalıdır.
                </p>
              </div>
            </div>
          )}

          {/* CALCULATION Question */}
          {newQuestion.type === 'CALCULATION' && (
            <div className="space-y-4">
              <div>
                <label className="label mb-2">Formül *</label>
                <FormulaEditor
                  value={newQuestion.calculation.formula}
                  variables={Object.keys(newQuestion.calculation.variables)}
                  onChange={(formula) => setNewQuestion({
                    ...newQuestion,
                    calculation: { ...newQuestion.calculation, formula }
                  })}
                />
              </div>

              <div>
                <label className="label mb-2">Değişkenler</label>
                <VariableManager
                  variables={newQuestion.calculation.variables}
                  onChange={(variables) => setNewQuestion({
                    ...newQuestion,
                    calculation: { ...newQuestion.calculation, variables }
                  })}
                />
              </div>

              <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded" style={{ display: 'none' }}>
                {/* Old variable manager - kept for compatibility */}
                <label className="label">Değişkenler (Legacy)</label>
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => {
                      const varName = prompt('Değişken adı (örn: x, y):');
                      if (varName && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(varName)) {
                        setNewQuestion({
                          ...newQuestion,
                          calculation: {
                            ...newQuestion.calculation,
                            variables: {
                              ...newQuestion.calculation.variables,
                              [varName]: { min: 1, max: 10 }
                            }
                          }
                        });
                      }
                    }}
                    className="btn btn-secondary btn-sm"
                  >
                    + Değişken Ekle
                  </button>

                  {Object.entries(newQuestion.calculation.variables).map(([varName, range]: [string, any]) => (
                    <div key={varName} className="flex items-center gap-2 bg-gray-50 dark:bg-gray-800 p-2 rounded">
                      <span className="font-mono font-semibold">{varName}:</span>
                      <input
                        type="number"
                        value={range.min}
                        onChange={(e) => {
                          const vars = { ...newQuestion.calculation.variables };
                          vars[varName] = { ...vars[varName], min: parseFloat(e.target.value) };
                          setNewQuestion({
                            ...newQuestion,
                            calculation: { ...newQuestion.calculation, variables: vars }
                          });
                        }}
                        className="input w-20"
                        placeholder="Min"
                      />
                      <span>-</span>
                      <input
                        type="number"
                        value={range.max}
                        onChange={(e) => {
                          const vars = { ...newQuestion.calculation.variables };
                          vars[varName] = { ...vars[varName], max: parseFloat(e.target.value) };
                          setNewQuestion({
                            ...newQuestion,
                            calculation: { ...newQuestion.calculation, variables: vars }
                          });
                        }}
                        className="input w-20"
                        placeholder="Max"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const vars = { ...newQuestion.calculation.variables };
                          delete vars[varName];
                          setNewQuestion({
                            ...newQuestion,
                            calculation: { ...newQuestion.calculation, variables: vars }
                          });
                        }}
                        className="btn btn-danger btn-sm"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Hata Payı (Tolerance)</label>
                  <input
                    type="number"
                    step="0.001"
                    value={newQuestion.calculation.tolerance}
                    onChange={(e) => setNewQuestion({
                      ...newQuestion,
                      calculation: { ...newQuestion.calculation, tolerance: parseFloat(e.target.value) }
                    })}
                    className="input"
                    min={0}
                    max={1}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    0.01 = %1, 0.05 = %5
                  </p>
                </div>

                <div>
                  <label className="label">Ondalık Basamak</label>
                  <input
                    type="number"
                    value={newQuestion.calculation.decimalPlaces}
                    onChange={(e) => setNewQuestion({
                      ...newQuestion,
                      calculation: { ...newQuestion.calculation, decimalPlaces: parseInt(e.target.value) }
                    })}
                    className="input"
                    min={0}
                    max={10}
                  />
                </div>
              </div>

              <div>
                <label className="label">Birim (opsiyonel)</label>
                <input
                  type="text"
                  value={newQuestion.calculation.unit}
                  onChange={(e) => setNewQuestion({
                    ...newQuestion,
                    calculation: { ...newQuestion.calculation, unit: e.target.value }
                  })}
                  className="input"
                  placeholder="Örn: cm, kg, m/s"
                />
              </div>

              <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-md">
                <p className="text-sm text-blue-800 dark:text-blue-200">
                  💡 Her öğrenciye farklı rastgele değerler gösterilir. Formül bu değerlerle otomatik hesaplanır.
                </p>
              </div>
            </div>
          )}

          {/* HOTSPOT Question */}
          {newQuestion.type === 'HOTSPOT' && (
            <div className="space-y-4">
              <div>
                <label className="label">Görsel URL *</label>
                <input
                  type="text"
                  value={newQuestion.hotspot.imageUrl}
                  onChange={(e) => setNewQuestion({
                    ...newQuestion,
                    hotspot: { ...newQuestion.hotspot, imageUrl: e.target.value }
                  })}
                  className="input"
                  placeholder="https://example.com/image.png"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="label">Görsel Genişliği (px)</label>
                  <input
                    type="number"
                    value={newQuestion.hotspot.imageWidth}
                    onChange={(e) => setNewQuestion({
                      ...newQuestion,
                      hotspot: { ...newQuestion.hotspot, imageWidth: parseInt(e.target.value) }
                    })}
                    className="input"
                    min={100}
                  />
                </div>
                <div>
                  <label className="label">Görsel Yüksekliği (px)</label>
                  <input
                    type="number"
                    value={newQuestion.hotspot.imageHeight}
                    onChange={(e) => setNewQuestion({
                      ...newQuestion,
                      hotspot: { ...newQuestion.hotspot, imageHeight: parseInt(e.target.value) }
                    })}
                    className="input"
                    min={100}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isMultiple"
                  checked={newQuestion.hotspot.isMultiple}
                  onChange={(e) => setNewQuestion({
                    ...newQuestion,
                    hotspot: { ...newQuestion.hotspot, isMultiple: e.target.checked }
                  })}
                />
                <label htmlFor="isMultiple" className="text-sm">
                  Çoklu Seçim (birden fazla doğru cevap)
                </label>
              </div>

              <div className="bg-yellow-50 dark:bg-yellow-900/20 p-3 rounded-md">
                <p className="text-sm text-yellow-800 dark:text-yellow-200">
                  💡 Hotspot Questions basit implementasyon: JSON formatında hotspot koordinatları ve doğru cevaplar girilmelidir.
                </p>
                <p className="text-xs text-yellow-700 dark:text-yellow-300 mt-2">
                  Örnek: {`{"hotspots":[{"x":100,"y":150,"radius":20,"label":"A"}],"correctHotspots":["A"]}`}
                </p>
              </div>
            </div>
          )}

          {newQuestion.type !== 'MATCHING' && newQuestion.type !== 'ORDERING' && newQuestion.type !== 'FILE_UPLOAD' && newQuestion.type !== 'CALCULATION' && newQuestion.type !== 'HOTSPOT' && (
            <div>
              <label className="label">
                {newQuestion.type === 'LONG_ANSWER' ? 'Örnek Cevap (Opsiyonel)' : t('correctAnswer')}
              </label>
              {newQuestion.type === 'TRUE_FALSE' ? (
                <select
                  value={newQuestion.answer}
                  onChange={(e) => setNewQuestion({ ...newQuestion, answer: e.target.value })}
                  className="input"
                  required
                >
                  <option value="">Seçin</option>
                  <option value="true">{t('yes')} (True)</option>
                  <option value="false">{t('no')} (False)</option>
                </select>
              ) : newQuestion.type === 'MULTI_CHOICE' ? (
                <input
                  type="text"
                  value={newQuestion.answer}
                  onChange={(e) => setNewQuestion({ ...newQuestion, answer: e.target.value })}
                  className="input"
                  placeholder="Cevap1, Cevap2, ..."
                  required
                />
              ) : newQuestion.type === 'LONG_ANSWER' ? (
                <textarea
                  value={newQuestion.answer}
                  onChange={(e) => setNewQuestion({ ...newQuestion, answer: e.target.value })}
                  className="input"
                  rows={3}
                  placeholder="Manuel puanlama gerektirir..."
                />
              ) : (
                <input
                  type="text"
                  value={newQuestion.answer}
                  onChange={(e) => setNewQuestion({ ...newQuestion, answer: e.target.value })}
                  className="input"
                  required={newQuestion.type !== 'LONG_ANSWER'}
                />
              )}
            </div>
          )}

          <div>
            <label className="label">{t('points')}</label>
            <input
              type="number"
              value={newQuestion.points}
              onChange={(e) => setNewQuestion({ ...newQuestion, points: parseInt(e.target.value) })}
              className="input"
              min={1}
              required
            />
          </div>

          <div className="flex justify-end space-x-3">
            <button type="button" onClick={() => setShowQuestionModal(false)} className="btn btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" className="btn btn-primary">
              {t('create')}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
