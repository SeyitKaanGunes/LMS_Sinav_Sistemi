import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import { api } from '@/lib/api';

interface SessionDetail {
    id: string;
    title: string;
    description?: string;
    roomId: string;
    startTime: string;
    endTime?: string;
    status: string;
    host: {
        id: string;
        name: string;
    };
    course?: {
        id: string;
        title: string;
    };
    participants: Array<{
        id: string;
        joinedAt?: string;
        user: {
            id: string;
            name: string;
        };
    }>;
}

export default function LiveSessionDetailScreen() {
    const params = useLocalSearchParams();
    const router = useRouter();
    const sessionId = params.id as string;

    const [session, setSession] = useState<SessionDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [showWebView, setShowWebView] = useState(false);
    const [joinUrl, setJoinUrl] = useState('');

    useEffect(() => {
        loadSession();
    }, [sessionId]);

    const loadSession = async () => {
        try {
            const response = await api.get<{ session: SessionDetail }>(
                `/live-sessions/${sessionId}`
            );
            setSession(response.session);
        } catch (error) {
            Alert.alert('Error', 'Failed to load session');
        } finally {
            setLoading(false);
        }
    };

    const handleJoin = async () => {
        try {
            const response = await api.post<{ joinUrl: string }>(
                `/live-sessions/${sessionId}/join`,
                {}
            );
            setJoinUrl(response.joinUrl);
            setShowWebView(true);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to join session');
        }
    };

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
            </View>
        );
    }

    if (!session) {
        return (
            <View style={styles.loadingContainer}>
                <Text>Session not found</Text>
            </View>
        );
    }

    if (showWebView && joinUrl) {
        return (
            <View style={styles.webViewContainer}>
                <View style={styles.webViewHeader}>
                    <TouchableOpacity
                        onPress={() => setShowWebView(false)}
                        style={styles.closeButton}
                    >
                        <Text style={styles.closeButtonText}>✕ Close</Text>
                    </TouchableOpacity>
                    <Text style={styles.webViewTitle}>{session.title}</Text>
                </View>
                <WebView
                    source={{ uri: joinUrl }}
                    style={styles.webView}
                    javaScriptEnabled
                    domStorageEnabled
                    mediaPlaybackRequiresUserAction={false}
                    allowsInlineMediaPlayback
                />
            </View>
        );
    }

    return (
        <ScrollView style={styles.container}>
            <View style={styles.card}>
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.title}>{session.title}</Text>
                    <View
                        style={[
                            styles.statusBadge,
                            {
                                backgroundColor:
                                    session.status === 'LIVE'
                                        ? '#dcfce7'
                                        : session.status === 'SCHEDULED'
                                            ? '#dbeafe'
                                            : '#f3f4f6',
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.statusText,
                                {
                                    color:
                                        session.status === 'LIVE'
                                            ? '#22c55e'
                                            : session.status === 'SCHEDULED'
                                                ? '#3b82f6'
                                                : '#9ca3af',
                                },
                            ]}
                        >
                            {session.status}
                        </Text>
                    </View>
                </View>

                {/* Description */}
                {session.description && (
                    <Text style={styles.description}>{session.description}</Text>
                )}

                {/* Info */}
                <View style={styles.infoSection}>
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Host:</Text>
                        <Text style={styles.infoValue}>{session.host.name}</Text>
                    </View>
                    {session.course && (
                        <View style={styles.infoRow}>
                            <Text style={styles.infoLabel}>Course:</Text>
                            <Text style={styles.infoValue}>{session.course.title}</Text>
                        </View>
                    )}
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Start Time:</Text>
                        <Text style={styles.infoValue}>
                            {new Date(session.startTime).toLocaleString('tr-TR')}
                        </Text>
                    </View>
                </View>

                {/* Join Button */}
                {(session.status === 'LIVE' || session.status === 'SCHEDULED') && (
                    <TouchableOpacity
                        style={[
                            styles.joinButton,
                            { backgroundColor: session.status === 'LIVE' ? '#22c55e' : '#3b82f6' },
                        ]}
                        onPress={handleJoin}
                    >
                        <Text style={styles.joinButtonText}>
                            {session.status === 'LIVE' ? 'Join Session' : 'Join Scheduled Session'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            {/* Participants */}
            <View style={styles.card}>
                <Text style={styles.sectionTitle}>
                    Participants ({session.participants.length})
                </Text>
                {session.participants.length === 0 ? (
                    <Text style={styles.emptyText}>No participants yet</Text>
                ) : (
                    session.participants.map((participant) => (
                        <View key={participant.id} style={styles.participantItem}>
                            <View>
                                <Text style={styles.participantName}>{participant.user.name}</Text>
                                {participant.joinedAt && (
                                    <Text style={styles.participantTime}>
                                        Joined: {new Date(participant.joinedAt).toLocaleTimeString()}
                                    </Text>
                                )}
                            </View>
                            <Text style={styles.activeStatus}>Active</Text>
                        </View>
                    ))
                )}
            </View>
        </ScrollView>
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
    card: {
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
    header: {
        marginBottom: 16,
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 8,
    },
    statusBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    statusText: {
        fontSize: 14,
        fontWeight: '600',
    },
    description: {
        fontSize: 16,
        color: '#6b7280',
        marginBottom: 16,
    },
    infoSection: {
        marginBottom: 16,
    },
    infoRow: {
        flexDirection: 'row',
        marginBottom: 8,
    },
    infoLabel: {
        fontSize: 14,
        color: '#9ca3af',
        width: 100,
    },
    infoValue: {
        fontSize: 14,
        color: '#111827',
        fontWeight: '600',
        flex: 1,
    },
    joinButton: {
        paddingVertical: 14,
        borderRadius: 8,
        alignItems: 'center',
    },
    joinButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 12,
    },
    emptyText: {
        fontSize: 14,
        color: '#9ca3af',
        textAlign: 'center',
        paddingVertical: 12,
    },
    participantItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f3f4f6',
    },
    participantName: {
        fontSize: 16,
        fontWeight: '600',
        color: '#111827',
    },
    participantTime: {
        fontSize: 12,
        color: '#9ca3af',
        marginTop: 2,
    },
    activeStatus: {
        fontSize: 14,
        color: '#22c55e',
        fontWeight: '600',
    },
    webViewContainer: {
        flex: 1,
    },
    webViewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#3b82f6',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    closeButton: {
        padding: 4,
    },
    closeButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    webViewTitle: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
        marginLeft: 12,
        flex: 1,
    },
    webView: {
        flex: 1,
    },
});
