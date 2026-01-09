/**
 * OMRFlow Component
 * Complete OMR scanning flow with perspective correction and calibration
 * Similar to web version
 */

import React, { useState, useRef, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    ScrollView,
    ActivityIndicator,
    Alert,
    Dimensions,
    PanResponder,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useAuth } from '@/context/AuthContext';
import {
    Point,
    ReferencePoints,
    CalibrationConfig,
    calculateGridFromPoints,
    saveCalibrationTemplate,
} from '@/lib/omr-config';

type FlowStep = 'select' | 'perspective' | 'calibration' | 'processing' | 'result';
type CalibrationStep = 'bookletA' | 'q1a' | 'q1e' | 'q52a' | 'q53a' | 'preview';

interface OMRFlowProps {
    onComplete: (result: any, imageUri: string) => void;
    onCancel: () => void;
}

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const CALIBRATION_INSTRUCTIONS: Record<CalibrationStep, string> = {
    bookletA: 'Kitapcik A sikkinin merkezine dokun',
    q1a: 'Soru 1 - A sikkinin merkezine dokun',
    q1e: 'Soru 1 - E sikkinin merkezine dokun',
    q52a: 'Soru 52 - A sikkinin merkezine dokun',
    q53a: 'Soru 53 - A sikkinin merkezine dokun',
    preview: 'Grid onizlemesini kontrol et',
};

