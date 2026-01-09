/**
 * OMR Scanner Screen
 * Provides camera and file upload options for OMR scanning
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import OMRScanner from '@/components/OMRScanner';
import { useAuth } from '@/context/AuthContext';

type ScanMode = 'selection' | 'camera' | 'gallery';

export default function OMRCameraScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { token } = useAuth();
  const [scanMode, setScanMode] = useState<ScanMode>('selection');
  const [scanResult, setScanResult] = useState<any>(null);

  const handleScanComplete = (result: any, imageUri: string) => {
    setScanResult(result);

    // Navigate back with results or show success
    Alert.alert(
      'Tarama Tamamlandı',
      `${result.answers.filter((a: any) => a !== null).length} soru okundu.\nGüven: ${Math.round(result.confidence * 100)}%`,
      [
        {
          text: 'Sonuçları Görüntüle',
          onPress: () => {
            // Pass results back to previous screen
            router.back();
          },
        },
      ]
    );
  };

  const handleCancel = () => {
    if (scanMode === 'selection') {
      router.back();
    } else {
      setScanMode('selection');
    }
  };

  // Show scanner in camera or gallery mode
  if (scanMode === 'camera' || scanMode === 'gallery') {
    return (
      <OMRScanner
        mode={scanMode}
        onScanComplete={handleScanComplete}
        onCancel={handleCancel}
        template={params.template ? JSON.parse(params.template as string) : undefined}
      />
    );
  }

  // Selection screen - choose between camera and file upload
  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.icon}>📋</Text>
        <Text style={styles.title}>OMR Tarama</Text>
        <Text style={styles.subtitle}>
          Optik form taraması için bir yöntem seçin
        </Text>

        {/* Camera Option */}
        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => setScanMode('camera')}
        >
          <View style={styles.optionIcon}>
            <Text style={styles.optionEmoji}>📷</Text>
          </View>
          <View style={styles.optionContent}>
            <Text style={styles.optionTitle}>Kamera ile Tara</Text>
            <Text style={styles.optionDescription}>
              Cihaz kamerasını kullanarak formu tarayın
            </Text>
          </View>
        </TouchableOpacity>

        {/* File Upload Option */}
        <TouchableOpacity
          style={styles.optionCard}
          onPress={() => setScanMode('gallery')}
        >
          <View style={styles.optionIcon}>
            <Text style={styles.optionEmoji}>🖼️</Text>
          </View>
          <View style={styles.optionContent}>
            <Text style={styles.optionTitle}>Dosyadan Yükle</Text>
            <Text style={styles.optionDescription}>
              Galeriden veya dosyalardan görüntü seçin
            </Text>
          </View>
        </TouchableOpacity>

        {/* Info Box */}
        <View style={styles.infoBox}>
          <Text style={styles.infoTitle}>Tarama İpuçları</Text>
          <Text style={styles.infoText}>
            • Formu düz bir yüzeye koyun{'\n'}
            • İyi aydınlatma sağlayın{'\n'}
            • Formu çerçeve içine hizalayın{'\n'}
            • Yansımalardan kaçının
          </Text>
        </View>
      </ScrollView>

      {/* Back Button */}
      <TouchableOpacity style={styles.backButton} onPress={() => router.back()}>
        <Text style={styles.backButtonText}>Geri Dön</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 24,
    paddingTop: 60,
  },
  icon: {
    fontSize: 64,
    textAlign: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#6b7280',
    textAlign: 'center',
    marginBottom: 32,
  },
  optionCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  optionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#EEF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  optionEmoji: {
    fontSize: 28,
  },
  optionContent: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 4,
  },
  optionDescription: {
    fontSize: 14,
    color: '#6b7280',
  },
  infoBox: {
    backgroundColor: '#EEF2FF',
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#3730A3',
    marginBottom: 8,
  },
  infoText: {
    fontSize: 14,
    color: '#4338CA',
    lineHeight: 22,
  },
  backButton: {
    margin: 24,
    backgroundColor: '#E5E7EB',
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  backButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#374151',
  },
});
