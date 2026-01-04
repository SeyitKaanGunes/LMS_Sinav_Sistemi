/**
 * OMR Camera Screen  
 * Scan optical forms using device camera with expo-camera
 */

import React, { useState, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import { useLocale } from '@/context/LocaleContext';

export default function OMRCameraScreen() {
    const router = useRouter();
    const { t } = useLocale();
    const cameraRef = useRef<CameraView>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [permission, requestPermission] = useCameraPermissions();

    const handleCapture = async () => {
        if (!cameraRef.current) return;

        setIsProcessing(true);

        try {
            const photo = await cameraRef.current.takePictureAsync({
                quality: 0.8,
            });

            if (!photo) throw new Error('Failed to capture');

            router.push({
                pathname: '/omr/preview',
                params: { imageUri: photo.uri },
            });
        } catch (error: any) {
            Alert.alert(t('error'), error.message);
        } finally {
            setIsProcessing(false);
        }
    };

    if (!permission) {
        return (
            <View style={styles.container}>
                <ActivityIndicator size="large" color="#3b82f6" />
            </View>
        );
    }

    if (!permission.granted) {
        return (
            <View style={styles.container}>
                <Text style={styles.errorText}>Camera permission required</Text>
                <TouchableOpacity style={styles.button} onPress={requestPermission}>
                    <Text style={styles.buttonText}>Grant Permission</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <CameraView ref={cameraRef} style={styles.camera} facing="back">
                {/* Corner guides */}
                <View style={styles.overlay}>
                    <View style={styles.cornerTL} />
                    <View style={styles.cornerTR} />
                    <View style={styles.cornerBL} />
                    <View style={styles.cornerBR} />
                </View>
            </CameraView>

            {/* Controls */}
            <View style={styles.controls}>
                <TouchableOpacity
                    style={styles.cancelButton}
                    onPress={() => router.back()}
                    disabled={isProcessing}
                >
                    <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.captureButton, isProcessing && { opacity: 0.6 }]}
                    onPress={handleCapture}
                    disabled={isProcessing}
                >
                    {isProcessing ? (
                        <ActivityIndicator color="#fff" />
                    ) : (
                        <View style={styles.captureInner} />
                    )}
                </TouchableOpacity>

                <View style={{ width: 60 }} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#000' },
    camera: { flex: 1 },
    errorText: { color: '#ef4444', fontSize: 16, textAlign: 'center', marginBottom: 24 },
    button: { backgroundColor: '#3b82f6', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 },
    buttonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
    overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 120 },
    cornerTL: { position: 'absolute', top: 40, left: 40, width: 40, height: 40, borderTopWidth: 4, borderLeftWidth: 4, borderColor: '#22c55e' },
    cornerTR: { position: 'absolute', top: 40, right: 40, width: 40, height: 40, borderTopWidth: 4, borderRightWidth: 4, borderColor: '#22c55e' },
    cornerBL: { position: 'absolute', bottom: 40, left: 40, width: 40, height: 40, borderBottomWidth: 4, borderLeftWidth: 4, borderColor: '#22c55e' },
    cornerBR: { position: 'absolute', bottom: 40, right: 40, width: 40, height: 40, borderBottomWidth: 4, borderRightWidth: 4, borderColor: '#22c55e' },
    controls: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 120, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 40, backgroundColor: 'rgba(0,0,0,0.5)' },
    captureButton: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#3b82f6', justifyContent: 'center', alignItems: 'center', borderWidth: 4, borderColor: '#fff' },
    captureInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#fff' },
    cancelButton: { padding: 12 },
    cancelText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
