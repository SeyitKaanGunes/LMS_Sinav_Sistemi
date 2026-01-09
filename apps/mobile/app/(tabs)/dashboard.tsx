import { useEffect, useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    ScrollView,
    StyleSheet,
    RefreshControl,
    ActivityIndicator,
    TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

interface Stats {
    totalCourses: number;
    completedQuizzes: number;
    averageScore: number;
}

interface UpcomingQuiz {
    id: string;
    title: string;
    courseTitle: string;
    dueDate: string;
}

export default function DashboardScreen() {
    const router = useRouter();
    const { user } = useAuth();
    const { t, locale } = useLocale();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [stats, setStats] = useState<Stats>({ totalCourses: 0, completedQuizzes: 0, averageScore: 0 });
    const [upcomingQuizzes, setUpcomingQuizzes] = useState<UpcomingQuiz[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        loadDashboardData();
    }, []);

    const loadDashboardData = async () => {
        try {
            // Load courses to get stats
            const { courses } = await api.getCourses();

            // Load attempts to calculate quiz stats
            const { attempts } = await api.getMyAttempts();
            const completedAttempts = attempts.filter((a: any) => a.submittedAt);
            const avgScore = completedAttempts.length > 0
                ? completedAttempts.reduce((sum: number, a: any) => sum + (parseFloat(a.percentage) || 0), 0) / completedAttempts.length
                : 0;

            setStats({
                totalCourses: courses.length,
                completedQuizzes: completedAttempts.length,
                averageScore: Math.round(avgScore),
            });

            // Find upcoming quizzes from courses
            const upcoming: UpcomingQuiz[] = [];
            for (const course of courses.slice(0, 3)) {
                try {
                    const { course: courseDetail } = await api.getCourse(course.id);
                    if (courseDetail?.modules) {
                        for (const module of courseDetail.modules) {
                            if (module.contents) {
                                for (const content of module.contents) {
                                    if (content.quiz && content.quiz.deadline) {
                                        const deadline = new Date(content.quiz.deadline);
                                        if (deadline > new Date()) {
                                            upcoming.push({
                                                id: content.quiz.id,
                                                title: content.quiz.title,
                                                courseTitle: course.title,
                                                dueDate: content.quiz.deadline,
                                            });
                                        }
                                    }
                                }
                            }
                        }
                    }
                } catch (e) {
                    // Ignore individual course errors
                }
            }

            // Sort by due date and take first 5
            upcoming.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
            setUpcomingQuizzes(upcoming.slice(0, 5));
        } catch (error) {
            console.error('Failed to load dashboard data:', error);
        } finally {
            setLoading(false);
        }
    };

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await loadDashboardData();
        setRefreshing(false);
    }, []);

    const formatDueDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diffDays = Math.ceil((date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays === 0) return t('today');
        if (diffDays === 1) return t('tomorrow');
        if (diffDays <= 7) return t('thisWeek');

        const localeMap: Record<string, string> = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
        return date.toLocaleDateString(localeMap[locale] || 'en-US', {
            day: 'numeric',
            month: 'short'
        });
    };

    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <ScrollView
            style={styles.container}
            contentContainerStyle={styles.content}
            refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
        >
            {/* Welcome Section */}
            <View style={styles.welcomeSection}>
                <Text style={styles.welcomeText}>{t('welcome')}, {user?.name?.split(' ')[0]}! 👋</Text>
            </View>

            {/* Stats Cards */}
            <View style={styles.statsContainer}>
                <View style={styles.statCard}>
                    <Ionicons name="book" size={24} color={colors.primary} />
                    <Text style={styles.statValue}>{stats.totalCourses}</Text>
                    <Text style={styles.statLabel}>{t('totalCourses')}</Text>
                </View>
                <View style={styles.statCard}>
                    <Ionicons name="checkmark-circle" size={24} color={colors.success} />
                    <Text style={styles.statValue}>{stats.completedQuizzes}</Text>
                    <Text style={styles.statLabel}>{t('completedQuizzes')}</Text>
                </View>
                <View style={styles.statCard}>
                    <Ionicons name="trophy" size={24} color={colors.warning} />
                    <Text style={styles.statValue}>%{stats.averageScore}</Text>
                    <Text style={styles.statLabel}>{t('averageScore')}</Text>
                </View>
            </View>

            {/* Upcoming Quizzes */}
            <View style={styles.section}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>{t('upcomingQuizzes')}</Text>
                    <TouchableOpacity onPress={() => router.push('/(tabs)/quizzes')}>
                        <Text style={styles.viewAllText}>{t('viewAll')}</Text>
                    </TouchableOpacity>
                </View>
                {upcomingQuizzes.length > 0 ? (
                    upcomingQuizzes.map((quiz) => (
                        <View key={quiz.id} style={styles.quizCard}>
                            <View style={styles.quizInfo}>
                                <Text style={styles.quizTitle}>{quiz.title}</Text>
                                <Text style={styles.quizCourse}>{quiz.courseTitle}</Text>
                            </View>
                            <View style={styles.quizDue}>
                                <Text style={styles.dueLabel}>{t('dueDate')}</Text>
                                <Text style={styles.dueValue}>{formatDueDate(quiz.dueDate)}</Text>
                            </View>
                        </View>
                    ))
                ) : (
                    <View style={styles.emptyState}>
                        <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
                        <Text style={styles.emptyText}>{t('noUpcomingQuizzes')}</Text>
                    </View>
                )}
            </View>

            {/* Quick Actions */}
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>{t('courses')}</Text>
                <TouchableOpacity
                    style={styles.actionButton}
                    onPress={() => router.push('/(tabs)')}
                >
                    <Ionicons name="book-outline" size={20} color="#fff" />
                    <Text style={styles.actionButtonText}>{t('courses')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.actionButton, styles.actionButtonSecondary]}
                    onPress={() => router.push('/h5p')}
                >
                    <Ionicons name="grid-outline" size={20} color="#fff" />
                    <Text style={styles.actionButtonText}>H5P</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.actionButton, styles.actionButtonTertiary]}
                    onPress={() => router.push('/scorm')}
                >
                    <Ionicons name="cube-outline" size={20} color="#fff" />
                    <Text style={styles.actionButtonText}>SCORM</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.actionButton, styles.actionButtonOMR]}
                    onPress={() => router.push('/omr')}
                >
                    <Ionicons name="scan-outline" size={20} color="#fff" />
                    <Text style={styles.actionButtonText}>{t('omrScanner')}</Text>
                </TouchableOpacity>
            </View>
        </ScrollView>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    content: {
        padding: 16,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background,
    },
    welcomeSection: {
        marginBottom: 20,
    },
    welcomeText: {
        fontSize: 24,
        fontWeight: '700',
        color: colors.text,
    },
    statsContainer: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 24,
    },
    statCard: {
        flex: 1,
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.border,
    },
    statValue: {
        fontSize: 24,
        fontWeight: '700',
        color: colors.text,
        marginTop: 8,
    },
    statLabel: {
        fontSize: 11,
        color: colors.textMuted,
        marginTop: 4,
        textAlign: 'center',
    },
    section: {
        marginBottom: 24,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    viewAllText: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '500',
    },
    quizCard: {
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 16,
        marginBottom: 8,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    quizInfo: {
        flex: 1,
    },
    quizTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: colors.text,
    },
    quizCourse: {
        fontSize: 13,
        color: colors.textMuted,
        marginTop: 2,
    },
    quizDue: {
        alignItems: 'flex-end',
    },
    dueLabel: {
        fontSize: 11,
        color: colors.textMuted,
    },
    dueValue: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.warning,
    },
    emptyState: {
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyText: {
        fontSize: 14,
        color: colors.textMuted,
        marginTop: 8,
    },
    actionButton: {
        backgroundColor: colors.primary,
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 10,
    },
    actionButtonSecondary: {
        backgroundColor: colors.success,
    },
    actionButtonTertiary: {
        backgroundColor: colors.warning,
    },
    actionButtonOMR: {
        backgroundColor: '#8B5CF6',
    },
    actionButtonText: {
        color: colors.onPrimary,
        fontSize: 16,
        fontWeight: '600',
    },
});
