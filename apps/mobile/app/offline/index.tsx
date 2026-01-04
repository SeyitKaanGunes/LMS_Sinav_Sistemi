import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { getOfflineCourses, getOfflineQuizzes, removeOfflineCourse, removeOfflineQuiz, getStorageSize, type OfflineCourse, type OfflineQuiz } from '@/lib/storage';
import { isOnline } from '@/lib/sync';

export default function OfflineScreen() {
    const router = useRouter();
    const [courses, setCourses] = useState<OfflineCourse[]>([]);
    const [quizzes, setQuizzes] = useState<OfflineQuiz[]>([]);
    const [loading, setLoading] = useState(true);
    const [storageInfo, setStorageInfo] = useState({ keys: 0, estimatedSize: '0 B' });
    const [online, setOnline] = useState(true);

    useEffect(() => {
        loadOfflineContent();
        checkOnlineStatus();
    }, []);

    const loadOfflineContent = async () => {
        try {
            setLoading(true);
            const [offlineCourses, offlineQuizzes, storage] = await Promise.all([
                getOfflineCourses(),
                getOfflineQuizzes(),
                getStorageSize(),
            ]);

            setCourses(offlineCourses);
            setQuizzes(offlineQuizzes);
            setStorageInfo(storage);
        } catch (error) {
            console.error('Failed to load offline content:', error);
        } finally {
            setLoading(false);
        }
    };

    const checkOnlineStatus = () => {
        setOnline(isOnline());
    };

    const handleRemoveCourse = async (courseId: string) => {
        Alert.alert(
            'Remove Offline Content',
            'Are you sure you want to remove this course from offline storage?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await removeOfflineCourse(courseId);
                        if (success) {
                            loadOfflineContent();
                        } else {
                            Alert.alert('Error', 'Failed to remove course');
                        }
                    },
                },
            ]
        );
    };

    const handleRemoveQuiz = async (quizId: string) => {
        Alert.alert(
            'Remove Offline Content',
            'Are you sure you want to remove this quiz from offline storage?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        const success = await removeOfflineQuiz(quizId);
                        if (success) {
                            loadOfflineContent();
                        } else {
                            Alert.alert('Error', 'Failed to remove quiz');
                        }
                    },
                },
            ]
        );
    };

    const renderCourse = ({ item }: { item: OfflineCourse }) => (
        <View style={styles.card}>
            <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <TouchableOpacity
                    onPress={() => handleRemoveCourse(item.id)}
                    style={styles.removeButton}
                >
                    <Text style={styles.removeText}>🗑️</Text>
                </TouchableOpacity>
            </View>
            {item.description && (
                <Text style={styles.cardDescription} numberOfLines={2}>
                    {item.description}
                </Text>
            )}
            <View style={styles.cardFooter}>
                <Text style={styles.cardMeta}>
                    📦 {item.modules.length} module(s)
                </Text>
                <Text style={styles.cardMeta}>
                    📅 {new Date(item.downloadedAt).toLocaleDateString()}
                </Text>
            </View>
            <TouchableOpacity
                style={styles.viewButton}
                onPress={() => router.push(`/courses/${item.id}`)}
            >
                <Text style={styles.viewButtonText}>View Offline</Text>
            </TouchableOpacity>
        </View>
    );

    const renderQuiz = ({ item }: { item: OfflineQuiz }) => (
        <View style={styles.card}>
            <View style={styles.cardHeader}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <TouchableOpacity
                    onPress={() => handleRemoveQuiz(item.id)}
                    style={styles.removeButton}
                >
                    <Text style={styles.removeText}>🗑️</Text>
                </TouchableOpacity>
            </View>
            <View style={styles.cardFooter}>
                <Text style={styles.cardMeta}>
                    📝 {item.questions.length} question(s)
                </Text>
                <Text style={styles.cardMeta}>
                    📅 {new Date(item.downloadedAt).toLocaleDateString()}
                </Text>
            </View>
            <TouchableOpacity
                style={styles.viewButton}
                onPress={() => router.push(`/quiz/${item.id}`)}
            >
                <Text style={styles.viewButtonText}>Take Offline</Text>
            </TouchableOpacity>
        </View>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={styles.loadingText}>Loading offline content...</Text>
            </View>
        );
    }

    const totalItems = courses.length + quizzes.length;

    return (
        <View style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Offline Content</Text>
                <View style={styles.statusBadge}>
                    <View style={[styles.statusDot, { backgroundColor: online ? '#22c55e' : '#ef4444' }]} />
                    <Text style={styles.statusText}>{online ? 'Online' : 'Offline'}</Text>
                </View>
            </View>

            {/* Storage Info */}
            <View style={styles.storageCard}>
                <Text style={styles.storageTitle}>Storage Usage</Text>
                <View style={styles.storageRow}>
                    <Text style={styles.storageLabel}>Total Items:</Text>
                    <Text style={styles.storageValue}>{totalItems}</Text>
                </View>
                <View style={styles.storageRow}>
                    <Text style={styles.storageLabel}>Storage Keys:</Text>
                    <Text style={styles.storageValue}>{storageInfo.keys}</Text>
                </View>
                <View style={styles.storageRow}>
                    <Text style={styles.storageLabel}>Estimated Size:</Text>
                    <Text style={styles.storageValue}>{storageInfo.estimatedSize}</Text>
                </View>
            </View>

            {/* Content Sections */}
            {totalItems === 0 ? (
                <View style={styles.emptyContainer}>
                    <Text style={styles.emptyIcon}>📦</Text>
                    <Text style={styles.emptyTitle}>No Offline Content</Text>
                    <Text style={styles.emptyText}>
                        Download courses and quizzes to access them offline
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={[...courses, ...quizzes]}
                    renderItem={({ item }) => {
                        if ('modules' in item) {
                            return renderCourse({ item: item as OfflineCourse });
                        } else {
                            return renderQuiz({ item: item as OfflineQuiz });
                        }
                    }}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.listContent}
                    ListHeaderComponent={
                        <Text style={styles.sectionTitle}>
                            {courses.length} Course(s) · {quizzes.length} Quiz(zes)
                        </Text>
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f9fafb',
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingText: {
        marginTop: 12,
        color: '#6b7280',
    },
    header: {
        backgroundColor: '#fff',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#e5e7eb',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#111827',
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    statusText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#374151',
    },
    storageCard: {
        backgroundColor: '#fff',
        margin: 16,
        padding: 16,
        borderRadius: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    storageTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#111827',
        marginBottom: 12,
    },
    storageRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    storageLabel: {
        fontSize: 14,
        color: '#6b7280',
    },
    storageValue: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    listContent: {
        padding: 16,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#6b7280',
        marginBottom: 12,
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
        elevation: 3,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 8,
    },
    cardTitle: {
        flex: 1,
        fontSize: 16,
        fontWeight: '600',
        color: '#111827',
    },
    removeButton: {
        padding: 4,
    },
    removeText: {
        fontSize: 20,
    },
    cardDescription: {
        fontSize: 14,
        color: '#6b7280',
        marginBottom: 12,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    cardMeta: {
        fontSize: 12,
        color: '#9ca3af',
    },
    viewButton: {
        backgroundColor: '#3b82f6',
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        alignItems: 'center',
    },
    viewButtonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    emptyIcon: {
        fontSize: 64,
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#111827',
        marginBottom: 8,
    },
    emptyText: {
        fontSize: 14,
        color: '#6b7280',
        textAlign: 'center',
    },
});
