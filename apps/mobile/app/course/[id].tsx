import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
import { ThemeColors, useTheme } from '@/context/ThemeContext';

export default function CourseDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { t } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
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
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!course) return null;

  return (
    <>
      <Stack.Screen
        options={{
          title: course.title,
          headerStyle: { backgroundColor: colors.surface },
          headerTintColor: colors.text,
          headerTitleStyle: { color: colors.text },
        }}
      />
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
                {module.contents.map((content: any) => {
                  const isVideo = content.type === 'VIDEO';
                  const isScorm = content.type === 'SCORM';
                  const icon = isVideo ? '🎬' : isScorm ? '📦' : '📄';
                  const typeLabel = isVideo ? t('video') : isScorm ? t('scorm') : t('pdf');

                  const handlePress = () => {
                    if (isScorm) {
                      const packageId = content.scormPackageId;
                      if (!packageId) {
                        Alert.alert('SCORM', 'SCORM paketi bulunamadı.');
                        return;
                      }
                      router.push(`/scorm/${packageId}`);
                      return;
                    }

                    router.push(`/content/${content.id}?moduleId=${module.id}`);
                  };

                  return (
                    <TouchableOpacity key={content.id} style={styles.item} onPress={handlePress}>
                      <Text style={styles.itemIcon}>{icon}</Text>
                      <View style={styles.itemContent}>
                        <Text style={styles.itemTitle}>{content.title}</Text>
                        <Text style={styles.itemType}>{typeLabel}</Text>
                      </View>
                      <Text style={styles.itemArrow}>→</Text>
                    </TouchableOpacity>
                  );
                })}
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

            {/* H5P */}
            {module.h5pContents?.length > 0 && (
              <View style={styles.items}>
                {module.h5pContents.map((h5p: any) => (
                  <TouchableOpacity
                    key={h5p.id}
                    style={styles.item}
                    onPress={() => router.push(`/h5p/${h5p.id}`)}
                  >
                    <Text style={styles.itemIcon}>🧩</Text>
                    <View style={styles.itemContent}>
                      <Text style={styles.itemTitle}>{h5p.title}</Text>
                      <Text style={styles.itemType}>
                        H5P • {h5p.libraryName} {h5p.majorVersion}.{h5p.minorVersion}
                      </Text>
                    </View>
                    <Text style={styles.itemArrow}></Text>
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
  header: {
    backgroundColor: colors.surface,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 20,
    fontWeight: 'bold',
    color: colors.text,
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: colors.textMuted,
    marginBottom: 8,
  },
  instructor: {
    fontSize: 12,
    color: colors.textMuted,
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
    color: colors.textMuted,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.text,
  },
  progressBar: {
    height: 6,
    backgroundColor: colors.divider,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  module: {
    backgroundColor: colors.card,
    marginTop: 16,
    padding: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  moduleTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 12,
  },
  items: {
    gap: 8,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceVariant,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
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
    color: colors.text,
  },
  itemType: {
    fontSize: 12,
    color: colors.textMuted,
  },
  itemArrow: {
    fontSize: 16,
    color: colors.textMuted,
  },
  empty: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: colors.textMuted,
    fontSize: 16,
  },
});
