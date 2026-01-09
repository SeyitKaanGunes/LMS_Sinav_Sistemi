import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useLocale } from '@/context/LocaleContext';
import OMRScanner from '@/components/OMRScanner';
import OMRFileUpload from '@/components/OMRFileUpload';
import OMRResults from '@/components/OMRResults';
import {
  OMRResult,
  FormTemplate,
  FORM_TEMPLATES,
} from '@/lib/omr';

type ScreenState = 'menu' | 'scanning' | 'scanning-gallery' | 'results' | 'history';

interface ScanHistory {
  id: string;
  result: OMRResult;
  imageUri: string;
  metadata?: {
    studentId?: string;
    studentName?: string;
    examId?: string;
    examName?: string;
  };
  createdAt: Date;
}

export default function OMRScreen() {
  const router = useRouter();
  const { user, token } = useAuth();
  const { t } = useLocale();

  const [screenState, setScreenState] = useState<ScreenState>('menu');
  const [selectedTemplate, setSelectedTemplate] = useState<FormTemplate>(FORM_TEMPLATES[0]);
  const [currentResult, setCurrentResult] = useState<OMRResult | null>(null);
  const [currentImageUri, setCurrentImageUri] = useState<string>('');
  const [scanHistory, setScanHistory] = useState<ScanHistory[]>([]);
  const [batchMode, setBatchMode] = useState(false);
  const [batchResults, setBatchResults] = useState<ScanHistory[]>([]);

  const handleScanComplete = useCallback((result: OMRResult, imageUri: string) => {
    setCurrentResult(result);
    setCurrentImageUri(imageUri);
    setScreenState('results');
  }, []);

  const handleResultConfirm = useCallback(
    async (result: OMRResult, metadata: any) => {
      const historyItem: ScanHistory = {
        id: Date.now().toString(),
        result,
        imageUri: currentImageUri,
        metadata,
        createdAt: new Date(),
      };

      if (batchMode) {
        setBatchResults(prev => [...prev, historyItem]);
        // Continue scanning
        setCurrentResult(null);
        setCurrentImageUri('');
        setScreenState('scanning');
      } else {
        setScanHistory(prev => [historyItem, ...prev]);

        // Upload to server if connected
        if (token) {
          try {
            await uploadOMRResult(historyItem);
            Alert.alert('Başarılı', 'Sonuçlar sunucuya yüklendi');
          } catch (error) {
            Alert.alert('Uyarı', 'Sonuçlar yerel olarak kaydedildi');
          }
        }

        setScreenState('menu');
      }
    },
    [currentImageUri, batchMode, token]
  );

  const uploadOMRResult = async (historyItem: ScanHistory) => {
    const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL}/api/omr/results`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        answers: historyItem.result.answers,
        confidence: historyItem.result.confidence,
        processedAt: historyItem.result.processedAt,
        metadata: historyItem.metadata,
        templateId: selectedTemplate.id,
      }),
    });

    if (!response.ok) {
      throw new Error('Upload failed');
    }

    return response.json();
  };

  const handleRescan = useCallback(() => {
    setCurrentResult(null);
    setCurrentImageUri('');
    setScreenState('scanning');
  }, []);

  const handleCancel = useCallback(() => {
    setCurrentResult(null);
    setCurrentImageUri('');
    setBatchMode(false);
    setBatchResults([]);
    setScreenState('menu');
  }, []);

  const finishBatchMode = useCallback(() => {
    // Save all batch results
    setScanHistory(prev => [...batchResults, ...prev]);
    setBatchMode(false);
    setBatchResults([]);
    setScreenState('menu');
    Alert.alert('Başarılı', `${batchResults.length} form tarandı`);
  }, [batchResults]);

  // Render based on screen state
  if (screenState === 'scanning') {
    return (
      <OMRScanner
        mode="camera"
        onScanComplete={handleScanComplete}
        onCancel={handleCancel}
        template={selectedTemplate}
      />
    );
  }

  // File upload mode
  if (screenState === 'scanning-gallery') {
    return (
      <OMRFileUpload
        onComplete={handleScanComplete}
        onCancel={handleCancel}
      />
    );
  }

  if (screenState === 'results' && currentResult) {
    return (
      <OMRResults
        result={currentResult}
        imageUri={currentImageUri}
        onRescan={handleRescan}
        onConfirm={handleResultConfirm}
        onCancel={handleCancel}
      />
    );
  }

  // Menu screen
  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backButton}>← Geri</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Optik Okuyucu</Text>
        <View style={{ width: 50 }} />
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Batch Mode Banner */}
        {batchMode && (
          <View style={styles.batchBanner}>
            <Text style={styles.batchBannerText}>
              Toplu Tarama Modu - {batchResults.length} form tarandı
            </Text>
            <TouchableOpacity style={styles.batchFinishButton} onPress={finishBatchMode}>
              <Text style={styles.batchFinishButtonText}>Bitir</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Quick Actions */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hızlı İşlemler</Text>
          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => {
                setBatchMode(false);
                setScreenState('scanning');
              }}
            >
              <Text style={styles.actionIcon}>📷</Text>
              <Text style={styles.actionTitle}>Kamera</Text>
              <Text style={styles.actionDesc}>Kamera ile tara</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionCard}
              onPress={() => {
                setBatchMode(false);
                setScreenState('scanning-gallery');
              }}
            >
              <Text style={styles.actionIcon}>🖼️</Text>
              <Text style={styles.actionTitle}>Dosya Yükle</Text>
              <Text style={styles.actionDesc}>Galeriden seç</Text>
            </TouchableOpacity>
          </View>

          {/* Batch Mode Button */}
          <TouchableOpacity
            style={styles.batchButton}
            onPress={() => {
              setBatchMode(true);
              setScreenState('scanning');
            }}
          >
            <Text style={styles.batchButtonIcon}>📚</Text>
            <View style={styles.batchButtonText}>
              <Text style={styles.batchButtonTitle}>Toplu Tarama</Text>
              <Text style={styles.batchButtonDesc}>Birden fazla form tara</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Form Info (Fixed Template) */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Form Bilgisi</Text>
          <View style={[styles.templateCard, styles.templateCardSelected]}>
            <View style={styles.templateInfo}>
              <Text style={styles.templateName}>52 Soruluk Optik Form</Text>
              <Text style={styles.templateDesc}>
                Tek sütun × 5 şık (A-B-C-D-E)
              </Text>
            </View>
            <Text style={styles.templateCheck}>✓</Text>
          </View>
        </View>

        {/* Recent Scans */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Son Taramalar</Text>
            {scanHistory.length > 0 && (
              <TouchableOpacity onPress={() => setScreenState('history')}>
                <Text style={styles.seeAllButton}>Tümünü Gör</Text>
              </TouchableOpacity>
            )}
          </View>

          {scanHistory.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📋</Text>
              <Text style={styles.emptyText}>Henüz tarama yapılmadı</Text>
            </View>
          ) : (
            scanHistory.slice(0, 5).map((item) => (
              <View key={item.id} style={styles.historyItem}>
                <View style={styles.historyInfo}>
                  <Text style={styles.historyTitle}>
                    {item.metadata?.studentName || 'İsimsiz Tarama'}
                  </Text>
                  <Text style={styles.historyDate}>
                    {item.createdAt.toLocaleString('tr-TR')}
                  </Text>
                </View>
                <View style={styles.historyStats}>
                  <Text style={styles.historyConfidence}>
                    %{(item.result.confidence * 100).toFixed(0)}
                  </Text>
                  <Text style={styles.historyAnswers}>
                    {item.result.answers.filter(a => a !== null).length}/
                    {item.result.answers.length}
                  </Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Tips */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>İpuçları</Text>
          <View style={styles.tipsCard}>
            <View style={styles.tip}>
              <Text style={styles.tipIcon}>💡</Text>
              <Text style={styles.tipText}>
                Formu düz bir yüzeye koyun ve iyi aydınlatın
              </Text>
            </View>
            <View style={styles.tip}>
              <Text style={styles.tipIcon}>📐</Text>
              <Text style={styles.tipText}>
                Kamerayı forma dik tutun, köşeleri çerçeveye hizalayın
              </Text>
            </View>
            <View style={styles.tip}>
              <Text style={styles.tipIcon}>✏️</Text>
              <Text style={styles.tipText}>
                İşaretlerin tamamen doldurulduğundan emin olun
              </Text>
            </View>
          </View>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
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
  backButton: {
    fontSize: 16,
    color: '#3B82F6',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
  },
  content: {
    flex: 1,
    padding: 16,
  },
  batchBanner: {
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  batchBannerText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '500',
  },
  batchFinishButton: {
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  batchFinishButtonText: {
    color: '#3B82F6',
    fontWeight: '600',
  },
  section: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 12,
  },
  seeAllButton: {
    color: '#3B82F6',
    fontSize: 14,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  actionCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  actionIcon: {
    fontSize: 36,
    marginBottom: 8,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  actionDesc: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  batchButton: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  batchButtonIcon: {
    fontSize: 28,
    marginRight: 12,
  },
  batchButtonText: {
    flex: 1,
  },
  batchButtonTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
  },
  batchButtonDesc: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  templateCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  templateCardSelected: {
    borderColor: '#3B82F6',
    backgroundColor: '#EFF6FF',
  },
  templateInfo: {
    flex: 1,
  },
  templateName: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1F2937',
  },
  templateDesc: {
    fontSize: 14,
    color: '#6B7280',
    marginTop: 4,
  },
  templateCheck: {
    fontSize: 20,
    color: '#3B82F6',
  },
  emptyState: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 40,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 16,
    color: '#6B7280',
  },
  historyItem: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyInfo: {
    flex: 1,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '500',
    color: '#1F2937',
  },
  historyDate: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  historyStats: {
    alignItems: 'flex-end',
  },
  historyConfidence: {
    fontSize: 16,
    fontWeight: '600',
    color: '#10B981',
  },
  historyAnswers: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 2,
  },
  tipsCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
  },
  tip: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  tipIcon: {
    fontSize: 18,
    marginRight: 12,
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 20,
  },
});
