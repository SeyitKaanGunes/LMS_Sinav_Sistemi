import { useEffect, useState, useCallback } from 'react';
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

export default function CoursesScreen() {
  const router = useRouter();
  const { t } = useLocale();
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
        <ActivityIndicator size="large" color="#2563eb" />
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
                  <ActivityIndicator size="small" color="#fff" />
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

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  list: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginTop: 16,
    marginBottom: 12,
  },
  empty: {
    padding: 24,
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 12,
  },
  emptyText: {
    color: '#6b7280',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardContent: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  cardDesc: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 8,
  },
  cardMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontSize: 12,
    color: '#9ca3af',
  },
  arrow: {
    fontSize: 18,
    color: '#9ca3af',
    marginLeft: 12,
  },
  enrollButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    marginLeft: 12,
  },
  enrollButtonDisabled: {
    backgroundColor: '#93c5fd',
  },
  enrollButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
});
