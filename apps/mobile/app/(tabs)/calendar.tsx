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
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

interface CalendarEvent {
    id: string;
    title: string;
    type: 'quiz' | 'liveSession';
    date: string;
    courseTitle: string;
}

interface DayEvents {
    [key: string]: CalendarEvent[];
}

export default function CalendarScreen() {
    const { t, locale } = useLocale();
    const { colors } = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [currentMonth, setCurrentMonth] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState<string | null>(null);
    const [events, setEvents] = useState<DayEvents>({});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        loadEvents();
    }, []);

    const loadEvents = async () => {
        try {
            const eventMap: DayEvents = {};

            // Load courses and find quizzes with deadlines
            const { courses } = await api.getCourses();

            for (const course of courses) {
                try {
                    const { course: courseDetail } = await api.getCourse(course.id);
                    if (courseDetail?.modules) {
                        for (const module of courseDetail.modules) {
                            if (module.contents) {
                                for (const content of module.contents) {
                                    if (content.quiz && content.quiz.deadline) {
                                        const dateKey = content.quiz.deadline.split('T')[0];
                                        if (!eventMap[dateKey]) eventMap[dateKey] = [];
                                        eventMap[dateKey].push({
                                            id: content.quiz.id,
                                            title: content.quiz.title,
                                            type: 'quiz',
                                            date: content.quiz.deadline,
                                            courseTitle: course.title,
                                        });
                                    }
                                }
                            }
                        }
                    }
                } catch (e) {
                    // Ignore individual course errors
                }
            }

            setEvents(eventMap);
        } catch (error) {
            console.error('Failed to load calendar events:', error);
        } finally {
            setLoading(false);
        }
    };

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await loadEvents();
        setRefreshing(false);
    }, []);

    const getDaysInMonth = (date: Date) => {
        const year = date.getFullYear();
        const month = date.getMonth();
        const firstDay = new Date(year, month, 1);
        const lastDay = new Date(year, month + 1, 0);
        const daysInMonth = lastDay.getDate();
        const startingDay = firstDay.getDay();

        return { daysInMonth, startingDay };
    };

    const formatMonthYear = (date: Date) => {
        const localeMap: Record<string, string> = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
        return date.toLocaleDateString(localeMap[locale] || 'en-US', {
            month: 'long',
            year: 'numeric',
        });
    };

    const formatEventDate = (dateStr: string) => {
        const date = new Date(dateStr);
        const localeMap: Record<string, string> = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
        return date.toLocaleTimeString(localeMap[locale] || 'en-US', {
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const goToPreviousMonth = () => {
        setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1));
    };

    const goToNextMonth = () => {
        setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1));
    };

    const getDateKey = (day: number) => {
        const year = currentMonth.getFullYear();
        const month = String(currentMonth.getMonth() + 1).padStart(2, '0');
        const dayStr = String(day).padStart(2, '0');
        return `${year}-${month}-${dayStr}`;
    };

    const isToday = (day: number) => {
        const today = new Date();
        return (
            today.getDate() === day &&
            today.getMonth() === currentMonth.getMonth() &&
            today.getFullYear() === currentMonth.getFullYear()
        );
    };

    const { daysInMonth, startingDay } = getDaysInMonth(currentMonth);
    const weekDays = locale === 'tr'
        ? ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct']
        : locale === 'de'
            ? ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
            : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

    const renderCalendarDays = () => {
        const days = [];

        // Empty cells for days before the first day of the month
        for (let i = 0; i < startingDay; i++) {
            days.push(<View key={`empty-${i}`} style={styles.dayCell} />);
        }

        // Days of the month
        for (let day = 1; day <= daysInMonth; day++) {
            const dateKey = getDateKey(day);
            const hasEvents = events[dateKey] && events[dateKey].length > 0;
            const isSelected = selectedDate === dateKey;

            days.push(
                <TouchableOpacity
                    key={day}
                    style={[
                        styles.dayCell,
                        isToday(day) && styles.todayCell,
                        isSelected && styles.selectedCell,
                    ]}
                    onPress={() => setSelectedDate(dateKey)}
                >
                    <Text style={[
                        styles.dayText,
                        isToday(day) && styles.todayText,
                        isSelected && styles.selectedText,
                    ]}>
                        {day}
                    </Text>
                    {hasEvents && (
                        <View style={[
                            styles.eventDot,
                            isSelected && styles.eventDotSelected,
                        ]} />
                    )}
                </TouchableOpacity>
            );
        }

        return days;
    };

    if (loading) {
        return (
            <View style={styles.centered}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    const selectedEvents = selectedDate ? events[selectedDate] || [] : [];

    return (
        <ScrollView
            style={styles.container}
            refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
            }
        >
            {/* Month Navigation */}
            <View style={styles.monthNav}>
                <TouchableOpacity onPress={goToPreviousMonth} style={styles.navButton}>
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.monthTitle}>{formatMonthYear(currentMonth)}</Text>
                <TouchableOpacity onPress={goToNextMonth} style={styles.navButton}>
                    <Ionicons name="chevron-forward" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Week Days Header */}
            <View style={styles.weekDaysRow}>
                {weekDays.map((day) => (
                    <Text key={day} style={styles.weekDayText}>{day}</Text>
                ))}
            </View>

            {/* Calendar Grid */}
            <View style={styles.calendarGrid}>
                {renderCalendarDays()}
            </View>

            {/* Selected Date Events */}
            {selectedDate && (
                <View style={styles.eventsSection}>
                    <Text style={styles.eventsSectionTitle}>
                        {new Date(selectedDate).toLocaleDateString(
                            locale === 'tr' ? 'tr-TR' : locale === 'de' ? 'de-DE' : 'en-US',
                            { weekday: 'long', day: 'numeric', month: 'long' }
                        )}
                    </Text>
                    {selectedEvents.length > 0 ? (
                        selectedEvents.map((event) => (
                            <View key={event.id} style={styles.eventCard}>
                                <View style={[
                                    styles.eventIcon,
                                    { backgroundColor: colors.surfaceVariant }
                                ]}>
                                    <Ionicons
                                        name={event.type === 'quiz' ? 'clipboard' : 'videocam'}
                                        size={20}
                                        color={event.type === 'quiz' ? colors.primary : colors.success}
                                    />
                                </View>
                                <View style={styles.eventInfo}>
                                    <Text style={styles.eventTitle}>{event.title}</Text>
                                    <Text style={styles.eventCourse}>{event.courseTitle}</Text>
                                </View>
                                <Text style={styles.eventTime}>{formatEventDate(event.date)}</Text>
                            </View>
                        ))
                    ) : (
                        <View style={styles.noEvents}>
                            <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
                            <Text style={styles.noEventsText}>{t('noEvents')}</Text>
                        </View>
                    )}
                </View>
            )}
        </ScrollView>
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
    monthNav: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        backgroundColor: colors.surface,
    },
    navButton: {
        padding: 8,
    },
    monthTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
        textTransform: 'capitalize',
    },
    weekDaysRow: {
        flexDirection: 'row',
        backgroundColor: colors.surface,
        paddingHorizontal: 8,
        paddingBottom: 8,
    },
    weekDayText: {
        flex: 1,
        textAlign: 'center',
        fontSize: 13,
        fontWeight: '600',
        color: colors.textMuted,
    },
    calendarGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        backgroundColor: colors.surface,
        paddingHorizontal: 8,
        paddingBottom: 16,
    },
    dayCell: {
        width: '14.28%',
        aspectRatio: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    dayText: {
        fontSize: 15,
        color: colors.text,
    },
    todayCell: {
        backgroundColor: colors.primaryLight,
        borderRadius: 20,
    },
    todayText: {
        color: colors.primary,
        fontWeight: '600',
    },
    selectedCell: {
        backgroundColor: colors.primary,
        borderRadius: 20,
    },
    selectedText: {
        color: colors.onPrimary,
        fontWeight: '600',
    },
    eventDot: {
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.primary,
        marginTop: 2,
    },
    eventDotSelected: {
        backgroundColor: colors.onPrimary,
    },
    eventsSection: {
        padding: 16,
    },
    eventsSectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 12,
        textTransform: 'capitalize',
    },
    eventCard: {
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 16,
        marginBottom: 8,
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    eventIcon: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    eventInfo: {
        flex: 1,
    },
    eventTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: colors.text,
    },
    eventCourse: {
        fontSize: 13,
        color: colors.textMuted,
        marginTop: 2,
    },
    eventTime: {
        fontSize: 13,
        fontWeight: '500',
        color: colors.primary,
    },
    noEvents: {
        backgroundColor: colors.card,
        borderRadius: 12,
        padding: 32,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    noEventsText: {
        fontSize: 14,
        color: colors.textMuted,
        marginTop: 8,
    },
});
