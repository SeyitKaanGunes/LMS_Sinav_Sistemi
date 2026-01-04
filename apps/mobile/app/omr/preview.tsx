/**
 * OMR Preview Screen
 * Shows captured image and allows validation/correction before submission
 */

import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    ScrollView,
    Alert,
    ActivityIndicator,
    TextInput,
    Modal,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useLocale } from '@/context/LocaleContext';
import { BubbleDetector, OMRScanResult } from '@/lib/omr/detector';
import { STANDARD_TEMPLATE } from '@/lib/omr/template';

export default function OMRPreviewScreen() {
    const router = useRouter();
    const { t } = useLocale();
    const params = useLocalSearchParams();
    const imageUri = params.imageUri as string;

    const [isProcessing, setIsProcessing] = useState(true);
    const [scanResult, setScanResult] = useState<OMRScanResult | null>(null);
    const [error, setError] = useState<string | null>(null);

    // Answer key state
    const [answerKey, setAnswerKey] = useState('');
    const [showAnswerKeyModal, setShowAnswerKeyModal] = useState(false);
    const [scoreResult, setScoreResult] = useState<any>(null);

    useEffect(() => {
        processImage();
    }, []);

    const processImage = async () => {
        try {
            // TODO: Implement actual image processing
            // For now, create mock result
            const mockResult: OMRScanResult = {
                scanId: `scan_${Date.now()}`,
                timestamp: new Date().toISOString(),
                templateId: 'standard-52q',
                booklet: 'A',
                classNumber: '10523',
                studentNumber: '0012345678',
                answers: Array.from({ length: 52 }, (_, i) => ({
                    question: i + 1,
                    answer: ['A', 'B', 'C', 'D', 'E'][Math.floor(Math.random() * 5)],
                    confidence: 0.85 + Math.random() * 0.15,
                })),
                quality: {
                    overall: 0.92,
                    alignment: 0.88,
                    clarity: 0.95,
                },
            };

            setScanResult(mockResult);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsProcessing(false);
        }
    };

    // Calculate score by comparing student answers with answer key
    const calculateScore = (studentAnswers: any[], key: string) => {
        const keyArray = key.toUpperCase().split('');
        let correct = 0;
        let wrong = 0;
        let empty = 0;

        const details = studentAnswers.map((item, index) => {
            const studentAnswer = item.answer || '';
            const correctAnswer = keyArray[index] || '';
            const isCorrect = studentAnswer && studentAnswer === correctAnswer;

            if (!studentAnswer) {
                empty++;
            } else if (isCorrect) {
                correct++;
            } else {
                wrong++;
            }

            return {
                ...item,
                correctAnswer,
                isCorrect,
                isEmpty: !studentAnswer,
            };
        });

        const total = studentAnswers.length;
        const percentage = total > 0 ? (correct / total) * 100 : 0;

        return {
            total,
            correct,
            wrong,
            empty,
            percentage: Math.round(percentage * 10) / 10,
            details,
        };
    };

    // Handle answer key submission
    const handleAnswerKeySubmit = () => {
        if (!scanResult || !answerKey) return;

        const score = calculateScore(scanResult.answers, answerKey);
        setScoreResult(score);
        setShowAnswerKeyModal(false);
    };

    const handleConfirm = async () => {
        if (!scanResult) return;

        try {
            // TODO: Send to API
            // await api.post('/omr/submit', scanResult);

            Alert.alert(
                t('success'),
                'OMR scan submitted successfully!',
                [{ text: 'OK', onPress: () => router.back() }]
            );
        } catch (err: any) {
            Alert.alert(t('error'), err.message);
        }
    };

    const handleRetake = () => {
        router.back();
    };

    if (isProcessing) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={styles.loadingText}>Processing form...</Text>
            </View>
        );
    }

    if (error) {
        return (
            <View style={styles.errorContainer}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity style={styles.button} onPress={handleRetake}>
                    <Text style={styles.buttonText}>Retake</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <ScrollView style={styles.container}>
            {/* Captured Image */}
            <View style={styles.imageContainer}>
                <Image source={{ uri: imageUri }} style={styles.image} resizeMode="contain" />
            </View>

            {/* Scan Results */}
            {scanResult && (
                <View style={styles.resultsContainer}>
                    <Text style={styles.sectionTitle}>Scan Results</Text>

                    {/* Metadata */}
                    <View style={styles.metadataCard}>
                        <View style={styles.metadataRow}>
                            <Text style={styles.metadataLabel}>Booklet:</Text>
                            <Text style={styles.metadataValue}>{scanResult.booklet}</Text>
                        </View>
                        <View style={styles.metadataRow}>
                            <Text style={styles.metadataLabel}>Class:</Text>
                            <Text style={styles.metadataValue}>{scanResult.classNumber}</Text>
                        </View>
                        <View style={styles.metadataRow}>
                            <Text style={styles.metadataLabel}>Student #:</Text>
                            <Text style={styles.metadataValue}>{scanResult.studentNumber}</Text>
                        </View>
                    </View>

                    {/* Quality Metrics */}
                    <View style={styles.qualityCard}>
                        <Text style={styles.qualityTitle}>Quality Score</Text>
                        <View style={styles.qualityBar}>
                            <View
                                style={[
                                    styles.qualityFill,
                                    { width: `${scanResult.quality.overall * 100}%` }
                                ]}
                            />
                        </View>
                        <Text style={styles.qualityText}>
                            {(scanResult.quality.overall * 100).toFixed(0)}%
                        </Text>
                    </View>

                    {/* Score Display */}
                    {scoreResult && (
                        <View style={styles.scoreCard}>
                            <Text style={styles.scoreTitle}>📊 Score Result</Text>
                            <View style={styles.scoreGrid}>
                                <View style={styles.scoreItem}>
                                    <Text style={styles.scoreValue}>{scoreResult.percentage}%</Text>
                                    <Text style={styles.scoreLabel}>Score</Text>
                                </View>
                                <View style={styles.scoreItem}>
                                    <Text style={[styles.scoreValue, { color: '#22c55e' }]}>{scoreResult.correct}</Text>
                                    <Text style={styles.scoreLabel}>✓ Correct</Text>
                                </View>
                                <View style={styles.scoreItem}>
                                    <Text style={[styles.scoreValue, { color: '#ef4444' }]}>{scoreResult.wrong}</Text>
                                    <Text style={styles.scoreLabel}>✗ Wrong</Text>
                                </View>
                                <View style={styles.scoreItem}>
                                    <Text style={[styles.scoreValue, { color: '#6b7280' }]}>{scoreResult.empty}</Text>
                                    <Text style={styles.scoreLabel}>- Empty</Text>
                                </View>
                            </View>
                            <Text style={styles.scoreSummary}>
                                {scoreResult.correct} / {scoreResult.total} correct answers
                            </Text>
                        </View>
                    )}

                    {/* Answers Preview */}
                    <View style={styles.answersCard}>
                        <Text style={styles.answersTitle}>Answers ({scanResult.answers.length})</Text>
                        <View style={styles.answersGrid}>
                            {(scoreResult ? scoreResult.details : scanResult.answers).slice(0, 20).map((ans: any) => (
                                <View
                                    key={ans.question}
                                    style={[
                                        styles.answerItem,
                                        scoreResult && (ans.isEmpty
                                            ? styles.answerEmpty
                                            : ans.isCorrect
                                                ? styles.answerCorrect
                                                : styles.answerWrong),
                                    ]}
                                >
                                    <Text style={styles.answerQuestion}>{ans.question}</Text>
                                    <Text
                                        style={[
                                            styles.answerValue,
                                            scoreResult && (ans.isEmpty
                                                ? styles.answerValueEmpty
                                                : ans.isCorrect
                                                    ? styles.answerValueCorrect
                                                    : styles.answerValueWrong),
                                        ]}
                                    >
                                        {ans.answer || '-'}
                                        {scoreResult && ans.isCorrect && ' ✓'}
                                        {scoreResult && !ans.isEmpty && !ans.isCorrect && ' ✗'}
                                    </Text>
                                    {scoreResult && ans.correctAnswer && (
                                        <Text style={styles.answerCorrectKey}>({ans.correctAnswer})</Text>
                                    )}
                                </View>
                            ))}
                            {scanResult.answers.length > 20 && (
                                <Text style={styles.moreText}>
                                    +{scanResult.answers.length - 20} more
                                </Text>
                            )}
                        </View>
                    </View>

                    {/* Actions */}
                    <View style={styles.actions}>
                        {!scoreResult && (
                            <TouchableOpacity
                                style={styles.answerKeyButton}
                                onPress={() => setShowAnswerKeyModal(true)}
                            >
                                <Text style={styles.answerKeyButtonText}>🔑 Enter Answer Key</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={styles.retakeButton}
                            onPress={handleRetake}
                        >
                            <Text style={styles.retakeButtonText}>Retake</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.confirmButton}
                            onPress={handleConfirm}
                        >
                            <Text style={styles.confirmButtonText}>Confirm & Submit</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Answer Key Input Modal */}
            <Modal
                visible={showAnswerKeyModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowAnswerKeyModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>🔑 Enter Answer Key</Text>
                        <Text style={styles.modalDescription}>
                            Enter the correct answers for each question.
                            Total questions: {scanResult?.answers.length || 0}
                        </Text>

                        <TextInput
                            style={styles.input}
                            value={answerKey}
                            onChangeText={(text) => setAnswerKey(text.toUpperCase())}
                            placeholder="Enter answers: ABCDEABCDE..."
                            placeholderTextColor="#9ca3af"
                            multiline
                            autoCapitalize="characters"
                        />
                        <Text style={styles.inputHint}>
                            Characters entered: {answerKey.length} / {scanResult?.answers.length || 0}
                        </Text>

                        <View style={styles.modalActions}>
                            <TouchableOpacity
                                style={styles.modalCancelButton}
                                onPress={() => {
                                    setShowAnswerKeyModal(false);
                                    setAnswerKey('');
                                }}
                            >
                                <Text style={styles.modalCancelText}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.modalSubmitButton,
                                    !answerKey && { opacity: 0.5 },
                                ]}
                                onPress={handleAnswerKeySubmit}
                                disabled={!answerKey}
                            >
                                <Text style={styles.modalSubmitText}>Calculate Score</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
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
        backgroundColor: '#f9fafb',
    },
    loadingText: {
        marginTop: 16,
        fontSize: 16,
        color: '#6b7280',
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    errorText: {
        color: '#ef4444',
        fontSize: 16,
        textAlign: 'center',
        marginBottom: 24,
    },
    imageContainer: {
        backgroundColor: '#000',
        aspectRatio: 0.707, // A4 ratio
    },
    image: {
        width: '100%',
        height: '100%',
    },
    resultsContainer: {
        padding: 16,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 16,
    },
    metadataCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    metadataRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    metadataLabel: {
        fontSize: 14,
        color: '#6b7280',
    },
    metadataValue: {
        fontSize: 14,
        fontWeight: '600',
        color: '#111827',
    },
    qualityCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    qualityTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#111827',
        marginBottom: 8,
    },
    qualityBar: {
        height: 8,
        backgroundColor: '#e5e7eb',
        borderRadius: 4,
        overflow: 'hidden',
        marginBottom: 8,
    },
    qualityFill: {
        height: '100%',
        backgroundColor: '#22c55e',
    },
    qualityText: {
        fontSize: 14,
        color: '#6b7280',
        textAlign: 'right',
    },
    answersCard: {
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    answersTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#111827',
        marginBottom: 12,
    },
    answersGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    answerItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f3f4f6',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    answerQuestion: {
        fontSize: 12,
        color: '#6b7280',
        marginRight: 4,
    },
    answerValue: {
        fontSize: 12,
        fontWeight: '600',
        color: '#3b82f6',
    },
    moreText: {
        fontSize: 12,
        color: '#9ca3af',
        fontStyle: 'italic',
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 8,
    },
    retakeButton: {
        flex: 1,
        backgroundColor: '#fff',
        borderWidth: 2,
        borderColor: '#3b82f6',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    retakeButtonText: {
        color: '#3b82f6',
        fontSize: 16,
        fontWeight: '600',
    },
    confirmButton: {
        flex: 1,
        backgroundColor: '#3b82f6',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
    },
    confirmButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    button: {
        backgroundColor: '#3b82f6',
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
    },
    buttonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    // Score display styles
    scoreCard: {
        backgroundColor: '#eff6ff',
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    scoreTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#1e3a8a',
        marginBottom: 12,
    },
    scoreGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    scoreItem: {
        flex: 1,
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 8,
        padding: 12,
        marginHorizontal: 4,
    },
    scoreValue: {
        fontSize: 24,
        fontWeight: '700',
        color: '#3b82f6',
    },
    scoreLabel: {
        fontSize: 12,
        color: '#6b7280',
        marginTop: 4,
    },
    scoreSummary: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1e3a8a',
        textAlign: 'center',
    },
    // Color-coded answer styles
    answerCorrect: {
        backgroundColor: '#dcfce7',
        borderWidth: 1,
        borderColor: '#22c55e',
    },
    answerWrong: {
        backgroundColor: '#fee2e2',
        borderWidth: 1,
        borderColor: '#ef4444',
    },
    answerEmpty: {
        backgroundColor: '#f3f4f6',
    },
    answerValueCorrect: {
        color: '#22c55e',
    },
    answerValueWrong: {
        color: '#ef4444',
    },
    answerValueEmpty: {
        color: '#9ca3af',
    },
    answerCorrectKey: {
        fontSize: 10,
        color: '#6b7280',
        marginLeft: 4,
    },
    // Answer key button
    answerKeyButton: {
        flex: 1,
        backgroundColor: '#fff',
        borderWidth: 2,
        borderColor: '#f59e0b',
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginRight: 8,
    },
    answerKeyButtonText: {
        color: '#f59e0b',
        fontSize: 16,
        fontWeight: '600',
    },
    // Modal styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    modalContent: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 24,
        width: '100%',
        maxWidth: 400,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#111827',
        marginBottom: 8,
    },
    modalDescription: {
        fontSize: 14,
        color: '#6b7280',
        marginBottom: 16,
    },
    input: {
        borderWidth: 1,
        borderColor: '#d1d5db',
        borderRadius: 8,
        padding: 12,
        fontSize: 16,
        color: '#111827',
        backgroundColor: '#fff',
        minHeight: 100,
        textAlignVertical: 'top',
        fontFamily: 'monospace',
    },
    inputHint: {
        fontSize: 12,
        color: '#6b7280',
        marginTop: 8,
        marginBottom: 16,
    },
    modalActions: {
        flexDirection: 'row',
        gap: 12,
    },
    modalCancelButton: {
        flex: 1,
        backgroundColor: '#fff',
        borderWidth: 2,
        borderColor: '#d1d5db',
        borderRadius: 8,
        paddingVertical: 12,
        alignItems: 'center',
    },
    modalCancelText: {
        color: '#6b7280',
        fontSize: 16,
        fontWeight: '600',
    },
    modalSubmitButton: {
        flex: 1,
        backgroundColor: '#3b82f6',
        borderRadius: 8,
        paddingVertical: 12,
        alignItems: 'center',
    },
    modalSubmitText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});
