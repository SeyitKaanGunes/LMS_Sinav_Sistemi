import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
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
  Platform,
  Image,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { api, type ProctoringSettings } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';
import Constants from 'expo-constants';
import ProctoringOverlay from '@/components/proctoring/ProctoringOverlay';
import IdentityVerification from '@/components/proctoring/IdentityVerification';

// Get web URL for SEB link
const WEB_URL = Constants.expoConfig?.extra?.webUrl || 'https://sistemi.seyitkaangunes.site';

export default function QuizAttemptScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { t } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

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

  // Proctoring state
  const [proctoringEnabled, setProctoringEnabled] = useState(false);
  const [proctoringSettings, setProctoringSettings] = useState<ProctoringSettings>({
    webcamRequired: false,
    screenShareRequired: false,
    identityVerification: false,
    recordingRequired: false,
    faceDetectionRequired: false,
  });
  const [proctoringReady, setProctoringReady] = useState(false);

  // Identity verification state
  const [identityVerificationRequired, setIdentityVerificationRequired] = useState(false);
  const [identityVerified, setIdentityVerified] = useState(false);
  const [referenceFaceUrl, setReferenceFaceUrl] = useState<string | undefined>(undefined);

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
    if (proctoringEnabled && !proctoringReady) return;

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
  }, [timeRemaining, result, proctoringEnabled, proctoringReady]);

  const startQuiz = async () => {
    try {
      const data = await api.startAttempt(id as string);
      setAttempt(data.attempt);
      setQuiz(data.quiz);
      setQuestions(data.questions);

      const duration = data.quiz.durationMinutes * 60;
      durationRef.current = duration;
      setTimeRemaining(duration);

      if (data.quiz.proctoringEnabled) {
        setProctoringEnabled(true);
        const settings: ProctoringSettings = {
          webcamRequired: data.quiz.webcamRequired ?? true,
          screenShareRequired: data.quiz.screenShareRequired ?? false,
          identityVerification: data.quiz.identityVerification ?? false,
          recordingRequired: data.quiz.recordingRequired ?? true,
          faceDetectionRequired: data.quiz.faceDetectionRequired ?? true,
        };
        setProctoringSettings(settings);
        setProctoringReady(false);

        if (settings.identityVerification) {
          setIdentityVerificationRequired(true);
          setIdentityVerified(false);
        } else {
          setIdentityVerificationRequired(false);
          setIdentityVerified(true);
        }

        // Start timer baseline only when proctoring is ready
        startTimeRef.current = 0;
      } else {
        setProctoringEnabled(false);
        setIdentityVerificationRequired(false);
        setIdentityVerified(true);
        setProctoringReady(true);
        startTimeRef.current = Date.now();
      }
    } catch (err: any) {
      setError(err.message || t('quizStartError'));
    } finally {
      setLoading(false);
    }
  };

  // When proctoring becomes ready, start timer baseline for background handling
  useEffect(() => {
    if (!proctoringEnabled) return;
    if (!proctoringReady) return;
    if (result || submittedRef.current) return;
    if (startTimeRef.current > 0) return;
    if (timeRemaining <= 0) return;
    startTimeRef.current = Date.now();
  }, [proctoringEnabled, proctoringReady, result, timeRemaining]);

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
            style={styles.resultButtonSecondary}
            onPress={() => router.replace(`/attempt/${result.attemptId}`)}
          >
            <Text style={styles.resultButtonSecondaryText}>{t('viewResults')}</Text>
          </TouchableOpacity>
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

  // Identity verification gate (proctoring)
  if (identityVerificationRequired && attempt && !identityVerified) {
    return (
      <>
        <Stack.Screen options={{ title: 'Kimlik Doğrulama' }} />
        <IdentityVerification
          attemptId={attempt.id}
          required={true}
          onComplete={(faceUrl) => {
            setReferenceFaceUrl(faceUrl);
            setIdentityVerified(true);
          }}
        />
      </>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: quiz?.title || t('quiz') }} />
      <View style={styles.container}>
        {/* Proctoring waiting banner */}
        {proctoringEnabled && !proctoringReady && (
          <View style={styles.proctoringBanner}>
            <ActivityIndicator size="small" color="#92400e" />
            <Text style={styles.proctoringBannerText}>
              Gözetim sistemi hazırlanıyor... Kamera izni gerekebilir.
            </Text>
          </View>
        )}

        {/* Proctoring overlay */}
        {proctoringEnabled && attempt && identityVerified && (
          <ProctoringOverlay
            attemptId={attempt.id}
            quizId={id as string}
            settings={proctoringSettings}
            onReady={() => setProctoringReady(true)}
            onError={(msg) => setError(`Gözetim hatası: ${msg}`)}
          />
        )}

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
          {questions.map((question, index) => {
            console.log(`Question ${index + 1}:`, question.type, question.id);
            return (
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
                {question.type === 'MATCHING' && (() => {
                  // Backend sends options as left items, and answer.matchOptions as right items
                  const leftItems = question.options || [];
                  const rightItems = question.answer?.matchOptions || question.answer?.rightOptions || [];
                  const currentAnswers = answers[question.id] || {};

                  // If no matchOptions, try old format with --- separator
                  if (rightItems.length === 0 && Array.isArray(question.options)) {
                    const separatorIndex = question.options.indexOf('---');
                    if (separatorIndex > 0) {
                      const left = question.options.slice(0, separatorIndex);
                      const right = question.options.slice(separatorIndex + 1);
                      return (
                        <View style={styles.matchingContainer}>
                          {left.map((leftItem: string, i: number) => (
                            <View key={i} style={styles.matchingRow}>
                              <Text style={styles.matchingLeft}>{leftItem}</Text>
                              <Text style={styles.matchingArrow}>→</Text>
                              <View style={styles.matchingOptions}>
                                {right.map((rightItem: string, j: number) => (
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
                    }
                  }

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

                {/* Calculation */}
                {question.type === 'CALCULATION' && (
                  <TextInput
                    style={styles.input}
                    value={answers[question.id] || ''}
                    onChangeText={(text) => handleAnswerChange(question.id, text)}
                    placeholder={t('writeAnswer') || "Enter result..."}
                    keyboardType="numeric"
                    editable={!submitting}
                  />
                )}

                {/* Code Execution */}
                {question.type === 'CODE_EXECUTION' && (
                  <TextInput
                    style={[styles.longAnswerInput, styles.codeInput]}
                    value={answers[question.id] || ''}
                    onChangeText={(text) => handleAnswerChange(question.id, text)}
                    placeholder="// Write your code here..."
                    multiline
                    autoCapitalize="none"
                    numberOfLines={10}
                    textAlignVertical="top"
                    editable={!submitting}
                  />
                )}

                {/* File Upload */}
                {question.type === 'FILE_UPLOAD' && (
                  <View style={styles.uploadContainer}>
                    <Text style={styles.uploadText}>Dosya yüklemek için tıklayın.</Text>
                    {answers[question.id]?.files?.[0] ? (
                      <View style={{ alignItems: 'center' }}>
                        <Text style={{ color: 'green', marginBottom: 5 }}>✅ Yüklendi: {answers[question.id].files[0].name}</Text>
                        <TouchableOpacity
                          style={[styles.uploadButton, { backgroundColor: '#fee2e2' }]}
                          onPress={() => handleAnswerChange(question.id, null)}
                        >
                          <Text style={[styles.uploadButtonText, { color: '#ef4444' }]}>Dosyayı Sil</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.uploadButton}
                        onPress={async () => {
                          if (submitting) return;
                          try {
                            const result = await DocumentPicker.getDocumentAsync({
                              copyToCacheDirectory: true,
                              type: '*/*'
                            });

                            if (!result.canceled) {
                              const asset = result.assets[0];
                              // Local state update immediately? Or wait for upload?
                              // Better upload first.
                              // Show simple loading feedback
                              alert('Yükleniyor...'); // Simple solution

                              const response = await api.uploadFile(asset);

                              // Save answer format specific to our logic
                              // Storing files array similar to API expectation
                              handleAnswerChange(question.id, {
                                files: [{
                                  url: response.url,
                                  name: response.originalName,
                                  type: response.mimeType
                                }]
                              });
                              alert('Dosya başarıyla yüklendi!');
                            }
                          } catch (err: any) {
                            alert('Yükleme hatası: ' + err.message);
                          }
                        }}
                      >
                        <Text style={styles.uploadButtonText}>Dosya Seç ve Yükle</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Hotspot */}
                {question.type === 'HOTSPOT' && (() => {
                  // Get hotspot data
                  const hotspotData = question.answer;
                  console.log('HOTSPOT question.answer:', JSON.stringify(hotspotData));

                  // Get image URL - it might be relative or absolute
                  let imageUrl = hotspotData?.imageUrl || '';

                  if (!imageUrl) {
                    return (
                      <View style={{ alignItems: 'center', padding: 16 }}>
                        <Text style={{ marginBottom: 10, color: '#ef4444' }}>
                          Görsel bulunamadı
                        </Text>
                        <Text style={{ fontSize: 10, color: '#666', marginBottom: 10 }}>
                          Debug: {JSON.stringify(hotspotData)}
                        </Text>
                        <TouchableOpacity
                          style={styles.hotspotButton}
                          onPress={() => handleAnswerChange(question.id, { x: 150, y: 150 })}
                        >
                          <Text style={styles.hotspotButtonText}>Test: Ortayı Seç</Text>
                        </TouchableOpacity>
                      </View>
                    );
                  }

                  // Build full URL if it's a relative path
                  if (imageUrl.startsWith('/')) {
                    // Use API base URL to construct full image URL
                    const baseUrl = Platform.OS === 'android'
                      ? 'http://10.0.2.2:4000'
                      : 'http://localhost:4000';
                    imageUrl = `${baseUrl}${imageUrl}`;
                  } else if (imageUrl.includes('localhost')) {
                    // Fix localhost URLs for Android emulator
                    if (Platform.OS === 'android') {
                      imageUrl = imageUrl.replace('localhost', '10.0.2.2');
                    }
                  }

                  console.log('HOTSPOT final imageUrl:', imageUrl);

                  return (
                    <View>
                      <Text style={styles.hotspotText}>Resmin üzerine tıklayarak cevabı işaretleyin.</Text>
                      <TouchableOpacity
                        activeOpacity={1}
                        onPress={(e) => {
                          if (submitting) return;
                          const { locationX, locationY } = e.nativeEvent;
                          handleAnswerChange(question.id, { x: locationX, y: locationY });
                        }}
                      >
                        <Image
                          source={{ uri: imageUrl }}
                          style={{ width: 300, height: 300, resizeMode: 'contain', backgroundColor: '#eee' }}
                          onError={(e) => console.log('Image load error:', e.nativeEvent.error)}
                          onLoad={() => console.log('Image loaded successfully')}
                        />
                        {answers[question.id] && (
                          <View style={{
                            position: 'absolute',
                            left: (answers[question.id] as any).x - 10,
                            top: (answers[question.id] as any).y - 10,
                            width: 20,
                            height: 20,
                            borderRadius: 10,
                            backgroundColor: 'rgba(255, 0, 0, 0.5)',
                            borderWidth: 2,
                            borderColor: 'white',
                          }} />
                        )}
                      </TouchableOpacity>
                    </View>
                  );
                })()}
              </View>
            );
          })}
        </ScrollView>

        {/* Submit Button */}
        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.submitButton,
              (submitting || (proctoringEnabled && !proctoringReady)) && styles.submitButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={submitting || (proctoringEnabled && !proctoringReady)}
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

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: colors.background,
  },
  errorText: {
    fontSize: 16,
    color: colors.error,
    textAlign: 'center',
    marginBottom: 8,
  },
  sebText: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: 16,
  },
  backButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  backButtonText: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  timer: {
    backgroundColor: colors.surface,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  timerLabel: {
    fontSize: 14,
    color: colors.textMuted,
  },
  timerValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
  },
  timerDanger: {
    color: colors.error,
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
    color: colors.primary,
    fontWeight: '600',
  },
  autoSubmitBanner: {
    backgroundColor: colors.primary,
    padding: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  autoSubmitText: {
    color: colors.onPrimary,
    fontSize: 14,
  },
  proctoringBanner: {
    backgroundColor: '#fffbeb',
    borderBottomWidth: 1,
    borderBottomColor: '#fde68a',
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  proctoringBannerText: {
    color: '#92400e',
    fontSize: 12,
    flex: 1,
  },
  questions: {
    flex: 1,
    padding: 16,
  },
  question: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.border,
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
    backgroundColor: colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  questionNumberText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.primary,
  },
  questionPoints: {
    fontSize: 12,
    color: colors.textMuted,
  },
  questionPrompt: {
    fontSize: 16,
    color: colors.text,
    marginBottom: 16,
  },
  options: {
    gap: 8,
  },
  option: {
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceVariant,
  },
  optionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  optionText: {
    fontSize: 14,
    color: colors.text,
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
    borderColor: colors.border,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
  },
  trueFalseText: {
    fontSize: 14,
    fontWeight: '500',
    color: colors.text,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    backgroundColor: colors.inputBackground,
    color: colors.text,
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
    color: colors.text,
    minWidth: 80,
  },
  matchingArrow: {
    fontSize: 16,
    color: colors.textMuted,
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
    borderColor: colors.border,
    backgroundColor: colors.surfaceVariant,
  },
  matchingOptionText: {
    fontSize: 14,
    color: colors.text,
  },
  // Ordering styles
  orderingContainer: {
    gap: 8,
  },
  orderingHint: {
    fontSize: 12,
    color: colors.textMuted,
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
    backgroundColor: colors.surfaceVariant,
    borderWidth: 1,
    borderColor: colors.border,
  },
  orderingNumber: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    textAlign: 'center',
    lineHeight: 24,
    fontSize: 12,
    fontWeight: '600',
    color: colors.primary,
    marginRight: 12,
  },
  orderingText: {
    fontSize: 14,
    color: colors.text,
    flex: 1,
  },
  orderingButtons: {
    flexDirection: 'column',
    gap: 4,
  },
  orderingButton: {
    padding: 8,
    borderRadius: 4,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 32,
  },
  orderingButtonText: {
    fontSize: 16,
    color: colors.primary,
    fontWeight: 'bold',
  },
  longAnswerInput: {
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    backgroundColor: colors.inputBackground,
    color: colors.text,
    minHeight: 120,
  },
  // New Styles
  codeInput: {
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    fontSize: 12,
    backgroundColor: colors.surfaceVariant,
    color: colors.textSecondary,
  },
  uploadContainer: {
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    borderStyle: 'dashed',
    alignItems: 'center',
    backgroundColor: colors.surfaceVariant,
  },
  uploadText: {
    color: colors.textMuted,
    marginBottom: 12,
    fontSize: 14,
  },
  uploadButton: {
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  uploadButtonText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '500',
  },
  hotspotContainer: {
    padding: 20,
    backgroundColor: colors.surfaceVariant,
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hotspotText: {
    marginBottom: 12,
    color: colors.textMuted,
    fontSize: 14,
  },
  hotspotButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hotspotButtonText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  footer: {
    backgroundColor: colors.surface,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  submitButton: {
    backgroundColor: colors.primary,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: {
    opacity: 0.7,
  },
  submitButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  resultContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
    padding: 24,
  },
  resultEmoji: {
    fontSize: 64,
    marginBottom: 16,
  },
  resultTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 24,
  },
  resultScore: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
  },
  resultPercentage: {
    fontSize: 20,
    color: colors.textMuted,
    marginBottom: 32,
  },
  resultButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
  },
  resultButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  resultButtonSecondary: {
    backgroundColor: colors.surface,
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  resultButtonSecondaryText: {
    color: colors.primary,
    fontSize: 16,
    fontWeight: '600',
  },
  // SEB Required Screen Styles
  sebContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  sebCard: {
    backgroundColor: colors.card,
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  sebIcon: {
    fontSize: 48,
    marginBottom: 16,
  },
  sebTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 12,
    textAlign: 'center',
  },
  sebDescription: {
    fontSize: 14,
    color: colors.textMuted,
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
    color: colors.textSecondary,
    marginBottom: 8,
  },
  sebLinkBox: {
    backgroundColor: colors.surfaceVariant,
    borderRadius: 8,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sebLinkText: {
    fontSize: 13,
    color: colors.text,
    fontFamily: 'monospace',
  },
  sebButton: {
    backgroundColor: colors.primary,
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
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  sebButtonSecondary: {
    backgroundColor: colors.surfaceVariant,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sebButtonSecondaryText: {
    color: colors.textSecondary,
    fontSize: 16,
    fontWeight: '600',
  },
  sebBackButton: {
    paddingVertical: 12,
  },
  sebBackButtonText: {
    color: colors.textMuted,
    fontSize: 14,
  },
});
