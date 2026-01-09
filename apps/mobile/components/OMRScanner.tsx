/**
 * OMRScanner Component
 * Camera-based and file-based OMR form scanning with backend processing
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { CameraView, CameraType, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import * as DocumentPicker from 'expo-document-picker';
import { useAuth } from '@/context/AuthContext';

interface OMRScannerProps {
  onScanComplete: (result: any, imageUri: string) => void;
  onCancel: () => void;
  config?: any;
  template?: any;
  mode?: 'camera' | 'gallery';
}

export default function OMRScanner({
  onScanComplete,
  onCancel,
  template,
  mode = 'camera',
}: OMRScannerProps) {
  const { token } = useAuth();
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [isProcessing, setIsProcessing] = useState(false);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [facing, setFacing] = useState<CameraType>('back');

  // Request camera permission on mount (only for camera mode)
  useEffect(() => {
    if (mode === 'camera' && !permission?.granted) {
      requestPermission();
    }
  }, [permission, mode]);

  // Open image picker for gallery mode
  useEffect(() => {
    if (mode === 'gallery') {
      pickImageFromGallery();
    }
  }, [mode]);

  const pickImageFromGallery = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setCapturedImage(result.assets[0].uri);
      } else {
        // User cancelled, go back
        onCancel();
      }
    } catch (error) {
      console.error('Document picker error:', error);
      Alert.alert('Hata', 'Görüntü seçilemedi');
      onCancel();
    }
  };

  const takePicture = async () => {
    if (!cameraRef.current || isProcessing) return;

    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.8,
        base64: false,
      });

      if (photo?.uri) {
        setCapturedImage(photo.uri);
      }
    } catch (error) {
      console.error('Camera error:', error);
      Alert.alert('Hata', 'Fotoğraf çekilemedi');
    }
  };

  const processImage = async () => {
    if (!capturedImage || !token) return;

    setIsProcessing(true);

    try {
      // Convert to Base64 with resize for faster upload
      const manipResult = await ImageManipulator.manipulateAsync(
        capturedImage,
        [{ resize: { width: 1200 } }],
        { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );

      if (!manipResult.base64) {
        throw new Error('Base64 dönüşümü başarısız');
      }

      // Send to backend for processing
      const apiUrl = process.env.EXPO_PUBLIC_API_URL;
      const response = await fetch(`${apiUrl}/api/omr/process-image`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          imageBase64: manipResult.base64,
          templateId: template?.id || 'standard-52q',
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.message || 'İşleme hatası');
      }

      const data = await response.json();

      // Pass result to parent
      onScanComplete(
        {
          answers: data.result.answers.map((a: any) => a.answer || null),
          rawResults: [],
          confidence: data.result.quality.overall,
          multipleAnswers: [],
          noAnswer: data.result.answers
            .filter((a: any) => !a.answer)
            .map((a: any) => a.question - 1),
          processedAt: new Date(),
        },
        capturedImage
      );
    } catch (error: any) {
      console.error('Processing error:', error);
      Alert.alert('Hata', error.message || 'Görüntü işlenemedi');
    } finally {
      setIsProcessing(false);
    }
  };

  const retakePhoto = () => {
    setCapturedImage(null);
    // If in gallery mode, open picker again
    if (mode === 'gallery') {
      pickImageFromGallery();
    }
  };

  // For gallery mode, skip camera permission checks
  if (mode === 'gallery') {
    // If no image selected yet, show loading
    if (!capturedImage) {
      return (
        <View style={styles.container}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Görüntü seçiliyor...</Text>
        </View>
      );
    }
  } else {
    // Camera mode - check permissions
    // Permission loading
    if (!permission) {
      return (
        <View style={styles.container}>
          <ActivityIndicator size="large" color="#3B82F6" />
        </View>
      );
    }

    // Permission not granted
    if (!permission.granted) {
      return (
        <View style={styles.permissionContainer}>
          <Text style={styles.icon}>📷</Text>
          <Text style={styles.title}>Kamera İzni Gerekli</Text>
          <Text style={styles.subtitle}>
            OMR taraması için kamera erişimine izin vermeniz gerekmektedir.
          </Text>
          <TouchableOpacity style={styles.button} onPress={requestPermission}>
            <Text style={styles.buttonText}>İzin Ver</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.cancelButton} onPress={onCancel}>
            <Text style={styles.cancelButtonText}>Geri Dön</Text>
          </TouchableOpacity>
        </View>
      );
    }
  }

  // Preview mode - show captured image
  if (capturedImage) {
    return (
      <View style={styles.container}>
        <Image source={{ uri: capturedImage }} style={styles.preview} />

        {/* Overlay with actions */}
        <View style={styles.previewOverlay}>
          <Text style={styles.previewTitle}>Fotoğraf Önizleme</Text>
          <Text style={styles.previewHint}>
            Form doğru görünüyorsa "İşle" butonuna basın
          </Text>
        </View>

        {/* Action buttons */}
        <View style={styles.previewActions}>
          <TouchableOpacity
            style={styles.retakeButton}
            onPress={retakePhoto}
            disabled={isProcessing}
          >
            <Text style={styles.retakeButtonText}>
              {mode === 'gallery' ? 'Başka Seç' : 'Yeniden Çek'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.processButton, isProcessing && styles.buttonDisabled]}
            onPress={processImage}
            disabled={isProcessing}
          >
            {isProcessing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.processButtonText}>İşle</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Cancel button */}
        <TouchableOpacity style={styles.floatingCancel} onPress={onCancel}>
          <Text style={styles.floatingCancelText}>İptal</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Camera view
  return (
    <View style={styles.container}>
      <CameraView
        ref={cameraRef}
        style={styles.camera}
        facing={facing}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onCancel}>
            <Text style={styles.headerButton}>İptal</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>OMR Tarama</Text>
          <TouchableOpacity
            onPress={() => setFacing(facing === 'back' ? 'front' : 'back')}
          >
            <Text style={styles.headerButton}>🔄</Text>
          </TouchableOpacity>
        </View>

        {/* Guide overlay */}
        <View style={styles.guideContainer}>
          <View style={styles.guideFrame}>
            <View style={[styles.corner, styles.topLeft]} />
            <View style={[styles.corner, styles.topRight]} />
            <View style={[styles.corner, styles.bottomLeft]} />
            <View style={[styles.corner, styles.bottomRight]} />
          </View>
          <Text style={styles.guideText}>
            Formu çerçeveye hizalayın
          </Text>
        </View>

        {/* Capture button */}
        <View style={styles.captureContainer}>
          <TouchableOpacity style={styles.captureButton} onPress={takePicture}>
            <View style={styles.captureButtonInner} />
          </TouchableOpacity>
        </View>
      </CameraView>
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
  loadingText: {
    color: '#fff',
    fontSize: 16,
    marginTop: 16,
  },
  camera: {
    flex: 1,
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  icon: {
    fontSize: 64,
    marginBottom: 24,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
    marginBottom: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: '#9ca3af',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  button: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 8,
    marginBottom: 16,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  cancelButton: {
    paddingHorizontal: 32,
    paddingVertical: 14,
  },
  cancelButtonText: {
    color: '#9ca3af',
    fontSize: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 50,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fff',
  },
  headerButton: {
    fontSize: 16,
    color: '#3b82f6',
  },
  guideContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  guideFrame: {
    width: '85%',
    aspectRatio: 0.707, // A4 ratio
    borderWidth: 2,
    borderColor: 'rgba(59, 130, 246, 0.5)',
    borderRadius: 8,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderColor: '#3b82f6',
  },
  topLeft: {
    top: -2,
    left: -2,
    borderTopWidth: 4,
    borderLeftWidth: 4,
  },
  topRight: {
    top: -2,
    right: -2,
    borderTopWidth: 4,
    borderRightWidth: 4,
  },
  bottomLeft: {
    bottom: -2,
    left: -2,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
  },
  bottomRight: {
    bottom: -2,
    right: -2,
    borderBottomWidth: 4,
    borderRightWidth: 4,
  },
  guideText: {
    color: '#fff',
    fontSize: 14,
    marginTop: 16,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 1, height: 1 },
    textShadowRadius: 2,
  },
  captureContainer: {
    alignItems: 'center',
    paddingBottom: 40,
  },
  captureButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  captureButtonInner: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#fff',
  },
  preview: {
    flex: 1,
    width: '100%',
  },
  previewOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingTop: 60,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#fff',
    marginBottom: 8,
  },
  previewHint: {
    fontSize: 14,
    color: '#9ca3af',
    textAlign: 'center',
  },
  previewActions: {
    position: 'absolute',
    bottom: 40,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
  },
  retakeButton: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  retakeButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  processButton: {
    flex: 1,
    backgroundColor: '#3b82f6',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  processButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  floatingCancel: {
    position: 'absolute',
    top: 50,
    left: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 20,
  },
  floatingCancelText: {
    color: '#fff',
    fontSize: 14,
  },
});
