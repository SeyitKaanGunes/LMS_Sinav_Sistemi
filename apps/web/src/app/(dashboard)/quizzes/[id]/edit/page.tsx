'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useLocale } from '@/context/LocaleContext';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import LoadingSpinner from '@/components/LoadingSpinner';

const QUESTION_TYPES = [
  { value: 'SINGLE_CHOICE', label: 'Tek Seçim' },
  { value: 'MULTI_CHOICE', label: 'Çoklu Seçim' },
  { value: 'TRUE_FALSE', label: 'Doğru/Yanlış' },
  { value: 'FILL_BLANK', label: 'Boşluk Doldurma' },
  { value: 'SHORT_ANSWER', label: 'Kısa Cevap' },
  { value: 'MATCHING', label: 'Eşleştirme' },
  { value: 'ORDERING', label: 'Sıralama' },
  { value: 'LONG_ANSWER', label: 'Uzun Cevap' },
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

          {newQuestion.type !== 'MATCHING' && newQuestion.type !== 'ORDERING' && (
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
