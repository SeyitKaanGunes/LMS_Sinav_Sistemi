import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

export default function QuizzesScreen() {
  const router = useRouter();
  const { t, locale } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadAttempts();
  }, []);

  const loadAttempts = async () => {
    try {
      const { attempts } = await api.getMyAttempts();
      setAttempts(attempts);
    } catch (error) {
      console.error('Failed to load attempts:', error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadAttempts();
    setRefreshing(false);
  }, []);

  const formatDate = (dateStr: string) => {
    const localeMap = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
    return new Date(dateStr).toLocaleDateString(localeMap[locale] || 'en-US');
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={attempts}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t('noAttempts')}</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            activeOpacity={0.85}
            accessibilityRole="button"
            onPress={() => {
              if (item.submittedAt) {
                router.push(`/attempt/${item.id}`);
                return;
              }
              if (item.quizId) {
                router.push(`/quiz/${item.quizId}`);
              }
            }}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{item.quizTitle}</Text>
              {item.submittedAt ? (
                <View style={[
                  styles.badge,
                  parseFloat(item.percentage) >= 70 ? styles.badgeSuccess : styles.badgeDanger
                ]}>
                  <Text style={styles.badgeText}>%{item.percentage}</Text>
                </View>
              ) : (
                <View style={[styles.badge, styles.badgeWarning]}>
                  <Text style={styles.badgeText}>{t('inProgress')}</Text>
                </View>
              )}
            </View>
            <Text style={styles.cardSubtitle}>{item.courseTitle}</Text>
            <View style={styles.cardMeta}>
              <Text style={styles.metaText}>
                {t('points')}: {item.scoreTotal || 0} / {item.maxScore}
              </Text>
              <Text style={styles.metaText}>•</Text>
              <Text style={styles.metaText}>
                {formatDate(item.startedAt)}
              </Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </View>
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
    backgroundColor: colors.background,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  empty: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 16,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  cardSubtitle: {
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 8,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    color: colors.textMuted,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeSuccess: {
    backgroundColor: '#dcfce7',
  },
  badgeDanger: {
    backgroundColor: '#fee2e2',
  },
  badgeWarning: {
    backgroundColor: '#fef3c7',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
});
