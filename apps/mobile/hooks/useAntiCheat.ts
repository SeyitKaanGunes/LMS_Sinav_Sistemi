import { useEffect, useState } from 'react';
import { AppState, Alert } from 'react-native';
import { api } from '@/lib/api';

interface ViolationLog {
    type: 'APP_SWITCH' | 'SCREENSHOT_ATTEMPT' | 'SUSPICIOUS_BEHAVIOR';
    timestamp: Date;
}

export function useAntiCheat(quizId: string, attemptId: string) {
    const [violations, setViolations] = useState<ViolationLog[]>([]);
    const [appSwitchCount, setAppSwitchCount] = useState(0);

    useEffect(() => {
        // Monitor app state changes (background/foreground)
        const subscription = AppState.addEventListener('change', (nextAppState) => {
            if (nextAppState === 'background' || nextAppState === 'inactive') {
                // User switched away from the app!
                const violation: ViolationLog = {
                    type: 'APP_SWITCH',
                    timestamp: new Date(),
                };

                setViolations((prev) => [...prev, violation]);
                setAppSwitchCount((prev) => prev + 1);

                // Log to backend
                logViolation(quizId, attemptId, violation);

                // Warn user (they'll see this when they return)
                setTimeout(() => {
                    Alert.alert(
                        '⚠️ Warning',
                        'App switching detected. This activity may be flagged as suspicious behavior.',
                        [{ text: 'I Understand' }]
                    );
                }, 100);
            }
        });

        return () => {
            subscription.remove();
        };
    }, [quizId, attemptId]);

    const logViolation = async (
        quizId: string,
        attemptId: string,
        violation: ViolationLog
    ) => {
        try {
            await api.post(`/quizzes/${quizId}/attempts/${attemptId}/violations`, {
                type: violation.type,
                timestamp: violation.timestamp.toISOString(),
            });
            console.log('[Anti-Cheat] Violation logged:', violation.type);
        } catch (error) {
            console.error('[Anti-Cheat] Failed to log violation:', error);
        }
    };

    return {
        violations,
        appSwitchCount,
        hasViolations: violations.length > 0,
    };
}
