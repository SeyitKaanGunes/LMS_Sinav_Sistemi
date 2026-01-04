import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { api } from '@/lib/api';

interface LiveSession {
    id: string;
    title: string;
    description?: string;
    startTime: string;
    status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED';
    host: {
        id: string;
        name: string;
    };
    course?: {
        id: string;
        title: string;
    };
    _count: {
        participants: number;
    };
}

export default function LiveSessionsScreen() {
    const router = useRouter();
    const [sessions, setSessions] = useState<LiveSession[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useEffect(() => {
        loadSessions();
    }, []);

    const loadSessions = async () => {
        try {
            const response = await api.get<{ sessions: LiveSession[] }>('/live-sessions');
            setSessions(response.sessions);
        } catch (error) {
            console.error('Failed to load sessions:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const onRefresh = () => {
        setRefreshing(true);
        loadSessions();
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'LIVE':
                return '#22c55e';
            case 'SCHEDULED':
                return '#3b82f6';
            case 'ENDED':
                return '#9ca3af';
            default:
                return '#9ca3af';
        }
    };

    const renderSession = ({ item }: { item: LiveSession }) => (
        <TouchableOpacity
            style={styles.sessionCard}
            onPress={() => router.push(`/live-session/${item.id}`)}
        >
            <View style={styles.cardHeader}>
                <View
                    style={[
                        styles.statusBadge,
                        { backgroundColor: getStatusColor(item.status) + '20' },
                    ]}
                >
                    <Text
                        style={[styles.statusText, { color: getStatusColor(item.status) }]}
                    >
                        {item.status}
                    </Text>
                </View>
                {item.status === 'LIVE' && (
                    <View style={styles.liveIndicator}>
                        <View style={styles.liveDot} />
                        <Text style={styles.liveText}>LIVE</Text>
                    </View>
                )}
            </View>

            <Text style={styles.sessionTitle}>{item.title}</Text>
            {item.description && (
                <Text style={styles.sessionDescription} numberOfLines={2}>
                    {item.description}
                </Text>
            )}

            {item.course && (
                <View style={styles.courseTag}>
                    <Text style={styles.courseTagText}>{item.course.title}</Text>
                </View>
            )}

            <View style={styles.sessionInfo}>
                <Text style={styles.infoText}>👤 {item.host.name}</Text>
                <Text style={styles.infoText}>👥 {item._count.participants}</Text>
                <Text style={styles.infoText}>
                    🕐 {new Date(item.startTime).toLocaleString('tr-TR', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                    })}
                </Text>
            </View>

            {(item.status === 'LIVE' || item.status === 'SCHEDULED') && (
                <TouchableOpacity
                    style={[
                        styles.joinButton,
                        { backgroundColor: item.status === 'LIVE' ? '#22c55e' : '#3b82f6' },
                    ]}
                    onPress={() => router.push(`/live-session/${item.id}`)}
                >
                    <Text style={styles.joinButtonText}>
                        {item.status === 'LIVE' ? 'Join Now' : 'View Details'}
                    </Text>
                </TouchableOpacity>
            )}
        </TouchableOpacity>
    );

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={styles.loadingText}>Loading sessions...</Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Live Sessions</Text>
            </View>

            <FlatList
                data={sessions}
                renderItem={renderSession}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
                }
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <Text style={styles.emptyText}>No live sessions available</Text>
                    </View>
                }
            />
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
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#111827',
    },
    listContent: {
        padding: 16,
    },
    sessionCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    statusText: {
        fontSize: 12,
        fontWeight: '600',
    },
    liveIndicator: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    liveDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: '#22c55e',
        marginRight: 4,
    },
    liveText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#22c55e',
    },
    sessionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#111827',
        marginBottom: 8,
    },
    sessionDescription: {
        fontSize: 14,
        color: '#6b7280',
        marginBottom: 12,
    },
    courseTag: {
        alignSelf: 'flex-start',
        backgroundColor: '#ede9fe',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
        marginBottom: 12,
    },
    courseTagText: {
        fontSize: 12,
        color: '#7c3aed',
        fontWeight: '600',
    },
    sessionInfo: {
        marginBottom: 12,
    },
    infoText: {
        fontSize: 14,
        color: '#6b7280',
        marginBottom: 4,
    },
    joinButton: {
        paddingVertical: 12,
        borderRadius: 8,
        alignItems: 'center',
    },
    joinButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    emptyContainer: {
        padding: 32,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 16,
        color: '#9ca3af',
    },
});
