import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
  Alert,
  SectionList,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

export default function CoursesScreen() {
  const router = useRouter();
  const { t } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [enrolledCourses, setEnrolledCourses] = useState<any[]>([]);
  const [availableCourses, setAvailableCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [enrollingId, setEnrollingId] = useState<string | null>(null);

  useEffect(() => {
    loadCourses();
  }, []);

  const loadCourses = async () => {
    try {
      const { courses } = await api.getCourses();
      setEnrolledCourses(courses);

      try {
        const { courses: available } = await api.getAvailableCourses();
        setAvailableCourses(available);
      } catch (e) {
        // May fail for non-students
        setAvailableCourses([]);
      }
    } catch (error) {
      console.error('Failed to load courses:', error);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadCourses();
    setRefreshing(false);
  }, []);

  const handleEnroll = async (courseId: string) => {
    setEnrollingId(courseId);
    try {
      await api.enrollCourse(courseId);
      Alert.alert(t('enrollSuccess'));
      loadCourses();
    } catch (error: any) {
      Alert.alert(t('error'), error.message || 'Failed to enroll');
    } finally {
      setEnrollingId(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const sections = [
    {
      title: t('enrolledCourses'),
      data: enrolledCourses,
      type: 'enrolled',
    },
    ...(availableCourses.length > 0
      ? [
          {
            title: t('availableCourses'),
            data: availableCourses,
            type: 'available',
          },
        ]
      : []),
  ];

  return (
    <View style={styles.container}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle}>{section.title}</Text>
        )}
        renderSectionFooter={({ section }) => {
          if (section.data.length === 0) {
            return (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>
                  {section.type === 'enrolled' ? t('noCourses') : t('noAvailableCourses')}
                </Text>
              </View>
            );
          }
          return null;
        }}
        renderItem={({ item, section }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => {
              if (section.type === 'enrolled') {
                router.push(`/course/${item.id}`);
              }
            }}
            disabled={section.type === 'available'}
          >
            <View style={styles.cardContent}>
              <Text style={styles.cardTitle}>{item.title}</Text>
              {item.description && (
                <Text style={styles.cardDesc} numberOfLines={2}>
                  {item.description.replace(/<[^>]*>/g, '')}
                </Text>
              )}
              <View style={styles.cardMeta}>
                <Text style={styles.metaText}>
                  {item._count?.modules || 0} {t('modules')}
                </Text>
                <Text style={styles.metaText}>•</Text>
                <Text style={styles.metaText}>
                  {item.owner?.name || t('instructor')}
                </Text>
              </View>
            </View>

            {section.type === 'available' && (
              <TouchableOpacity
                style={[
                  styles.enrollButton,
                  enrollingId === item.id && styles.enrollButtonDisabled,
                ]}
                onPress={() => handleEnroll(item.id)}
                disabled={enrollingId === item.id}
              >
                {enrollingId === item.id ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={styles.enrollButtonText}>{t('enroll')}</Text>
                )}
              </TouchableOpacity>
            )}

            {section.type === 'enrolled' && (
              <Text style={styles.arrow}>→</Text>
            )}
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
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
    marginTop: 16,
    marginBottom: 12,
  },
  empty: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 14,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 13,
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
  arrow: {
    fontSize: 18,
    color: colors.textMuted,
    marginLeft: 12,
  },
  enrollButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 12,
  },
  enrollButtonDisabled: {
    backgroundColor: colors.primaryLight,
  },
  enrollButtonText: {
    color: colors.onPrimary,
    fontWeight: '600',
    fontSize: 14,
  },
});
