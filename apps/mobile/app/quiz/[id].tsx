import { useEffect, useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Alert,
  AppState,
  AppStateStatus,
  Clipboard,
  Linking,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { api } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import Constants from 'expo-constants';

// Get web URL for SEB link
const WEB_URL = Constants.expoConfig?.extra?.webUrl || 'https://sistemi.seyitkaangunes.site';

export default function QuizAttemptScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { t } = useLocale();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<any>(null);
  const [quiz, setQuiz] = useState<any>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [submitError, setSubmitError] = useState('');
  const [sebRequired, setSebRequired] = useState(false);
  const [sebLink, setSebLink] = useState('');
  const [linkCopied, setLinkCopied] = useState(false);

  // Refs for background handling
  const startTimeRef = useRef<number>(0);
  const durationRef = useRef<number>(0);
  const submittedRef = useRef<boolean>(false);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    checkQuizAndStart();
  }, [id]);

  // First check if quiz requires SEB
  const checkQuizAndStart = async () => {
    try {
      const { quiz: quizData } = await api.getQuiz(id as string);

      if (quizData.sebRequired) {
        // Quiz requires SEB - show SEB link instead of starting
        setSebRequired(true);
        const link = `${WEB_URL}/quizzes/${id}/attempt`;
        setSebLink(link);
        setQuiz(quizData);
        setLoading(false);
        return;
      }

      // Quiz doesn't require SEB - proceed with starting
      startQuiz();
    } catch (err: any) {
      setError(err.message || t('quizStartError'));
      setLoading(false);
    }
  };

  // Handle app state changes (background/foreground)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, []);

  const handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (
      appStateRef.current.match(/inactive|background/) &&
      nextAppState === 'active' &&
      startTimeRef.current > 0 &&
      !submittedRef.current &&
      !result
    ) {
      // Coming back to foreground - recalculate remaining time
      const elapsed = Math.floor((Date.now() - startTimeRef.current) / 1000);
      const remaining = Math.max(0, durationRef.current - elapsed);
      setTimeRemaining(remaining);

      // If time has passed while in background, auto-submit
      if (remaining <= 0) {
        performAutoSubmit();
      }
    }
    appStateRef.current = nextAppState;
  };

  // Timer effect
  useEffect(() => {
    if (timeRemaining <= 0 || result || submittedRef.current) return;

    const timer = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          performAutoSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [timeRemaining, result]);

  const startQuiz = async () => {
    try {
      const data = await api.startAttempt(id as string);
      setAttempt(data.attempt);
      setQuiz(data.quiz);
      setQuestions(data.questions);

      const duration = data.quiz.durationMinutes * 60;
      durationRef.current = duration;
      startTimeRef.current = Date.now();
      setTimeRemaining(duration);
    } catch (err: any) {
      setError(err.message || t('quizStartError'));
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerChange = (questionId: string, answer: any) => {
    setAnswers((prev) => ({ ...prev, [questionId]: answer }));
  };

  const performAutoSubmit = async () => {
    if (submittedRef.current || submitting) return;
    submittedRef.current = true;
    await doSubmit(true);
  };

  const doSubmit = async (isAutoSubmit: boolean = false) => {
    if (submitting || result) return;
    setSubmitting(true);
    setSubmitError('');

    try {
      const answerList = questions.map((q) => ({
        questionId: q.id,
        answer: answers[q.id] ?? null,
      }));

      const data = await api.submitAttempt(attempt.id, answerList);
      setResult(data.result);
    } catch (err: any) {
      setSubmitError(err.message || t('quizSubmitError'));
      submittedRef.current = false; // Allow retry
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = useCallback(() => {
    if (submitting || result) return;

    Alert.alert(
      t('submitQuiz'),
      t('submitConfirm'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('send'),
          onPress: () => {
            submittedRef.current = true;
            doSubmit(false);
          },
        },
      ]
    );
  }, [attempt, answers, questions, submitting, result, t]);

  const handleRetrySubmit = () => {
    doSubmit(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const handleCopyLink = () => {
    Clipboard.setString(sebLink);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };

  const handleOpenSEB = () => {
    // Try to open with sebs:// protocol (SEB deep link)
    const sebDeepLink = sebLink.replace('https://', 'sebs://').replace('http://', 'seb://');
    Linking.canOpenURL(sebDeepLink).then((supported) => {
      if (supported) {
        Linking.openURL(sebDeepLink);
      } else {
        // SEB not installed, show alert
        Alert.alert(
          'Safe Exam Browser',
          t('sebRequired'),
          [{ text: 'OK' }]
        );
      }
    });
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  // SEB Required Screen
  if (sebRequired) {
    return (
      <>
        <Stack.Screen options={{ title: quiz?.title || t('quiz') }} />
        <View style={styles.sebContainer}>
          <View style={styles.sebCard}>
            <Text style={styles.sebIcon}>🔒</Text>
            <Text style={styles.sebTitle}>{t('sebRequiredTitle')}</Text>
            <Text style={styles.sebDescription}>{t('sebRequiredDesc')}</Text>

            <View style={styles.sebLinkContainer}>
              <Text style={styles.sebLinkLabel}>{t('sebLink')}:</Text>
              <View style={styles.sebLinkBox}>
                <Text style={styles.sebLinkText} numberOfLines={2} ellipsizeMode="middle">
                  {sebLink}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.sebButton, linkCopied && styles.sebButtonSuccess]}
              onPress={handleCopyLink}
            >
              <Text style={styles.sebButtonText}>
                {linkCopied ? t('linkCopied') : t('copyLink')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sebButtonSecondary}
              onPress={handleOpenSEB}
            >
              <Text style={styles.sebButtonSecondaryText}>{t('openInSEB')}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sebBackButton}
              onPress={() => router.back()}
            >
              <Text style={styles.sebBackButtonText}>{t('back')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }

  if (error) {
    return (
      <>
        <Stack.Screen options={{ title: t('quiz') }} />
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          {error.includes('SEB') && (
            <Text style={styles.sebText}>{t('sebRequired')}</Text>
          )}
          <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
            <Text style={styles.backButtonText}>{t('back')}</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  }

  if (result) {
    return (
      <>
        <Stack.Screen options={{ title: t('quizCompleted') }} />
        <View style={styles.resultContainer}>
          <Text style={styles.resultEmoji}>
            {parseFloat(result.percentage) >= 70 ? '🎉' : '📝'}
          </Text>
          <Text style={styles.resultTitle}>{t('quizCompleted')}</Text>
          <Text style={styles.resultScore}>
            {result.scoreTotal} / {result.maxScore}
          </Text>
          <Text style={styles.resultPercentage}>%{result.percentage}</Text>
          <TouchableOpacity
            style={styles.resultButton}
            onPress={() => router.back()}
          >
            <Text style={styles.resultButtonText}>{t('backToCourse')}</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: quiz?.title || t('quiz') }} />
      <View style={styles.container}>
        {/* Timer */}
        <View style={styles.timer}>
          <Text style={styles.timerLabel}>{t('timeRemaining')}</Text>
          <Text style={[
            styles.timerValue,
            timeRemaining < 60 && styles.timerDanger
          ]}>
            {formatTime(timeRemaining)}
          </Text>
        </View>

        {/* Submit Error with Retry */}
        {submitError && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorBannerText}>{t('submitFailed')}</Text>
            <TouchableOpacity onPress={handleRetrySubmit} disabled={submitting}>
              <Text style={styles.retryButton}>{t('retry')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Auto-submit indicator */}
        {submitting && timeRemaining <= 0 && (
          <View style={styles.autoSubmitBanner}>
            <ActivityIndicator size="small" color="#fff" />
            <Text style={styles.autoSubmitText}>{t('autoSubmitting')}</Text>
          </View>
        )}

        <ScrollView style={styles.questions}>
          {questions.map((question, index) => (
            <View key={question.id} style={styles.question}>
              <View style={styles.questionHeader}>
                <View style={styles.questionNumber}>
                  <Text style={styles.questionNumberText}>{index + 1}</Text>
                </View>
                <Text style={styles.questionPoints}>{question.points} {t('points')}</Text>
              </View>
              <Text style={styles.questionPrompt}>{question.prompt}</Text>

              {/* Single Choice */}
              {question.type === 'SINGLE_CHOICE' && question.options && (
                <View style={styles.options}>
                  {question.options.map((opt: string, i: number) => (
                    <TouchableOpacity
                      key={i}
                      style={[
                        styles.option,
                        answers[question.id] === opt && styles.optionSelected,
                      ]}
                      onPress={() => handleAnswerChange(question.id, opt)}
                      disabled={submitting}
                    >
                      <Text style={styles.optionText}>{opt}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Multi Choice */}
              {question.type === 'MULTI_CHOICE' && question.options && (
                <View style={styles.options}>
                  {question.options.map((opt: string, i: number) => (
                    <TouchableOpacity
                      key={i}
                      style={[
                        styles.option,
                        (answers[question.id] || []).includes(opt) && styles.optionSelected,
                      ]}
                      onPress={() => {
                        const current = answers[question.id] || [];
                        if (current.includes(opt)) {
                          handleAnswerChange(question.id, current.filter((a: string) => a !== opt));
                        } else {
                          handleAnswerChange(question.id, [...current, opt]);
                        }
                      }}
                      disabled={submitting}
                    >
                      <Text style={styles.optionText}>{opt}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* True/False */}
              {question.type === 'TRUE_FALSE' && (
                <View style={styles.trueFalse}>
                  {[true, false].map((val) => (
                    <TouchableOpacity
                      key={String(val)}
                      style={[
                        styles.trueFalseOption,
                        answers[question.id] === val && styles.optionSelected,
                      ]}
                      onPress={() => handleAnswerChange(question.id, val)}
                      disabled={submitting}
                    >
                      <Text style={styles.trueFalseText}>
                        {val ? t('true') : t('false')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Fill Blank / Short Answer */}
              {(question.type === 'FILL_BLANK' || question.type === 'SHORT_ANSWER') && (
                <TextInput
                  style={styles.input}
                  value={answers[question.id] || ''}
                  onChangeText={(text) => handleAnswerChange(question.id, text)}
                  placeholder={t('writeAnswer')}
                  multiline={question.type === 'SHORT_ANSWER'}
                  editable={!submitting}
                />
              )}

              {/* Matching */}
              {question.type === 'MATCHING' && question.options && (() => {
                // Split options: items before "---" are left side, after are right side
                const separatorIndex = question.options.indexOf('---');
                const leftItems = separatorIndex > 0 ? question.options.slice(0, separatorIndex) : [];
                const rightItems = separatorIndex > 0 ? question.options.slice(separatorIndex + 1) : [];
                const currentAnswers = answers[question.id] || {};

                return (
                  <View style={styles.matchingContainer}>
                    {leftItems.map((leftItem: string, i: number) => (
                      <View key={i} style={styles.matchingRow}>
                        <Text style={styles.matchingLeft}>{leftItem}</Text>
                        <Text style={styles.matchingArrow}>→</Text>
                        <View style={styles.matchingOptions}>
                          {rightItems.map((rightItem: string, j: number) => (
                            <TouchableOpacity
                              key={j}
                              style={[
                                styles.matchingOption,
                                currentAnswers[leftItem] === rightItem && styles.optionSelected,
                              ]}
                              onPress={() => {
                                const newAnswers = { ...currentAnswers, [leftItem]: rightItem };
                                handleAnswerChange(question.id, newAnswers);
                              }}
                              disabled={submitting}
                            >
                              <Text style={styles.matchingOptionText}>{rightItem}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ))}
                  </View>
                );
              })()}

              {/* Ordering */}
              {question.type === 'ORDERING' && question.options && (() => {
                const currentOrder = answers[question.id] || [...question.options].sort(() => Math.random() - 0.5);

                const moveItem = (fromIndex: number, toIndex: number) => {
                  if (toIndex < 0 || toIndex >= currentOrder.length) return;
                  const newOrder = [...currentOrder];
                  const [removed] = newOrder.splice(fromIndex, 1);
                  newOrder.splice(toIndex, 0, removed);
                  handleAnswerChange(question.id, newOrder);
                };

                return (
                  <View style={styles.orderingContainer}>
                    <Text style={styles.orderingHint}>Doğru sıraya göre düzenleyin</Text>
                    {currentOrder.map((item: string, i: number) => (
                      <View key={i} style={styles.orderingRow}>
                        <View style={styles.orderingItem}>
                          <Text style={styles.orderingNumber}>{i + 1}</Text>
                          <Text style={styles.orderingText}>{item}</Text>
                        </View>
                        <View style={styles.orderingButtons}>
                          <TouchableOpacity
                            style={styles.orderingButton}
                            onPress={() => moveItem(i, i - 1)}
                            disabled={i === 0 || submitting}
                          >
                            <Text style={styles.orderingButtonText}>↑</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.orderingButton}
                            onPress={() => moveItem(i, i + 1)}
                            disabled={i === currentOrder.length - 1 || submitting}
                          >
                            <Text style={styles.orderingButtonText}>↓</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ))}
                  </View>
                );
              })()}

              {/* Long Answer */}
              {question.type === 'LONG_ANSWER' && (
                <TextInput
                  style={styles.longAnswerInput}
                  value={answers[question.id] || ''}
                  onChangeText={(text) => handleAnswerChange(question.id, text)}
                  placeholder="Cevabınızı detaylı olarak yazın..."
                  multiline
                  numberOfLines={6}
                  textAlignVertical="top"
                  editable={!submitting}
                />
              )}
            </View>
          ))}
        </ScrollView>

        {/* Submit Button */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
          >
            <Text style={styles.submitButtonText}>
              {submitting ? t('submitting') : t('submitQuiz')}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  errorText: {
    fontSize: 16,
    color: '#ef4444',
    textAlign: 'center',
    marginBottom: 8,
  },
  sebText: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 16,
  },
  backButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: '#fff',
    fontWeight: '600',
  },
  timer: {
    backgroundColor: '#fff',
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  timerLabel: {
    fontSize: 14,
    color: '#6b7280',
  },
  timerValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
  },
  timerDanger: {
    color: '#ef4444',
  },
  errorBanner: {
    backgroundColor: '#fef2f2',
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  errorBannerText: {
    color: '#dc2626',
    fontSize: 14,
  },
  retryButton: {
    color: '#2563eb',
    fontWeight: '600',
  },
  autoSubmitBanner: {
    backgroundColor: '#2563eb',
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  autoSubmitText: {
    color: '#fff',
    fontSize: 14,
  },
  questions: {
    flex: 1,
    padding: 16,
  },
  question: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  questionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  questionNumber: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#dbeafe',
    justifyContent: 'center',
    alignItems: 'center',
  },
  questionNumberText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2563eb',
  },
  questionPoints: {
    fontSize: 12,
    color: '#6b7280',
  },
  questionPrompt: {
    fontSize: 16,
    color: '#111827',
    marginBottom: 16,
  },
  options: {
    gap: 8,
  },
  option: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
  },
  optionSelected: {
    borderColor: '#2563eb',
    backgroundColor: '#dbeafe',
  },
  optionText: {
    fontSize: 14,
    color: '#111827',
  },
  trueFalse: {
    flexDirection: 'row',
    gap: 12,
  },
  trueFalseOption: {
    flex: 1,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
    alignItems: 'center',
  },
  trueFalseText: {
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
  },
  input: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    backgroundColor: '#fff',
  },
  // Matching styles
  matchingContainer: {
    gap: 16,
  },
  matchingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  matchingLeft: {
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
    minWidth: 80,
  },
  matchingArrow: {
    fontSize: 16,
    color: '#9ca3af',
  },
  matchingOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    flex: 1,
  },
  matchingOption: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#f9fafb',
  },
  matchingOptionText: {
    fontSize: 14,
    color: '#111827',
  },
  // Ordering styles
  orderingContainer: {
    gap: 8,
  },
  orderingHint: {
    fontSize: 12,
    color: '#6b7280',
    marginBottom: 8,
  },
  orderingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  orderingItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  orderingNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#dbeafe',
    textAlign: 'center',
    lineHeight: 24,
    fontSize: 12,
    fontWeight: '600',
    color: '#2563eb',
    marginRight: 12,
  },
  orderingText: {
    fontSize: 14,
    color: '#111827',
    flex: 1,
  },
  orderingButtons: {
    flexDirection: 'column',
    gap: 4,
  },
  orderingButton: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
  },
  orderingButtonText: {
    fontSize: 16,
    color: '#374151',
  },
  // Long Answer styles
  longAnswerInput: {
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    backgroundColor: '#fff',
    minHeight: 150,
  },
  footer: {
    backgroundColor: '#fff',
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e5e7eb',
  },
  submitButton: {
    backgroundColor: '#2563eb',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  resultContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 24,
  },
  resultEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 24,
  },
  resultScore: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  resultPercentage: {
    fontSize: 20,
    color: '#6b7280',
    marginBottom: 32,
  },
  resultButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  resultButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  // SEB Required Screen Styles
  sebContainer: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sebCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  sebIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  sebTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 12,
    textAlign: 'center',
  },
  sebDescription: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  sebLinkContainer: {
    width: '100%',
    marginBottom: 20,
  },
  sebLinkLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 8,
  },
  sebLinkBox: {
    backgroundColor: '#f3f4f6',
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  sebLinkText: {
    fontSize: 13,
    color: '#1f2937',
    fontFamily: 'monospace',
  },
  sebButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },
  sebButtonSuccess: {
    backgroundColor: '#10b981',
  },
  sebButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  sebButtonSecondary: {
    backgroundColor: '#f3f4f6',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  sebButtonSecondaryText: {
    color: '#374151',
    fontSize: 16,
    fontWeight: '600',
  },
  sebBackButton: {
    paddingVertical: 12,
  },
  sebBackButtonText: {
    color: '#6b7280',
    fontSize: 14,
  },
});
