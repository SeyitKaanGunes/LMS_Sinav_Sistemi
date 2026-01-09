import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';

import { api } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

type Status = 'loading' | 'ready' | 'error';

function stripHtml(input: unknown) {
  if (typeof input !== 'string') return '';
  return input.replace(/<[^>]*>/g, '').trim();
}

function safeToString(value: unknown, maxLen: number = 180) {
  if (value === null || value === undefined) return '-';
  if (typeof value === 'string') return value.length > maxLen ? `${value.slice(0, maxLen)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  try {
    const json = JSON.stringify(value);
    return json.length > maxLen ? `${json.slice(0, maxLen)}…` : json;
  } catch {
    return String(value);
  }
}

function formatChoice(value: unknown, options: unknown) {
  if (!Array.isArray(options)) return safeToString(value);
  if (typeof value === 'number') return String(options[value] ?? value);
  if (Array.isArray(value)) return value.map((idx) => String(options[idx as any] ?? idx)).join(', ');
  return safeToString(value);
}

function formatTrueFalse(value: unknown, t: (k: string) => string) {
  const normalized =
    value === true || value === 'true' || value === 1 || value === '1'
      ? true
      : value === false || value === 'false' || value === 0 || value === '0'
        ? false
        : null;
  if (normalized === null) return safeToString(value);
  return normalized ? t('true') : t('false');
}

function formatAnswer(type: string, value: unknown, options: unknown, t: (k: string) => string) {
  switch (type) {
    case 'SINGLE_CHOICE':
    case 'MULTI_CHOICE':
      return formatChoice(value, options);
    case 'TRUE_FALSE':
      return formatTrueFalse(value, t);
    case 'FILL_BLANK':
    case 'SHORT_ANSWER':
    case 'LONG_ANSWER':
    case 'CALCULATION':
    case 'CODE_EXECUTION':
      return safeToString(value, 260);
    case 'ORDERING':
    case 'MATCHING':
    case 'HOTSPOT':
    case 'FILE_UPLOAD':
    default:
      return safeToString(value, 220);
  }
}

export default function AttemptResultScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, locale } = useLocale();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState<any>(null);
  const [quiz, setQuiz] = useState<any>(null);
  const [answers, setAnswers] = useState<any[] | null>(null);

  const formatDateTime = (dateStr: string) => {
    const localeMap = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
    try {
      return new Date(dateStr).toLocaleString(localeMap[locale] || 'en-US');
    } catch {
      return dateStr;
    }
  };

  const formatDuration = (seconds?: number | null) => {
    if (!seconds && seconds !== 0) return '-';
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const load = useCallback(async () => {
    if (!id) return;
    setStatus('loading');
    setError('');
    try {
      const data = await api.getAttempt(id);
      setAttempt(data.attempt);
      setQuiz(data.quiz);
      setAnswers(data.answers ?? null);
      setStatus('ready');
    } catch (err: any) {
      setError(err.message || t('error'));
      setStatus('error');
    }
  }, [id, t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <>
        <Stack.Screen options={{ title: t('quiz') }} />
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error}</Text>
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.secondaryButton} onPress={load}>
              <Text style={styles.secondaryButtonText}>{t('retry')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryButton} onPress={() => router.back()}>
              <Text style={styles.primaryButtonText}>{t('back')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }

  const submittedAt = attempt?.submittedAt as string | null | undefined;
  const percentage = attempt?.percentage ?? '-';
  const scoreTotal = attempt?.scoreTotal ?? 0;
  const maxScore = attempt?.maxScore ?? 0;

  return (
    <>
      <Stack.Screen options={{ title: quiz?.title || t('quiz') }} />
      <ScrollView style={styles.container} contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backLink}>
          <Text style={styles.backLinkText}>‹ {t('back')}</Text>
        </TouchableOpacity>

        <View style={styles.headerCard}>
          <Text style={styles.quizTitle}>{quiz?.title || t('quiz')}</Text>

          <View style={styles.scoreRow}>
            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>
                {scoreTotal} / {maxScore}
              </Text>
              <Text style={styles.scoreLabel}>{t('points')}</Text>
            </View>
            <View style={styles.scoreBox}>
              <Text style={styles.scoreValue}>%{percentage}</Text>
              <Text style={styles.scoreLabel}>{t('percentage')}</Text>
            </View>
          </View>

          <View style={styles.metaRow}>
            <Text style={styles.metaText}>
              {submittedAt ? formatDateTime(submittedAt) : formatDateTime(attempt?.startedAt)}
            </Text>
            <Text style={styles.metaDot}>•</Text>
            <Text style={styles.metaText}>{formatDuration(attempt?.durationSeconds)}</Text>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            onPress={() => {
              if (quiz?.id) router.push(`/quiz/${quiz.id}`);
            }}
          >
            <Text style={styles.primaryButtonText}>
              {submittedAt ? t('retakeQuiz') : t('continueQuiz')}
            </Text>
          </TouchableOpacity>
        </View>

        {!submittedAt && (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>{t('attemptNotCompleted')}</Text>
          </View>
        )}

        {Array.isArray(answers) && answers.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>{t('questionReview')}</Text>
            {answers.map((a, idx) => {
              const points = a.points ?? 0;
              const scoreAwarded = a.scoreAwarded ?? 0;
              const isCorrect = points > 0 && scoreAwarded >= points;
              const isPartial = points > 0 && scoreAwarded > 0 && scoreAwarded < points;
              const badgeStyle = isCorrect ? styles.badgeSuccess : isPartial ? styles.badgeWarning : styles.badgeDanger;
              const badgeText = isCorrect ? t('correct') : isPartial ? t('partial') : t('incorrect');

              const prompt = stripHtml(a.prompt) || `Soru ${idx + 1}`;
              const userAnswer = formatAnswer(a.type, a.userAnswer, a.options, t);
              const correctAnswer = formatAnswer(a.type, a.correctAnswer, a.options, t);

              return (
                <View key={a.questionId ?? String(idx)} style={styles.questionCard}>
                  <View style={styles.questionHeader}>
                    <Text style={styles.questionNumber}>{idx + 1}</Text>
                    <View style={[styles.badge, badgeStyle]}>
                      <Text style={styles.badgeText}>{badgeText}</Text>
                    </View>
                  </View>

                  <Text style={styles.promptText}>{prompt}</Text>

                  <View style={styles.answerBlock}>
                    <Text style={styles.answerLabel}>{t('yourAnswer')}</Text>
                    <Text style={styles.answerText}>{userAnswer}</Text>
                  </View>

                  <View style={styles.answerBlock}>
                    <Text style={styles.answerLabel}>{t('correctAnswerLabel')}</Text>
                    <Text style={styles.answerText}>{correctAnswer}</Text>
                  </View>

                  <Text style={styles.pointsText}>
                    Puan: {scoreAwarded} / {points}
                  </Text>
                </View>
              );
            })}
          </View>
        )}

        {Array.isArray(answers) && answers.length === 0 && (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>{t('attemptNoAnswers')}</Text>
          </View>
        )}
      </ScrollView>
    </>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: 16,
      paddingBottom: 32,
    },
    centered: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: colors.background,
      padding: 24,
    },
    errorText: {
      color: colors.error,
      textAlign: 'center',
      marginBottom: 16,
    },
    backLink: {
      marginBottom: 10,
      alignSelf: 'flex-start',
      paddingVertical: 6,
      paddingHorizontal: 6,
    },
    backLinkText: {
      color: colors.primary,
      fontWeight: '600',
    },
    headerCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    quizTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 12,
    },
    scoreRow: {
      flexDirection: 'row',
      gap: 12,
    },
    scoreBox: {
      flex: 1,
      backgroundColor: colors.surfaceVariant,
      borderRadius: 12,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    scoreValue: {
      fontSize: 18,
      fontWeight: '800',
      color: colors.text,
    },
    scoreLabel: {
      marginTop: 4,
      fontSize: 12,
      color: colors.textMuted,
    },
    metaRow: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    metaText: {
      fontSize: 12,
      color: colors.textMuted,
    },
    metaDot: {
      color: colors.textMuted,
    },
    actionsRow: {
      flexDirection: 'row',
      gap: 10,
    },
    primaryButton: {
      marginTop: 14,
      backgroundColor: colors.primary,
      borderRadius: 12,
      padding: 14,
      alignItems: 'center',
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontSize: 15,
      fontWeight: '700',
    },
    secondaryButton: {
      marginTop: 14,
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: 14,
      alignItems: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryButtonText: {
      color: colors.primary,
      fontSize: 15,
      fontWeight: '700',
    },
    noticeCard: {
      marginTop: 12,
      padding: 14,
      borderRadius: 12,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    noticeText: {
      color: colors.textMuted,
    },
    section: {
      marginTop: 16,
    },
    sectionTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.text,
      marginBottom: 10,
    },
    questionCard: {
      backgroundColor: colors.surface,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
    },
    questionHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 8,
    },
    questionNumber: {
      color: colors.textMuted,
      fontWeight: '700',
    },
    badge: {
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
    },
    badgeText: {
      fontSize: 12,
      fontWeight: '800',
      color: isDark ? colors.text : '#111827',
    },
    badgeSuccess: {
      backgroundColor: isDark ? 'rgba(34,197,94,0.22)' : '#dcfce7',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(34,197,94,0.35)' : '#bbf7d0',
    },
    badgeWarning: {
      backgroundColor: isDark ? 'rgba(245,158,11,0.22)' : '#fef3c7',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(245,158,11,0.35)' : '#fde68a',
    },
    badgeDanger: {
      backgroundColor: isDark ? 'rgba(239,68,68,0.22)' : '#fee2e2',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(239,68,68,0.35)' : '#fecaca',
    },
    promptText: {
      color: colors.text,
      fontSize: 14,
      fontWeight: '600',
      marginBottom: 10,
    },
    answerBlock: {
      backgroundColor: colors.surfaceVariant,
      borderRadius: 12,
      padding: 10,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 8,
    },
    answerLabel: {
      color: colors.textMuted,
      fontSize: 12,
      marginBottom: 6,
      fontWeight: '600',
    },
    answerText: {
      color: colors.text,
      fontSize: 13,
    },
    pointsText: {
      marginTop: 2,
      color: colors.textMuted,
      fontSize: 12,
      fontWeight: '600',
      textAlign: 'right',
    },
  });
