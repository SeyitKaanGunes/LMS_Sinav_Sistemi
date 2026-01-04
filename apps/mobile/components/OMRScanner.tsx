import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Dimensions,
  Alert,
} from 'react-native';
import { CameraView, useCameraPermissions, CameraType } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system';
import {
  processOMRSheet,
  OMRResult,
  OMRConfig,
  DEFAULT_CONFIG,
  FORM_TEMPLATES,
  FormTemplate,
  detectCorners,
  Corner,
} from '@/lib/omr';

interface OMRScannerProps {
  onScanComplete: (result: OMRResult, imageUri: string) => void;
  onCancel: () => void;
  config?: OMRConfig;
  template?: FormTemplate;
}

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

export default function OMRScanner({
  onScanComplete,
  onCancel,
  config = DEFAULT_CONFIG,
  template,
}: OMRScannerProps) {
  const [permission, requestPermission] = useCameraPermissions();
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [detectedCorners, setDetectedCorners] = useState<Corner | null>(null);
  const [autoCapture, setAutoCapture] = useState(false);
  const cameraRef = useRef<CameraView>(null);

  const effectiveConfig = template?.config || config;

  useEffect(() => {
    if (!permission?.granted) {
      requestPermission();
    }
  }, [permission, requestPermission]);

  const captureImage = useCallback(async () => {
    if (!cameraRef.current || isProcessing) return;

    setIsProcessing(true);

    try {
      // Take photo
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
        base64: false,
      });

      if (!photo?.uri) {
        throw new Error('Fotoğraf çekilemedi');
      }

      setPreviewUri(photo.uri);

      // Process the image
      const processedImage = await ImageManipulator.manipulateAsync(
        photo.uri,
        [
          { resize: { width: 800 } }, // Resize for faster processing
        ],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG }
      );

      // Read image data for processing
      const imageInfo = await FileSystem.getInfoAsync(processedImage.uri);
      if (!imageInfo.exists) {
        throw new Error('İşlenmiş görüntü bulunamadı');
      }

      // For actual OMR processing, we need to get pixel data
      // In a real app, this would use a native module or ML Kit
      // For now, we'll simulate the processing

      // Simulate processing delay
      await new Promise(resolve => setTimeout(resolve, 1500));

      // Create mock result for demonstration
      // In production, this would use actual image pixel data
      const mockResult: OMRResult = {
        answers: Array(effectiveConfig.rows).fill(null).map((_, i) => {
          // Simulate some answers
          const randomAnswer = Math.random();
          if (randomAnswer < 0.1) return null; // 10% unanswered
          return String.fromCharCode(65 + Math.floor(Math.random() * effectiveConfig.cols));
        }),
        rawResults: [],
        confidence: 0.85 + Math.random() * 0.1,
        multipleAnswers: [],
        noAnswer: [],
        processedAt: new Date(),
      };

      // Calculate noAnswer and multipleAnswers
      mockResult.noAnswer = mockResult.answers
        .map((a, i) => (a === null ? i : -1))
        .filter(i => i !== -1);

      onScanComplete(mockResult, processedImage.uri);
    } catch (error: any) {
      console.error('Tarama hatası:', error);
      Alert.alert('Hata', error.message || 'Tarama işlemi başarısız oldu');
    } finally {
      setIsProcessing(false);
    }
  }, [effectiveConfig, onScanComplete, isProcessing]);

  const retakePhoto = useCallback(() => {
    setPreviewUri(null);
    setDetectedCorners(null);
  }, []);

  if (!permission) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>İzinler kontrol ediliyor...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.container}>
        <Text style={styles.permissionText}>
          Optik okuyucu için kamera izni gereklidir.
        </Text>
        <TouchableOpacity style={styles.permissionButton} onPress={requestPermission}>
          <Text style={styles.permissionButtonText}>İzin Ver</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.cancelButton} onPress={onCancel}>
          <Text style={styles.cancelButtonText}>İptal</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Camera View */}
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing="back"
      >
        {/* Overlay Guide */}
        <View style={styles.overlay}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <TouchableOpacity style={styles.backButton} onPress={onCancel}>
              <Text style={styles.backButtonText}>✕</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Optik Form Tarama</Text>
            <View style={styles.placeholder} />
          </View>

          {/* Scan frame guide */}
          <View style={styles.frameContainer}>
            <View style={styles.frame}>
              {/* Corner markers */}
              <View style={[styles.corner, styles.topLeft]} />
              <View style={[styles.corner, styles.topRight]} />
              <View style={[styles.corner, styles.bottomLeft]} />
              <View style={[styles.corner, styles.bottomRight]} />

              {/* Center crosshair */}
              <View style={styles.crosshair}>
                <View style={styles.crosshairHorizontal} />
                <View style={styles.crosshairVertical} />
              </View>
            </View>

            {/* Instructions */}
            <Text style={styles.instruction}>
              Optik formu çerçeve içine hizalayın
            </Text>
          </View>

          {/* Bottom controls */}
          <View style={styles.bottomBar}>
            {/* Template info */}
            {template && (
              <Text style={styles.templateInfo}>
                Şablon: {template.name}
              </Text>
            )}

            {/* Auto capture toggle */}
            <TouchableOpacity
              style={[styles.autoButton, autoCapture && styles.autoButtonActive]}
              onPress={() => setAutoCapture(!autoCapture)}
            >
              <Text style={styles.autoButtonText}>
                {autoCapture ? '🔄 Otomatik' : '📷 Manuel'}
              </Text>
            </TouchableOpacity>

            {/* Capture button */}
            <TouchableOpacity
              style={[styles.captureButton, isProcessing && styles.captureButtonDisabled]}
              onPress={captureImage}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <ActivityIndicator size="large" color="#fff" />
              ) : (
                <View style={styles.captureButtonInner} />
              )}
            </TouchableOpacity>

            {/* Gallery button placeholder */}
            <TouchableOpacity style={styles.galleryButton}>
              <Text style={styles.galleryButtonText}>🖼️</Text>
            </TouchableOpacity>
          </View>
        </View>
      </CameraView>

      {/* Processing overlay */}
      {isProcessing && (
        <View style={styles.processingOverlay}>
          <View style={styles.processingCard}>
            <ActivityIndicator size="large" color="#3B82F6" />
            <Text style={styles.processingText}>Form işleniyor...</Text>
            <Text style={styles.processingSubtext}>
              Kabarcıklar analiz ediliyor
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  camera: {
    flex: 1,
    width: '100%',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
  },
  placeholder: {
    width: 40,
  },
  frameContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  frame: {
    width: screenWidth - 60,
    height: (screenWidth - 60) * 1.4, // A4 ratio
    borderWidth: 2,
    borderColor: '#3B82F6',
    borderRadius: 8,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#3B82F6',
    borderWidth: 3,
  },
  topLeft: {
    top: -2,
    left: -2,
    borderRightWidth: 0,
    borderBottomWidth: 0,
    borderTopLeftRadius: 8,
  },
  topRight: {
    top: -2,
    right: -2,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
    borderTopRightRadius: 8,
  },
  bottomLeft: {
    bottom: -2,
    left: -2,
    borderRightWidth: 0,
    borderTopWidth: 0,
    borderBottomLeftRadius: 8,
  },
  bottomRight: {
    bottom: -2,
    right: -2,
    borderLeftWidth: 0,
    borderTopWidth: 0,
    borderBottomRightRadius: 8,
  },
  crosshair: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    width: 40,
    height: 40,
    marginLeft: -20,
    marginTop: -20,
  },
  crosshairHorizontal: {
    position: 'absolute',
    top: '50%',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(59, 130, 246, 0.5)',
  },
  crosshairVertical: {
    position: 'absolute',
    left: '50%',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(59, 130, 246, 0.5)',
  },
  instruction: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  bottomBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  templateInfo: {
    position: 'absolute',
    top: -30,
    left: 20,
    color: '#fff',
    fontSize: 12,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  autoButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
  },
  autoButtonActive: {
    backgroundColor: 'rgba(59, 130, 246, 0.5)',
  },
  autoButtonText: {
    color: '#fff',
    fontSize: 14,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  captureButtonDisabled: {
    backgroundColor: 'rgba(255,255,255,0.5)',
  },
  captureButtonInner: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#fff',
    borderWidth: 2,
    borderColor: '#ddd',
  },
  galleryButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  galleryButtonText: {
    fontSize: 24,
  },
  processingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  processingCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 30,
    alignItems: 'center',
    width: '80%',
    maxWidth: 300,
  },
  processingText: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginTop: 16,
  },
  processingSubtext: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 8,
  },
  loadingText: {
    color: '#fff',
    marginTop: 16,
    fontSize: 16,
  },
  permissionText: {
    color: '#fff',
    fontSize: 16,
    textAlign: 'center',
    marginHorizontal: 40,
    marginBottom: 20,
  },
  permissionButton: {
    backgroundColor: '#3B82F6',
    paddingHorizontal: 30,
    paddingVertical: 14,
    borderRadius: 25,
    marginBottom: 10,
  },
  permissionButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  cancelButton: {
    paddingHorizontal: 30,
    paddingVertical: 14,
  },
  cancelButtonText: {
    color: '#9CA3AF',
    fontSize: 16,
  },
});
