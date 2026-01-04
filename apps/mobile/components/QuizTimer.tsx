import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';

interface QuizTimerProps {
    durationMinutes: number;
    onTimeout: () => void;
    onWarning?: (minutesLeft: number) => void;
}

export default function QuizTimer({
    durationMinutes,
    onTimeout,
    onWarning,
}: QuizTimerProps) {
    const [secondsLeft, setSecondsLeft] = useState(durationMinutes * 60);
    const [isPaused, setIsPaused] = useState(false);

    useEffect(() => {
        if (isPaused) return;

        const interval = setInterval(() => {
            setSecondsLeft((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);

                    // Time's up!
                    Alert.alert(
                        'Time Up!',
                        'Your quiz will be automatically submitted.',
                        [{ text: 'OK', onPress: onTimeout }]
                    );

                    return 0;
                }

                // Warnings at 5 minutes and 1 minute
                if (prev === 5 * 60 || prev === 60) {
                    const minutesLeft = Math.floor(prev / 60);
                    onWarning?.(minutesLeft);

                    Alert.alert(
                        '⏰ Time Warning',
                        `${minutesLeft} minute${minutesLeft > 1 ? 's' : ''} remaining!`,
                        [{ text: 'Continue' }]
                    );
                }

                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [isPaused, onTimeout, onWarning]);

    const minutes = Math.floor(secondsLeft / 60);
    const seconds = secondsLeft % 60;

    // Warning states
    const isUrgent = secondsLeft < 60; // Last minute
    const isWarning = secondsLeft < 5 * 60; // Last 5 minutes

    return (
        <View
            style={[
                styles.container,
                isUrgent && styles.urgent,
                isWarning && !isUrgent && styles.warning,
            ]}
        >
            <Text
                style={[
                    styles.timer,
                    isUrgent && styles.urgentText,
                    isWarning && !isUrgent && styles.warningText,
                ]}
            >
                {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
            </Text>
            <Text style={styles.label}>Time Remaining</Text>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        backgroundColor: '#f3f4f6',
        borderRadius: 12,
        padding: 16,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#e5e7eb',
    },
    warning: {
        backgroundColor: '#fef3c7',
        borderColor: '#fbbf24',
    },
    urgent: {
        backgroundColor: '#fee2e2',
        borderColor: '#ef4444',
    },
    timer: {
        fontSize: 32,
        fontWeight: 'bold',
        color: '#1f2937',
        fontVariant: ['tabular-nums'],
    },
    warningText: {
        color: '#f59e0b',
    },
    urgentText: {
        color: '#dc2626',
    },
    label: {
        fontSize: 12,
        color: '#6b7280',
        marginTop: 4,
    },
});
