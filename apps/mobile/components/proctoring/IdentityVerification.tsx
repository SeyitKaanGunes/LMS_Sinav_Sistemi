import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { api } from '@/lib/api';

type Step = 'intro' | 'id-document' | 'face-capture' | 'review' | 'submitting';

interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string;
}

interface IdentityVerificationProps {
  attemptId: string;
  required?: boolean;
  onComplete: (referenceFaceUrl?: string) => void;
}

export default function IdentityVerification({
  attemptId,
  required = true,
  onComplete,
}: IdentityVerificationProps) {
  const [step, setStep] = useState<Step>('intro');
  const [idDocument, setIdDocument] = useState<PickedFile | null>(null);
  const [faceCapture, setFaceCapture] = useState<PickedFile | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const cameraRef = useRef<CameraView | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const canProceedToReview = useMemo(() => !!idDocument && !!faceCapture, [idDocument, faceCapture]);

  const pickIdDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) return;
      const file = result.assets?.[0];
      if (!file?.uri) return;

      setIdDocument({
        uri: file.uri,
        name: file.name || 'id-document.jpg',
        mimeType: file.mimeType || 'image/jpeg',
      });
      setStep('face-capture');
    } catch (e: any) {
      Alert.alert('Hata', e?.message || 'Kimlik belgesi seçilemedi');
    }
  };

  const captureFace = async () => {
    try {
      if (!cameraRef.current) return;
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.6,
        shutterSound: false,
        skipProcessing: true,
      });
      if (!photo?.uri) throw new Error('Fotoğraf alınamadı');

      setFaceCapture({
        uri: photo.uri,
        name: 'face-capture.jpg',
        mimeType: 'image/jpeg',
      });
      setStep('review');
    } catch (e: any) {
      Alert.alert('Hata', e?.message || 'Yüz fotoğrafı alınamadı');
    }
  };

  const submit = async () => {
    if (!idDocument || !faceCapture) return;
    setSubmitting(true);
    try {
      const data = await api.submitIdentityVerification(attemptId, {
        idDocument,
        faceCapture,
      });

      const referenceFaceUrl = data.verification?.faceCaptureUrl
        ? api.getFileUrl(data.verification.faceCaptureUrl)
        : undefined;

      onComplete(referenceFaceUrl);
    } catch (e: any) {
      Alert.alert('Hata', e?.message || 'Kimlik doğrulama gönderilemedi');
      setStep('review');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'intro') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Kimlik Doğrulama</Text>
        <Text style={styles.subtitle}>
          Sınava başlamadan önce kimliğinizi doğrulamamız gerekiyor.
        </Text>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Gerekenler</Text>
          <Text style={styles.cardItem}>- Fotoğraflı kimlik belgesi (görsel)</Text>
          <Text style={styles.cardItem}>- Ön kamera ile yüz fotoğrafı</Text>
        </View>

        <TouchableOpacity style={styles.primaryButton} onPress={() => setStep('id-document')}>
          <Text style={styles.primaryButtonText}>Başla</Text>
        </TouchableOpacity>

        {!required && (
          <TouchableOpacity style={styles.secondaryButton} onPress={() => onComplete(undefined)}>
            <Text style={styles.secondaryButtonText}>Atla</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  if (step === 'id-document') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Adım 1: Kimlik Belgesi</Text>
        <Text style={styles.subtitle}>Kimlik belgesi görselinizi seçin.</Text>

        <TouchableOpacity style={styles.primaryButton} onPress={pickIdDocument}>
          <Text style={styles.primaryButtonText}>Görsel Seç</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (step === 'face-capture') {
    const hasPermission = cameraPermission?.granted ?? false;
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Adım 2: Yüz Fotoğrafı</Text>
        <Text style={styles.subtitle}>Yüzünüz kamerada görünecek şekilde fotoğraf çekin.</Text>

        {!hasPermission ? (
          <TouchableOpacity
            style={styles.primaryButton}
            onPress={async () => {
              const res = await requestCameraPermission();
              if (!res.granted) {
                Alert.alert('İzin Gerekli', 'Devam etmek için kamera izni vermelisiniz.');
              }
            }}
          >
            <Text style={styles.primaryButtonText}>Kamera İzni Ver</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              ref={(ref) => {
                cameraRef.current = ref;
              }}
              style={styles.camera}
              facing="front"
              mute
              animateShutter={false}
            />
            <TouchableOpacity style={styles.primaryButton} onPress={captureFace}>
              <Text style={styles.primaryButtonText}>Fotoğraf Çek</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  if (step === 'review') {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Kontrol</Text>
        <Text style={styles.subtitle}>Görseller doğruysa gönderin.</Text>

        <View style={styles.previewRow}>
          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>Kimlik</Text>
            {idDocument?.uri ? <Image source={{ uri: idDocument.uri }} style={styles.previewImage} /> : null}
            <TouchableOpacity style={styles.linkButton} onPress={() => setStep('id-document')}>
              <Text style={styles.linkButtonText}>Değiştir</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.previewCard}>
            <Text style={styles.previewTitle}>Yüz</Text>
            {faceCapture?.uri ? <Image source={{ uri: faceCapture.uri }} style={styles.previewImage} /> : null}
            <TouchableOpacity style={styles.linkButton} onPress={() => setStep('face-capture')}>
              <Text style={styles.linkButtonText}>Tekrar Çek</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.primaryButton, !canProceedToReview && styles.disabledButton]}
          onPress={submit}
          disabled={!canProceedToReview || submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>Gönder</Text>
          )}
        </TouchableOpacity>
      </View>
    );
  }

  // submitting step is rendered via button loader
  return null;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    padding: 20,
    justifyContent: 'center',
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 16,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  cardItem: {
    fontSize: 13,
    color: '#374151',
    marginBottom: 4,
  },
  primaryButton: {
    backgroundColor: '#2563eb',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '700',
  },
  secondaryButton: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#fff',
  },
  secondaryButtonText: {
    color: '#111827',
    fontWeight: '600',
  },
  disabledButton: {
    opacity: 0.6,
  },
  cameraWrap: {
    alignItems: 'center',
    gap: 12,
  },
  camera: {
    width: 280,
    height: 360,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  previewRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  previewCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    padding: 12,
    alignItems: 'center',
  },
  previewTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
    color: '#111827',
  },
  previewImage: {
    width: '100%',
    height: 140,
    borderRadius: 10,
    backgroundColor: '#e5e7eb',
  },
  linkButton: {
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  linkButtonText: {
    color: '#2563eb',
    fontWeight: '600',
  },
});