export default function OMRFlow({ onComplete, onCancel }: OMRFlowProps) {
    const { token } = useAuth();

    // Flow state
    const [step, setStep] = useState<FlowStep>('select');
    const [imageUri, setImageUri] = useState<string | null>(null);
    const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<any>(null);

    // Perspective state
    const [perspectiveCorners, setPerspectiveCorners] = useState<Point[]>([]);
    const [selectingCorner, setSelectingCorner] = useState(0);
    const [correctedImageUri, setCorrectedImageUri] = useState<string | null>(null);

    // Calibration state
    const [calibrationStep, setCalibrationStep] = useState<CalibrationStep>('bookletA');
    const [calibrationPoints, setCalibrationPoints] = useState<Partial<ReferencePoints>>({});
    const [calibrationConfig, setCalibrationConfig] = useState<CalibrationConfig | null>(null);

    // Image display dimensions (for touch mapping)
    const [displayDimensions, setDisplayDimensions] = useState({ width: 0, height: 0 });
    const imageContainerRef = useRef<View>(null);

    // Pick image from gallery
    const pickImage = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['image/*'],
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                const uri = result.assets[0].uri;
                setImageUri(uri);

                // Get image dimensions
                Image.getSize(uri, (width, height) => {
                    setImageDimensions({ width, height });
                    setStep('perspective');
                }, (error) => {
                    console.error('Failed to get image size:', error);
                    Alert.alert('Hata', 'Goruntu boyutu alinamadi');
                });
            }
        } catch (error) {
            console.error('Document picker error:', error);
            Alert.alert('Hata', 'Goruntu secilemedi');
        }
    };

    // Handle touch on image for corner/calibration selection
    const handleImageTouch = useCallback((event: any) => {
        if (!displayDimensions.width || !imageDimensions.width) return;

        const { locationX, locationY } = event.nativeEvent;

        // Scale touch coordinates to actual image coordinates
        const scaleX = imageDimensions.width / displayDimensions.width;
        const scaleY = imageDimensions.height / displayDimensions.height;

        const x = locationX * scaleX;
        const y = locationY * scaleY;

        if (step === 'perspective' && selectingCorner < 4) {
            const newCorners = [...perspectiveCorners, { x, y }];
            setPerspectiveCorners(newCorners);
            setSelectingCorner(selectingCorner + 1);

            if (newCorners.length === 4) {
                // All corners selected, apply perspective correction
                applyPerspectiveCorrection(newCorners);
            }
        } else if (step === 'calibration' && calibrationStep !== 'preview') {
            setCalibrationPoints(prev => ({ ...prev, [calibrationStep]: { x, y } }));

            // Auto advance
            const steps: CalibrationStep[] = ['bookletA', 'q1a', 'q1e', 'q52a', 'q53a', 'preview'];
            const currentIndex = steps.indexOf(calibrationStep);
            if (currentIndex < steps.length - 1) {
                setCalibrationStep(steps[currentIndex + 1]);
            }
        }
    }, [step, selectingCorner, perspectiveCorners, calibrationStep, displayDimensions, imageDimensions]);

    // Apply perspective correction via backend
    const applyPerspectiveCorrection = async (corners: Point[]) => {
        if (!imageUri || !token) return;

        setProcessing(true);
        try {
            // Read image as base64
            const manipResult = await ImageManipulator.manipulateAsync(
                imageUri,
                [],
                { base64: true, format: ImageManipulator.SaveFormat.JPEG }
            );

            if (!manipResult.base64) {
                throw new Error('Base64 donusumu basarisiz');
            }

            const apiUrl = process.env.EXPO_PUBLIC_API_URL;
            const response = await fetch(`${apiUrl}/api/omr/perspective-correct`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageBase64: manipResult.base64,
                    corners,
                }),
            });

            if (response.ok) {
                const data = await response.json();
                if (data.correctedImageBase64) {
                    const correctedUri = `data:image/jpeg;base64,${data.correctedImageBase64}`;
                    setCorrectedImageUri(correctedUri);
                    // Update dimensions for corrected image
                    setImageDimensions({ width: data.width || 800, height: data.height || 1131 });
                }
            }

            // Move to calibration step regardless
            setStep('calibration');
            setCalibrationStep('bookletA');

        } catch (error) {
            console.error('Perspective correction error:', error);
            // Continue without correction
            setStep('calibration');
            setCalibrationStep('bookletA');
        } finally {
            setProcessing(false);
        }
    };

    // Skip perspective correction
    const skipPerspective = () => {
        setStep('calibration');
        setCalibrationStep('bookletA');
    };

    // Auto detect corners via backend
    const autoDetectCorners = async () => {
        if (!imageUri || !token) return;

        setProcessing(true);
        try {
            const manipResult = await ImageManipulator.manipulateAsync(
                imageUri,
                [{ resize: { width: 1200 } }],
                { base64: true, format: ImageManipulator.SaveFormat.JPEG }
            );

            const apiUrl = process.env.EXPO_PUBLIC_API_URL;
            const response = await fetch(`${apiUrl}/api/omr/detect-corners`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageBase64: manipResult.base64,
                }),
            });

            const data = await response.json();

            if (data.success && data.corners) {
                setPerspectiveCorners(data.corners);
                setSelectingCorner(4);
                await applyPerspectiveCorrection(data.corners);
            } else {
                Alert.alert('Bilgi', 'Koseler otomatik tespit edilemedi. Manuel olarak secin.');
            }
        } catch (error) {
            console.error('Auto detect error:', error);
            Alert.alert('Hata', 'Kose tespiti basarisiz');
        } finally {
            setProcessing(false);
        }
    };

    // Reset perspective
    const resetPerspective = () => {
        setPerspectiveCorners([]);
        setSelectingCorner(0);
        setCorrectedImageUri(null);
    };

    // Check if calibration is complete
    const isCalibrationComplete = (): boolean => {
        return !!(
            calibrationPoints.bookletA &&
            calibrationPoints.q1a &&
            calibrationPoints.q1e &&
            calibrationPoints.q52a &&
            calibrationPoints.q53a
        );
    };

    // Save calibration and process
    const handleCalibrationSave = async () => {
        if (!isCalibrationComplete()) return;

        const grid = calculateGridFromPoints(
            calibrationPoints as ReferencePoints,
            imageDimensions.width,
            imageDimensions.height
        );

        const config: CalibrationConfig = {
            id: `template_${Date.now()}`,
            name: 'Mobile Template',
            imageWidth: imageDimensions.width,
            imageHeight: imageDimensions.height,
            referencePoints: calibrationPoints as ReferencePoints,
            calculatedGrid: grid,
            createdAt: new Date().toISOString(),
        };

        setCalibrationConfig(config);
        await saveCalibrationTemplate(config);

        // Process image
        processImage(config);
    };

    // Process image with calibration
    const processImage = async (config: CalibrationConfig) => {
        const currentImageUri = correctedImageUri || imageUri;
        if (!currentImageUri || !token) return;

        setStep('processing');
        setProcessing(true);

        try {
            const manipResult = await ImageManipulator.manipulateAsync(
                currentImageUri,
                [{ resize: { width: 1200 } }],
                { base64: true, format: ImageManipulator.SaveFormat.JPEG, compress: 0.8 }
            );

            if (!manipResult.base64) {
                throw new Error('Base64 donusumu basarisiz');
            }

            const apiUrl = process.env.EXPO_PUBLIC_API_URL;
            const response = await fetch(`${apiUrl}/api/omr/process-image`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageBase64: manipResult.base64,
                    calibration: {
                        calculatedGrid: config.calculatedGrid,
                    },
                }),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                throw new Error(errorData.message || 'Isleme hatasi');
            }

            const data = await response.json();

            setResult({
                answers: data.result.answers.map((a: any) => a.answer || null),
                rawResults: data.result.answers,
                confidence: data.result.quality?.overall || 0.8,
                booklet: data.result.booklet,
                processedAt: new Date(),
            });

            setStep('result');
        } catch (error: any) {
            console.error('Processing error:', error);
            Alert.alert('Hata', error.message || 'Goruntu islenemedi');
            setStep('calibration');
        } finally {
            setProcessing(false);
        }
    };

    // Finish and return results
    const handleFinish = () => {
        if (result && imageUri) {
            onComplete(result, correctedImageUri || imageUri);
        }
    };

    // Handle image layout to get display dimensions
    const onImageLayout = (event: any) => {
        const { width, height } = event.nativeEvent.layout;
        setDisplayDimensions({ width, height });
    };

    const currentImageUri = correctedImageUri || imageUri;
    const cornerLabels = ['Sol-Ust', 'Sag-Ust', 'Sag-Alt', 'Sol-Alt'];

    // ===================== RENDER =====================

    // Step 1: Select image
    if (step === 'select') {
        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={onCancel}>
                        <Text style={styles.headerButton}>Iptal</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>OMR Tarama</Text>
                    <View style={{ width: 50 }} />
                </View>

                <View style={styles.selectContainer}>
                    <Text style={styles.selectIcon}>📋</Text>
                    <Text style={styles.selectTitle}>Optik Form Tara</Text>
                    <Text style={styles.selectSubtitle}>
                        Galeriden optik form gorseli secin
                    </Text>

                    <TouchableOpacity style={styles.selectButton} onPress={pickImage}>
                        <Text style={styles.selectButtonText}>Dosya Sec</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    // Step 2: Perspective correction
    if (step === 'perspective') {
        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { resetPerspective(); setStep('select'); setImageUri(null); }}>
                        <Text style={styles.headerButton}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Perspektif Duzeltme</Text>
                    <TouchableOpacity onPress={skipPerspective}>
                        <Text style={styles.headerButton}>Atla</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
                    {/* Instructions */}
                    <View style={styles.instructionBox}>
                        <Text style={styles.instructionText}>
                            {selectingCorner < 4
                                ? `Adim ${selectingCorner + 1}/4: ${cornerLabels[selectingCorner]} koseye dokun`
                                : 'Koseler secildi!'}
                        </Text>
                    </View>

                    {/* Image with touch handler */}
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={handleImageTouch}
                        style={styles.imageContainer}
                    >
                        <Image
                            source={{ uri: currentImageUri! }}
                            style={styles.previewImage}
                            resizeMode="contain"
                            onLayout={onImageLayout}
                        />

                        {/* Corner markers overlay */}
                        {perspectiveCorners.length > 0 && displayDimensions.width > 0 && (
                            <View style={[styles.markersOverlay, { width: displayDimensions.width, height: displayDimensions.height }]}>
                                {perspectiveCorners.map((corner, idx) => {
                                    const displayX = (corner.x / imageDimensions.width) * displayDimensions.width;
                                    const displayY = (corner.y / imageDimensions.height) * displayDimensions.height;
                                    return (
                                        <View
                                            key={idx}
                                            style={[
                                                styles.cornerMarker,
                                                { left: displayX - 15, top: displayY - 15 }
                                            ]}
                                        >
                                            <Text style={styles.cornerMarkerText}>{idx + 1}</Text>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </TouchableOpacity>

                    {/* Actions */}
                    <View style={styles.actionButtons}>
                        <TouchableOpacity
                            style={[styles.actionButton, processing && styles.buttonDisabled]}
                            onPress={autoDetectCorners}
                            disabled={processing}
                        >
                            {processing ? (
                                <ActivityIndicator color="#fff" size="small" />
                            ) : (
                                <Text style={styles.actionButtonText}>Otomatik Tespit</Text>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={styles.actionButtonSecondary}
                            onPress={resetPerspective}
                        >
                            <Text style={styles.actionButtonSecondaryText}>Sifirla</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </View>
        );
    }

    // Step 3: Calibration
    if (step === 'calibration') {
        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { setStep('perspective'); setCalibrationPoints({}); setCalibrationStep('bookletA'); }}>
                        <Text style={styles.headerButton}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Kalibrasyon</Text>
                    <View style={{ width: 50 }} />
                </View>

                <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
                    {/* Progress */}
                    <View style={styles.progressContainer}>
                        {(['bookletA', 'q1a', 'q1e', 'q52a', 'q53a'] as const).map((s, idx) => (
                            <View
                                key={s}
                                style={[
                                    styles.progressDot,
                                    calibrationPoints[s] ? styles.progressDotComplete :
                                    s === calibrationStep ? styles.progressDotActive : null
                                ]}
                            />
                        ))}
                    </View>

                    {/* Instructions */}
                    <View style={styles.instructionBox}>
                        <Text style={styles.instructionText}>
                            {CALIBRATION_INSTRUCTIONS[calibrationStep]}
                        </Text>
                    </View>

                    {/* Image with touch handler */}
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={handleImageTouch}
                        style={styles.imageContainer}
                    >
                        <Image
                            source={{ uri: currentImageUri! }}
                            style={styles.previewImage}
                            resizeMode="contain"
                            onLayout={onImageLayout}
                        />

                        {/* Calibration point markers */}
                        {displayDimensions.width > 0 && (
                            <View style={[styles.markersOverlay, { width: displayDimensions.width, height: displayDimensions.height }]}>
                                {Object.entries(calibrationPoints).map(([key, point]) => {
                                    if (!point) return null;
                                    const displayX = (point.x / imageDimensions.width) * displayDimensions.width;
                                    const displayY = (point.y / imageDimensions.height) * displayDimensions.height;
                                    return (
                                        <View
                                            key={key}
                                            style={[
                                                styles.calibrationMarker,
                                                { left: displayX - 12, top: displayY - 12 }
                                            ]}
                                        >
                                            <Text style={styles.calibrationMarkerText}>
                                                {key === 'bookletA' ? 'K' : key.replace('q', '').replace('a', '-A').replace('e', '-E')}
                                            </Text>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </TouchableOpacity>

                    {/* Actions */}
                    <View style={styles.actionButtons}>
                        {calibrationStep === 'preview' || isCalibrationComplete() ? (
                            <TouchableOpacity
                                style={[styles.actionButton, !isCalibrationComplete() && styles.buttonDisabled]}
                                onPress={handleCalibrationSave}
                                disabled={!isCalibrationComplete()}
                            >
                                <Text style={styles.actionButtonText}>Isle</Text>
                            </TouchableOpacity>
                        ) : (
                            <TouchableOpacity
                                style={styles.actionButtonSecondary}
                                onPress={() => setCalibrationStep('preview')}
                                disabled={Object.keys(calibrationPoints).length === 0}
                            >
                                <Text style={styles.actionButtonSecondaryText}>Onizlemeye Atla</Text>
                            </TouchableOpacity>
                        )}

                        <TouchableOpacity
                            style={styles.actionButtonSecondary}
                            onPress={() => { setCalibrationPoints({}); setCalibrationStep('bookletA'); }}
                        >
                            <Text style={styles.actionButtonSecondaryText}>Sifirla</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </View>
        );
    }

    // Step 4: Processing
    if (step === 'processing') {
        return (
            <View style={styles.container}>
                <View style={styles.processingContainer}>
                    <ActivityIndicator size="large" color="#3B82F6" />
                    <Text style={styles.processingText}>Form isleniyor...</Text>
                </View>
            </View>
        );
    }

    // Step 5: Results
    if (step === 'result' && result) {
        const answeredCount = result.answers.filter((a: any) => a !== null).length;

        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { setStep('calibration'); setResult(null); }}>
                        <Text style={styles.headerButton}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Sonuclar</Text>
                    <View style={{ width: 50 }} />
                </View>

                <ScrollView style={styles.content} contentContainerStyle={styles.contentContainer}>
                    {/* Success banner */}
                    <View style={styles.successBanner}>
                        <Text style={styles.successIcon}>✓</Text>
                        <View>
                            <Text style={styles.successTitle}>Tarama Tamamlandi</Text>
                            <Text style={styles.successSubtitle}>
                                Guven: %{Math.round(result.confidence * 100)}
                            </Text>
                        </View>
                    </View>

                    {/* Stats */}
                    <View style={styles.statsRow}>
                        <View style={styles.statBox}>
                            <Text style={styles.statValue}>{answeredCount}</Text>
                            <Text style={styles.statLabel}>Cevaplanan</Text>
                        </View>
                        <View style={styles.statBox}>
                            <Text style={styles.statValue}>{result.answers.length - answeredCount}</Text>
                            <Text style={styles.statLabel}>Bos</Text>
                        </View>
                        <View style={styles.statBox}>
                            <Text style={styles.statValue}>{result.booklet || 'A'}</Text>
                            <Text style={styles.statLabel}>Kitapcik</Text>
                        </View>
                    </View>

                    {/* Answers grid */}
                    <Text style={styles.sectionTitle}>Cevaplar ({result.answers.length})</Text>
                    <View style={styles.answersGrid}>
                        {result.rawResults?.map((ans: any, idx: number) => (
                            <View key={idx} style={styles.answerItem}>
                                <Text style={styles.answerQuestion}>{ans.question}</Text>
                                <Text style={[styles.answerValue, !ans.answer && styles.answerEmpty]}>
                                    {ans.answer || '-'}
                                </Text>
                            </View>
                        ))}
                    </View>

                    {/* Actions */}
                    <View style={styles.actionButtons}>
                        <TouchableOpacity style={styles.actionButton} onPress={handleFinish}>
                            <Text style={styles.actionButtonText}>Onayla</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </View>
        );
    }

    return null;
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F3F4F6',
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 50,
        paddingHorizontal: 16,
        paddingBottom: 16,
        backgroundColor: '#fff',
        borderBottomWidth: 1,
        borderBottomColor: '#E5E7EB',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#1F2937',
    },
    headerButton: {
        fontSize: 16,
        color: '#3B82F6',
        minWidth: 50,
    },
    content: {
        flex: 1,
    },
    contentContainer: {
        padding: 16,
    },
    // Select step
    selectContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    selectIcon: {
        fontSize: 64,
        marginBottom: 24,
    },
    selectTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 8,
    },
    selectSubtitle: {
        fontSize: 16,
        color: '#6B7280',
        textAlign: 'center',
        marginBottom: 32,
    },
    selectButton: {
        backgroundColor: '#3B82F6',
        paddingHorizontal: 48,
        paddingVertical: 16,
        borderRadius: 12,
    },
    selectButtonText: {
        color: '#fff',
        fontSize: 18,
        fontWeight: '600',
    },
    // Image
    imageContainer: {
        alignItems: 'center',
        marginVertical: 16,
    },
    previewImage: {
        width: SCREEN_WIDTH - 32,
        height: (SCREEN_WIDTH - 32) * 1.4,
        backgroundColor: '#E5E7EB',
        borderRadius: 8,
    },
    markersOverlay: {
        position: 'absolute',
    },
    // Corner markers
    cornerMarker: {
        position: 'absolute',
        width: 30,
        height: 30,
        borderRadius: 15,
        backgroundColor: '#22C55E',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#fff',
    },
    cornerMarkerText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 14,
    },
    // Calibration markers
    calibrationMarker: {
        position: 'absolute',
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#EF4444',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: '#fff',
    },
    calibrationMarkerText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 8,
    },
    // Instructions
    instructionBox: {
        backgroundColor: '#DBEAFE',
        padding: 12,
        borderRadius: 8,
        marginBottom: 8,
    },
    instructionText: {
        color: '#1E40AF',
        fontSize: 14,
        textAlign: 'center',
    },
    // Progress
    progressContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 8,
        marginBottom: 16,
    },
    progressDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: '#D1D5DB',
    },
    progressDotActive: {
        backgroundColor: '#3B82F6',
    },
    progressDotComplete: {
        backgroundColor: '#22C55E',
    },
    // Actions
    actionButtons: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 16,
    },
    actionButton: {
        flex: 1,
        backgroundColor: '#3B82F6',
        paddingVertical: 14,
        borderRadius: 8,
        alignItems: 'center',
    },
    actionButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    actionButtonSecondary: {
        flex: 1,
        backgroundColor: '#E5E7EB',
        paddingVertical: 14,
        borderRadius: 8,
        alignItems: 'center',
    },
    actionButtonSecondaryText: {
        color: '#374151',
        fontSize: 16,
        fontWeight: '600',
    },
    buttonDisabled: {
        opacity: 0.5,
    },
    // Processing
    processingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    processingText: {
        marginTop: 16,
        fontSize: 16,
        color: '#6B7280',
    },
    // Results
    successBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#D1FAE5',
        padding: 16,
        borderRadius: 12,
        marginBottom: 16,
        gap: 12,
    },
    successIcon: {
        fontSize: 32,
        color: '#059669',
    },
    successTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: '#065F46',
    },
    successSubtitle: {
        fontSize: 14,
        color: '#047857',
    },
    statsRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 24,
    },
    statBox: {
        flex: 1,
        backgroundColor: '#fff',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    statValue: {
        fontSize: 24,
        fontWeight: 'bold',
        color: '#1F2937',
    },
    statLabel: {
        fontSize: 12,
        color: '#6B7280',
        marginTop: 4,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1F2937',
        marginBottom: 12,
    },
    answersGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    answerItem: {
        width: '18%',
        backgroundColor: '#fff',
        padding: 8,
        borderRadius: 8,
        alignItems: 'center',
    },
    answerQuestion: {
        fontSize: 10,
        color: '#6B7280',
    },
    answerValue: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#3B82F6',
    },
    answerEmpty: {
        color: '#9CA3AF',
    },
});
