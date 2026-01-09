/**
 * OMR File Upload Component
 * Full flow: Select -> Perspective Correction -> Calibration -> Process
 */

import React, { useState } from 'react';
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
    TextInput,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import Constants from 'expo-constants';
import { useAuth } from '@/context/AuthContext';

const API_URL = Constants.expoConfig?.extra?.apiUrl || 'http://10.0.2.2:4000/api';
const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Step = 'select' | 'perspective' | 'calibration' | 'adjustment' | 'processing' | 'result';
type CalibrationPoint = 'bookletA' | 'q1a' | 'q1e' | 'q52a';

interface Point {
    x: number;
    y: number;
}

interface OMRFileUploadProps {
    onComplete: (result: any, imageUri: string) => void;
    onCancel: () => void;
}

const CALIBRATION_STEPS: { key: CalibrationPoint; label: string }[] = [
    { key: 'bookletA', label: 'Kitapcik A sikkina dokun' },
    { key: 'q1a', label: 'Soru 1 - A sikkina dokun' },
    { key: 'q1e', label: 'Soru 1 - E sikkina dokun' },
    { key: 'q52a', label: 'Soru 52 - A sikkina dokun' },
];

export default function OMRFileUpload({ onComplete, onCancel }: OMRFileUploadProps) {
    const { token } = useAuth();

    const [step, setStep] = useState<Step>('select');
    const [imageUri, setImageUri] = useState<string | null>(null);
    const [correctedUri, setCorrectedUri] = useState<string | null>(null);
    const [imageDimensions, setImageDimensions] = useState({ width: 0, height: 0 });
    const [displayDimensions, setDisplayDimensions] = useState({ width: 0, height: 0 });
    const [processing, setProcessing] = useState(false);
    const [result, setResult] = useState<any>(null);

    // Perspective
    const [corners, setCorners] = useState<Point[]>([]);
    const [selectingCorner, setSelectingCorner] = useState(0);

    // Calibration
    const [calibrationIndex, setCalibrationIndex] = useState(0);
    const [calibrationPoints, setCalibrationPoints] = useState<Partial<Record<CalibrationPoint, Point>>>({});

    // Adjustment tuning
    const [vSpacingAdjust, setVSpacingAdjust] = useState(1.0);
    const [hSpacingAdjust, setHSpacingAdjust] = useState(1.0);
    const [templateName, setTemplateName] = useState('Kalibrasyon 1');

    // Pick image
    const pickImage = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: ['image/*'],
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets?.[0]) {
                const uri = result.assets[0].uri;
                setImageUri(uri);

                Image.getSize(uri, (w, h) => {
                    setImageDimensions({ width: w, height: h });
                    // Auto detect corners
                    autoDetectCorners(uri);
                });
            }
        } catch (error) {
            Alert.alert('Hata', 'Dosya secilemedi');
        }
    };

    // Auto detect corners from backend
    const autoDetectCorners = async (uri: string) => {
        setProcessing(true);
        setStep('perspective');

        try {
            const manipResult = await ImageManipulator.manipulateAsync(
                uri,
                [{ resize: { width: 1200 } }],
                { base64: true, format: ImageManipulator.SaveFormat.JPEG }
            );

            const response = await fetch(`${API_URL}/omr/detect-corners`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ imageBase64: manipResult.base64 }),
            });

            const data = await response.json();

            if (data.success && data.corners) {
                setCorners(data.corners);
                setSelectingCorner(4);
                // Auto apply perspective correction
                await applyPerspective(uri, data.corners);
            } else {
                Alert.alert('Bilgi', 'Koseler otomatik bulunamadi. Manuel secin veya atlayin.');
            }
        } catch (error) {
            console.error('Corner detection error:', error);
        } finally {
            setProcessing(false);
        }
    };

    // Apply perspective correction
    const applyPerspective = async (uri: string, cornerPoints: Point[]) => {
        setProcessing(true);
        try {
            const manipResult = await ImageManipulator.manipulateAsync(
                uri,
                [],
                { base64: true, format: ImageManipulator.SaveFormat.JPEG }
            );

            const response = await fetch(`${API_URL}/omr/perspective-correct`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageBase64: manipResult.base64,
                    corners: cornerPoints,
                }),
            });

            const data = await response.json();

            if (data.success && data.correctedImageBase64) {
                const corrected = `data:image/jpeg;base64,${data.correctedImageBase64}`;
                setCorrectedUri(corrected);
                setImageDimensions({ width: data.width, height: data.height });
            }

            // Move to calibration
            setStep('calibration');
            setCalibrationIndex(0);
        } catch (error) {
            console.error('Perspective error:', error);
            setStep('calibration');
        } finally {
            setProcessing(false);
        }
    };

    // Handle image touch
    const handleImageTouch = (event: any) => {
        if (!displayDimensions.width || !imageDimensions.width) return;

        const { locationX, locationY } = event.nativeEvent;
        const scaleX = imageDimensions.width / displayDimensions.width;
        const scaleY = imageDimensions.height / displayDimensions.height;
        const point = { x: locationX * scaleX, y: locationY * scaleY };

        if (step === 'perspective' && selectingCorner < 4) {
            const newCorners = [...corners, point];
            setCorners(newCorners);
            setSelectingCorner(selectingCorner + 1);

            if (newCorners.length === 4) {
                applyPerspective(imageUri!, newCorners);
            }
        } else if (step === 'calibration' && calibrationIndex < 4) {
            const key = CALIBRATION_STEPS[calibrationIndex].key;
            setCalibrationPoints(prev => ({ ...prev, [key]: point }));

            if (calibrationIndex < 3) {
                setCalibrationIndex(calibrationIndex + 1);
            } else {
                // All 4 points collected, go to adjustment step
                setCalibrationIndex(4);
                setStep('adjustment');
            }
        }
    };

    // Skip perspective
    const skipPerspective = () => {
        setStep('calibration');
        setCalibrationIndex(0);
    };

    // Process image
    const processImage = async () => {
        const currentUri = correctedUri || imageUri;
        if (!currentUri || !token) return;

        setStep('processing');
        setProcessing(true);

        try {
            const manipResult = await ImageManipulator.manipulateAsync(
                currentUri,
                [{ resize: { width: 1200 } }],
                { base64: true, format: ImageManipulator.SaveFormat.JPEG, compress: 0.8 }
            );

            // Calculate grid from calibration points
            const calibration = calculateCalibration();

            // IMPORTANT: Scale calibration coordinates to match resized image (1200px width)
            // The original calibration was based on imageDimensions, but we resize to 1200px
            const scaleX = 1200 / imageDimensions.width;
            const scaleY = (1200 * (imageDimensions.height / imageDimensions.width)) / imageDimensions.height;

            let scaledCalibration = null;
            if (calibration) {
                const grid = calibration.calculatedGrid;
                scaledCalibration = {
                    calculatedGrid: {
                        columns: grid.columns.map((col: any) => ({
                            startX: col.startX * scaleX,
                            questions: col.questions,
                        })),
                        startY: grid.startY * scaleY,
                        bubbleSize: grid.bubbleSize * Math.min(scaleX, scaleY),
                        verticalSpacing: grid.verticalSpacing * scaleY,
                        horizontalSpacing: grid.horizontalSpacing * scaleX,
                        skewPerRow: (grid.skewPerRow || 0) * scaleX,
                        bookletPosition: grid.bookletPosition ? {
                            x: grid.bookletPosition.x * scaleX,
                            y: grid.bookletPosition.y * scaleY,
                        } : { x: 0, y: 0 },
                    },
                };
                console.log('[OMR] Sending scaled calibration:', scaledCalibration);
            }

            const response = await fetch(`${API_URL}/omr/process-image`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    imageBase64: manipResult.base64,
                    calibration: scaledCalibration,
                }),
            });

            if (!response.ok) throw new Error('Islem hatasi');

            const data = await response.json();

            setResult({
                answers: data.result.answers,
                quality: data.result.quality,
                booklet: data.result.booklet,
            });
            setStep('result');
        } catch (error: any) {
            Alert.alert('Hata', error.message);
            setStep('calibration');
        } finally {
            setProcessing(false);
        }
    };

    // Calculate calibration grid for single column 52-question form
    const calculateCalibration = () => {
        const pts = calibrationPoints;
        if (!pts.q1a || !pts.q1e || !pts.q52a) return null;

        const baseHSpacing = (pts.q1e.x - pts.q1a.x) / 4;
        const baseVSpacing = (pts.q52a.y - pts.q1a.y) / 51;
        const baseSkewPerRow = (pts.q52a.x - pts.q1a.x) / 51;

        // Apply user adjustments
        const hSpacing = baseHSpacing * hSpacingAdjust;
        const vSpacing = baseVSpacing * vSpacingAdjust;
        const skewPerRow = baseSkewPerRow * hSpacingAdjust;
        const bubbleSize = Math.min(hSpacing, vSpacing) * 0.7;

        return {
            calculatedGrid: {
                columns: [
                    { startX: pts.q1a.x, questions: 52 },
                ],
                startY: pts.q1a.y,
                bubbleSize,
                verticalSpacing: vSpacing,
                horizontalSpacing: hSpacing,
                skewPerRow,
                bookletPosition: pts.bookletA || { x: 0, y: 0 },
            },
        };
    };

    const handleConfirm = () => {
        if (result && imageUri) {
            onComplete({
                answers: result.answers.map((a: any) => a.answer || null),
                rawResults: result.answers,
                confidence: result.quality?.overall || 0.8,
                booklet: result.booklet,
                processedAt: new Date(),
            }, correctedUri || imageUri);
        }
    };

    const onImageLayout = (e: any) => {
        const { width, height } = e.nativeEvent.layout;
        setDisplayDimensions({ width, height });
    };

    const currentImage = correctedUri || imageUri;
    const cornerLabels = ['Sol-Ust', 'Sag-Ust', 'Sag-Alt', 'Sol-Alt'];

    // ============ RENDER ============

    // Step: Select
    if (step === 'select') {
        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={onCancel}><Text style={styles.link}>Iptal</Text></TouchableOpacity>
                    <Text style={styles.title}>OMR Tarama</Text>
                    <View style={{ width: 50 }} />
                </View>
                <View style={styles.center}>
                    <Text style={styles.bigIcon}>📋</Text>
                    <Text style={styles.heading}>Optik Form Yukle</Text>
                    <TouchableOpacity style={styles.primaryBtn} onPress={pickImage}>
                        <Text style={styles.primaryBtnText}>Dosya Sec</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    // Step: Perspective
    if (step === 'perspective') {
        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { setStep('select'); setImageUri(null); setCorners([]); }}>
                        <Text style={styles.link}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>Perspektif</Text>
                    <TouchableOpacity onPress={skipPerspective}><Text style={styles.link}>Atla</Text></TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={styles.scroll}>
                    <View style={styles.infoBox}>
                        <Text style={styles.infoText}>
                            {processing ? 'Koseler tespit ediliyor...' :
                                selectingCorner < 4 ? `${selectingCorner + 1}/4: ${cornerLabels[selectingCorner]} koseye dokun` :
                                    'Koseler secildi! Perspektif duzeltiliyor...'}
                        </Text>
                    </View>

                    <TouchableOpacity activeOpacity={1} onPress={handleImageTouch}>
                        <Image
                            source={{ uri: currentImage! }}
                            style={styles.image}
                            resizeMode="contain"
                            onLayout={onImageLayout}
                        />
                        {corners.length > 0 && displayDimensions.width > 0 && (
                            <View style={[styles.overlay, { width: displayDimensions.width, height: displayDimensions.height }]}>
                                {corners.map((c, i) => {
                                    const x = (c.x / imageDimensions.width) * displayDimensions.width;
                                    const y = (c.y / imageDimensions.height) * displayDimensions.height;
                                    return (
                                        <View key={i} style={[styles.marker, { left: x - 15, top: y - 15 }]}>
                                            <Text style={styles.markerText}>{i + 1}</Text>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </TouchableOpacity>

                    {processing && <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 20 }} />}

                    <View style={styles.row}>
                        <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setCorners([]); setSelectingCorner(0); }}>
                            <Text style={styles.secondaryBtnText}>Sifirla</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </View>
        );
    }

    // Step: Calibration
    if (step === 'calibration') {
        const currentStep = CALIBRATION_STEPS[Math.min(calibrationIndex, 3)];

        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { setStep('perspective'); setCalibrationPoints({}); setCalibrationIndex(0); }}>
                        <Text style={styles.link}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>Kalibrasyon</Text>
                    <View style={{ width: 50 }} />
                </View>

                <ScrollView contentContainerStyle={styles.scroll}>
                    {/* Progress dots */}
                    <View style={styles.progressRow}>
                        {CALIBRATION_STEPS.map((s, i) => (
                            <View key={s.key} style={[
                                styles.progressDot,
                                calibrationPoints[s.key] ? styles.progressComplete :
                                    i === calibrationIndex ? styles.progressActive : null
                            ]} />
                        ))}
                    </View>

                    <View style={styles.infoBox}>
                        <Text style={styles.infoText}>{currentStep.label}</Text>
                    </View>

                    <TouchableOpacity activeOpacity={1} onPress={handleImageTouch}>
                        <Image
                            source={{ uri: currentImage! }}
                            style={styles.image}
                            resizeMode="contain"
                            onLayout={onImageLayout}
                        />
                        {displayDimensions.width > 0 && (
                            <View style={[styles.overlay, { width: displayDimensions.width, height: displayDimensions.height }]}>
                                {Object.entries(calibrationPoints).map(([key, point]) => {
                                    if (!point) return null;
                                    const x = (point.x / imageDimensions.width) * displayDimensions.width;
                                    const y = (point.y / imageDimensions.height) * displayDimensions.height;
                                    return (
                                        <View key={key} style={[styles.calibMarker, { left: x - 6, top: y - 6 }]}>
                                            <Text style={styles.calibMarkerText}></Text>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </TouchableOpacity>

                    <View style={styles.row}>
                        <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setCalibrationPoints({}); setCalibrationIndex(0); }}>
                            <Text style={styles.secondaryBtnText}>Sifirla</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </View>
        );
    }

    // Step: Adjustment (Fine-tune)
    if (step === 'adjustment') {
        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { setStep('calibration'); setCalibrationIndex(0); }}>
                        <Text style={styles.link}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>Ince Ayar</Text>
                    <View style={{ width: 50 }} />
                </View>

                <ScrollView contentContainerStyle={styles.scroll}>
                    <View style={styles.infoBox}>
                        <Text style={styles.infoText}>Kirmizi daireler bubblelari gosteriyor. Ayarla ve hizala.</Text>
                    </View>

                    {/* Image with Grid Overlay */}
                    <View style={{ position: 'relative' }}>
                        <Image
                            source={{ uri: currentImage! }}
                            style={styles.image}
                            resizeMode="contain"
                            onLayout={onImageLayout}
                        />
                        {displayDimensions.width > 0 && calibrationPoints.q1a && calibrationPoints.q1e && calibrationPoints.q52a && (
                            <View style={[styles.overlay, { width: displayDimensions.width, height: displayDimensions.height }]}>
                                {/* Render bubble grid preview */}
                                {(() => {
                                    const pts = calibrationPoints;
                                    const baseHSpacing = (pts.q1e!.x - pts.q1a!.x) / 4;
                                    const baseVSpacing = (pts.q52a!.y - pts.q1a!.y) / 51;
                                    const baseSkew = (pts.q52a!.x - pts.q1a!.x) / 51;

                                    const hSpacing = baseHSpacing * hSpacingAdjust;
                                    const vSpacing = baseVSpacing * vSpacingAdjust;
                                    const skew = baseSkew * hSpacingAdjust;

                                    const scaleX = displayDimensions.width / imageDimensions.width;
                                    const scaleY = displayDimensions.height / imageDimensions.height;

                                    const bubbles: React.ReactNode[] = [];
                                    const rowsToShow = 15; // Show first 15 rows

                                    for (let row = 0; row < rowsToShow; row++) {
                                        const skewOffset = row * skew;
                                        const y = (pts.q1a!.y + row * vSpacing) * scaleY;

                                        for (let opt = 0; opt < 5; opt++) {
                                            const x = (pts.q1a!.x + skewOffset + opt * hSpacing) * scaleX;
                                            bubbles.push(
                                                <View
                                                    key={`${row}-${opt}`}
                                                    style={[
                                                        styles.gridBubble,
                                                        { left: x - 5, top: y - 5 }
                                                    ]}
                                                />
                                            );
                                        }
                                    }

                                    // Show row 52 (last row) in green
                                    const row51 = 51;
                                    const skewOffset52 = row51 * skew;
                                    const y52 = (pts.q1a!.y + row51 * vSpacing) * scaleY;
                                    for (let opt = 0; opt < 5; opt++) {
                                        const x = (pts.q1a!.x + skewOffset52 + opt * hSpacing) * scaleX;
                                        bubbles.push(
                                            <View
                                                key={`52-${opt}`}
                                                style={[
                                                    styles.gridBubbleLast,
                                                    { left: x - 5, top: y52 - 5 }
                                                ]}
                                            />
                                        );
                                    }

                                    return bubbles;
                                })()}
                            </View>
                        )}
                    </View>

                    {/* Adjustment Controls */}
                    <View style={styles.adjustmentCard}>
                        <Text style={styles.adjustmentLabel}>Dikey Ayar (Satir araligi)</Text>
                        <View style={styles.adjustmentRow}>
                            <TouchableOpacity
                                style={styles.adjustBtn}
                                onPress={() => setVSpacingAdjust(v => Math.max(0.8, v - 0.01))}
                            >
                                <Text style={styles.adjustBtnText}>-</Text>
                            </TouchableOpacity>
                            <Text style={styles.adjustValue}>{(vSpacingAdjust * 100).toFixed(0)}%</Text>
                            <TouchableOpacity
                                style={styles.adjustBtn}
                                onPress={() => setVSpacingAdjust(v => Math.min(1.2, v + 0.01))}
                            >
                                <Text style={styles.adjustBtnText}>+</Text>
                            </TouchableOpacity>
                        </View>

                        <Text style={[styles.adjustmentLabel, { marginTop: 16 }]}>Yatay Ayar (Sik araligi)</Text>
                        <View style={styles.adjustmentRow}>
                            <TouchableOpacity
                                style={styles.adjustBtn}
                                onPress={() => setHSpacingAdjust(v => Math.max(0.8, v - 0.01))}
                            >
                                <Text style={styles.adjustBtnText}>-</Text>
                            </TouchableOpacity>
                            <Text style={styles.adjustValue}>{(hSpacingAdjust * 100).toFixed(0)}%</Text>
                            <TouchableOpacity
                                style={styles.adjustBtn}
                                onPress={() => setHSpacingAdjust(v => Math.min(1.2, v + 0.01))}
                            >
                                <Text style={styles.adjustBtnText}>+</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={styles.resetBtn}
                            onPress={() => { setVSpacingAdjust(1.0); setHSpacingAdjust(1.0); }}
                        >
                            <Text style={styles.resetBtnText}>Varsayilana Sifirla</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Template Name */}
                    <View style={styles.templateInputCard}>
                        <Text style={styles.adjustmentLabel}>Kalibrasyon Adi</Text>
                        <TextInput
                            style={styles.templateInput}
                            value={templateName}
                            onChangeText={setTemplateName}
                            placeholder="Kalibrasyon adi..."
                            placeholderTextColor="#9ca3af"
                        />
                    </View>

                    <View style={styles.row}>
                        <TouchableOpacity style={styles.secondaryBtn} onPress={() => { setStep('calibration'); setCalibrationIndex(0); }}>
                            <Text style={styles.secondaryBtnText}>Tekrar Kalibre Et</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.primaryBtn} onPress={processImage}>
                            <Text style={styles.primaryBtnText}>Isle</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </View>
        );
    }

    // Step: Processing
    if (step === 'processing') {
        return (
            <View style={[styles.container, styles.center]}>
                <ActivityIndicator size="large" color="#3b82f6" />
                <Text style={styles.processingText}>Form isleniyor...</Text>
            </View>
        );
    }

    // Step: Result
    if (step === 'result' && result) {
        const answered = result.answers.filter((a: any) => a.answer).length;
        const total = result.answers.length;

        return (
            <View style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => { setStep('calibration'); setResult(null); }}>
                        <Text style={styles.link}>Geri</Text>
                    </TouchableOpacity>
                    <Text style={styles.title}>Sonuclar</Text>
                    <View style={{ width: 50 }} />
                </View>

                <ScrollView contentContainerStyle={styles.scroll}>
                    <View style={styles.successBox}>
                        <Text style={styles.successText}>Tarama basarili! {answered}/{total} soru okundu</Text>
                    </View>

                    <View style={styles.statsRow}>
                        <View style={styles.statBox}><Text style={styles.statVal}>{answered}</Text><Text style={styles.statLbl}>Cevaplanan</Text></View>
                        <View style={styles.statBox}><Text style={styles.statVal}>{total - answered}</Text><Text style={styles.statLbl}>Bos</Text></View>
                        <View style={styles.statBox}><Text style={styles.statVal}>{result.booklet || 'A'}</Text><Text style={styles.statLbl}>Kitapcik</Text></View>
                    </View>

                    <Text style={styles.sectionTitle}>Cevaplar</Text>
                    <View style={styles.answersGrid}>
                        {result.answers.map((a: any, i: number) => (
                            <View key={i} style={styles.answerBox}>
                                <Text style={styles.answerQ}>{a.question}</Text>
                                <Text style={[styles.answerA, !a.answer && styles.answerEmpty]}>{a.answer || '-'}</Text>
                            </View>
                        ))}
                    </View>

                    <TouchableOpacity style={styles.primaryBtn} onPress={handleConfirm}>
                        <Text style={styles.primaryBtnText}>Onayla</Text>
                    </TouchableOpacity>
                </ScrollView>
            </View>
        );
    }

    return null;
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#f5f5f5' },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 50, paddingBottom: 16, paddingHorizontal: 16, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e5e5' },
    title: { fontSize: 18, fontWeight: '600', color: '#111' },
    link: { fontSize: 16, color: '#3b82f6' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    bigIcon: { fontSize: 64, marginBottom: 16 },
    heading: { fontSize: 24, fontWeight: 'bold', marginBottom: 24 },
    scroll: { padding: 16 },
    infoBox: { backgroundColor: '#dbeafe', padding: 12, borderRadius: 8, marginBottom: 12 },
    infoText: { color: '#1e40af', textAlign: 'center', fontSize: 14 },
    image: { width: SCREEN_WIDTH - 32, height: (SCREEN_WIDTH - 32) * 1.4, backgroundColor: '#e5e5e5', borderRadius: 8 },
    overlay: { position: 'absolute', top: 0, left: 0 },
    marker: { position: 'absolute', width: 30, height: 30, borderRadius: 15, backgroundColor: '#22c55e', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#fff' },
    markerText: { color: '#fff', fontWeight: 'bold' },
    calibMarker: { position: 'absolute', width: 12, height: 12, borderRadius: 6, backgroundColor: '#ef4444', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#fff' },
    calibMarkerText: { color: '#fff', fontSize: 6, fontWeight: 'bold' },
    progressRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 12 },
    progressDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#d1d5db' },
    progressActive: { backgroundColor: '#3b82f6' },
    progressComplete: { backgroundColor: '#22c55e' },
    row: { flexDirection: 'row', gap: 12, marginTop: 16 },
    primaryBtn: { flex: 1, backgroundColor: '#3b82f6', paddingVertical: 16, borderRadius: 8, alignItems: 'center' },
    primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    secondaryBtn: { flex: 1, backgroundColor: '#e5e5e5', paddingVertical: 16, borderRadius: 8, alignItems: 'center' },
    secondaryBtnText: { color: '#333', fontSize: 16, fontWeight: '600' },
    processingText: { marginTop: 16, fontSize: 16, color: '#666' },
    successBox: { backgroundColor: '#d1fae5', padding: 16, borderRadius: 8, marginBottom: 16 },
    successText: { color: '#065f46', fontSize: 16, fontWeight: '600', textAlign: 'center' },
    statsRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
    statBox: { flex: 1, backgroundColor: '#fff', padding: 16, borderRadius: 8, alignItems: 'center' },
    statVal: { fontSize: 24, fontWeight: 'bold' },
    statLbl: { fontSize: 12, color: '#666', marginTop: 4 },
    sectionTitle: { fontSize: 16, fontWeight: '600', marginBottom: 12 },
    answersGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 24 },
    answerBox: { width: '18%', backgroundColor: '#fff', padding: 8, borderRadius: 6, alignItems: 'center' },
    answerQ: { fontSize: 10, color: '#666' },
    answerA: { fontSize: 16, fontWeight: 'bold', color: '#3b82f6' },
    answerEmpty: { color: '#ccc' },
    // Adjustment styles
    adjustmentCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, marginTop: 16 },
    adjustmentLabel: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 8 },
    adjustmentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
    adjustBtn: { width: 44, height: 44, backgroundColor: '#e5e7eb', borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
    adjustBtnText: { fontSize: 24, fontWeight: 'bold', color: '#374151' },
    adjustValue: { fontSize: 18, fontWeight: '600', width: 60, textAlign: 'center', color: '#111' },
    resetBtn: { marginTop: 16, alignSelf: 'center' },
    resetBtnText: { fontSize: 14, color: '#3b82f6' },
    templateInputCard: { backgroundColor: '#fff', padding: 16, borderRadius: 12, marginTop: 16 },
    templateInput: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, padding: 12, fontSize: 16, color: '#111', backgroundColor: '#fff' },
    // Grid bubble overlay
    gridBubble: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: '#ef4444', backgroundColor: 'transparent' },
    gridBubbleLast: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 2, borderColor: '#22c55e', backgroundColor: 'transparent' },
});
