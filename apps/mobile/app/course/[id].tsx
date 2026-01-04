import { useEffect, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter, Stack } from 'expo-router';
import { api } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';

export default function CourseDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { t } = useLocale();
  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [progressData, setProgressData] = useState<{ completed: number; total: number } | null>(null);

  useEffect(() => {
    loadCourse();
  }, [id]);

  useEffect(() => {
    if (course) {
      loadProgress();
    }
  }, [course]);

  const loadCourse = async () => {
    try {
      const { course } = await api.getCourse(id as string);
      setCourse(course);
    } catch (error) {
      console.error('Failed to load course:', error);
      router.back();
    } finally {
      setLoading(false);
    }
  };

  const loadProgress = async () => {
    try {
      const { progress } = await api.getCourseProgress(id as string);
      const total = course?.modules?.reduce((sum: number, m: any) => sum + (m.contents?.length || 0), 0) || 0;
      const completed = progress?.filter((p: any) => p.completed)?.length || 0;
      setProgressData({ completed, total });
    } catch (error) {
      // Progress not available
    }
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color="#2563eb" />
      </View>
    );
  }

  if (!course) return null;

  return (
    <>
      <Stack.Screen options={{ title: course.title }} />
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>{course.title}</Text>
          {course.description && (
            <Text style={styles.description}>{course.description.replace(/<[^>]*>/g, '')}</Text>
          )}
          <Text style={styles.instructor}>
            {t('instructor')}: {course.owner?.name}
          </Text>
          {/* Progress Bar */}
          {progressData && progressData.total > 0 && (
            <View style={styles.progressContainer}>
              <View style={styles.progressHeader}>
                <Text style={styles.progressLabel}>{t('progress')}</Text>
                <Text style={styles.progressText}>
                  {progressData.completed} / {progressData.total} ({Math.round((progressData.completed / progressData.total) * 100)}%)
                </Text>
              </View>
              <View style={styles.progressBar}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${(progressData.completed / progressData.total) * 100}%` },
                  ]}
                />
              </View>
            </View>
          )}
        </View>

        {course.modules?.map((module: any) => (
          <View key={module.id} style={styles.module}>
            <Text style={styles.moduleTitle}>{module.title}</Text>

            {/* Contents */}
            {module.contents?.length > 0 && (
              <View style={styles.items}>
                {module.contents.map((content: any) => (
                  <TouchableOpacity
                    key={content.id}
                    style={styles.item}
                    onPress={() => router.push(`/content/${content.id}?moduleId=${module.id}`)}
                  >
                    <Text style={styles.itemIcon}>
                      {content.type === 'VIDEO' ? '🎬' : '📄'}
                    </Text>
                    <View style={styles.itemContent}>
                      <Text style={styles.itemTitle}>{content.title}</Text>
                      <Text style={styles.itemType}>
                        {content.type === 'VIDEO' ? t('video') : t('pdf')}
                      </Text>
                    </View>
                    <Text style={styles.itemArrow}>→</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}

            {/* Quizzes */}
            {module.quizzes?.length > 0 && (
              <View style={styles.items}>
                {module.quizzes.map((quiz: any) => (
                  <TouchableOpacity
                    key={quiz.id}
                    style={styles.item}
                    onPress={() => router.push(`/quiz/${quiz.id}`)}
                  >
                    <Text style={styles.itemIcon}>📝</Text>
                    <View style={styles.itemContent}>
                      <Text style={styles.itemTitle}>{quiz.title}</Text>
                      <Text style={styles.itemType}>
                        {quiz.durationMinutes} {t('duration')}
                        {quiz.sebRequired && ' • SEB'}
                      </Text>
                    </View>
                    <Text style={styles.itemArrow}>→</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ))}

        {course.modules?.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>{t('noModules')}</Text>
          </View>
        )}
      </ScrollView>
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
  },
  header: {
    backgroundColor: '#fff',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#111827',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 8,
  },
  instructor: {
    fontSize: 12,
    color: '#9ca3af',
  },
  progressContainer: {
    marginTop: 16,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 12,
    color: '#6b7280',
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#111827',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#e5e7eb',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#2563eb',
    borderRadius: 3,
  },
  module: {
    backgroundColor: '#fff',
    marginTop: 16,
    padding: 16,
  },
  moduleTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  items: {
    gap: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    padding: 12,
    borderRadius: 8,
  },
  itemIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  itemContent: {
    flex: 1,
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '500',
    color: '#111827',
  },
  itemType: {
    fontSize: 12,
    color: '#6b7280',
  },
  itemArrow: {
    fontSize: 16,
    color: '#9ca3af',
  },
  empty: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: '#6b7280',
    fontSize: 16,
  },
});
