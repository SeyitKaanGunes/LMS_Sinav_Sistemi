import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  Alert,
  TextInput,
} from 'react-native';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import {
  OMRResult,
  indexToLetter,
  letterToIndex,
  exportToJSON,
  gradeOMRResults,
} from '@/lib/omr';

interface OMRResultsProps {
  result: OMRResult;
  imageUri: string;
  onRescan: () => void;
  onConfirm: (result: OMRResult, metadata: ResultMetadata) => void;
  onCancel: () => void;
  answerKey?: string[];
}

interface ResultMetadata {
  studentId?: string;
  studentName?: string;
  examId?: string;
  examName?: string;
}

export default function OMRResults({
  result,
  imageUri,
  onRescan,
  onConfirm,
  onCancel,
  answerKey,
}: OMRResultsProps) {
  const [editedAnswers, setEditedAnswers] = useState<(string | null)[]>([...result.answers]);
  const [isEditing, setIsEditing] = useState(false);
  const [metadata, setMetadata] = useState<ResultMetadata>({});
  const [showGrade, setShowGrade] = useState(false);

  // Calculate grade if answer key is provided
  const grade = answerKey
    ? gradeOMRResults({ ...result, answers: editedAnswers }, answerKey)
    : null;

  const handleAnswerEdit = useCallback((index: number, newAnswer: string | null) => {
    setEditedAnswers(prev => {
      const updated = [...prev];
      updated[index] = newAnswer;
      return updated;
    });
  }, []);

  const handleExportJSON = useCallback(async () => {
    try {
      const jsonContent = exportToJSON(
        { ...result, answers: editedAnswers },
        metadata
      );

      const fileName = `omr-result-${Date.now()}.json`;
      const filePath = `${FileSystem.documentDirectory}${fileName}`;

      await FileSystem.writeAsStringAsync(filePath, jsonContent);

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(filePath, {
          mimeType: 'application/json',
          dialogTitle: 'OMR Sonuçlarını Paylaş',
        });
      } else {
        Alert.alert('Başarılı', `Dosya kaydedildi: ${fileName}`);
      }
    } catch (error: any) {
      Alert.alert('Hata', 'Dışa aktarma başarısız oldu');
      console.error(error);
    }
  }, [result, editedAnswers, metadata]);

  const handleConfirm = useCallback(() => {
    const updatedResult: OMRResult = {
      ...result,
      answers: editedAnswers,
      noAnswer: editedAnswers
        .map((a, i) => (a === null ? i : -1))
        .filter(i => i !== -1),
    };
    onConfirm(updatedResult, metadata);
  }, [result, editedAnswers, metadata, onConfirm]);

  const getAnswerStyle = (index: number, answer: string | null) => {
    if (!answerKey || !showGrade) return styles.answerNeutral;
    if (answer === null) return styles.answerUnanswered;
    if (answer === answerKey[index]) return styles.answerCorrect;
    return styles.answerIncorrect;
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onCancel}>
          <Text style={styles.headerButton}>İptal</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Sonuçları Doğrula</Text>
        <TouchableOpacity onPress={handleConfirm}>
          <Text style={styles.headerButtonPrimary}>Onayla</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Image Preview */}
        <View style={styles.imageContainer}>
          <Image source={{ uri: imageUri }} style={styles.previewImage} resizeMode="contain" />
          <TouchableOpacity style={styles.rescanButton} onPress={onRescan}>
            <Text style={styles.rescanButtonText}>🔄 Yeniden Tara</Text>
          </TouchableOpacity>
        </View>

        {/* Confidence Score */}
        <View style={styles.confidenceCard}>
          <Text style={styles.confidenceLabel}>Güven Skoru</Text>
          <View style={styles.confidenceBar}>
            <View
              style={[
                styles.confidenceFill,
                { width: `${result.confidence * 100}%` },
                result.confidence > 0.8
                  ? styles.confidenceHigh
                  : result.confidence > 0.6
                  ? styles.confidenceMedium
                  : styles.confidenceLow,
              ]}
            />
          </View>
          <Text style={styles.confidenceValue}>{(result.confidence * 100).toFixed(1)}%</Text>
        </View>

        {/* Warnings */}
        {(result.multipleAnswers.length > 0 || result.noAnswer.length > 0) && (
          <View style={styles.warningsCard}>
            {result.multipleAnswers.length > 0 && (
              <View style={styles.warning}>
                <Text style={styles.warningIcon}>⚠️</Text>
                <Text style={styles.warningText}>
                  {result.multipleAnswers.length} soruda birden fazla işaret tespit edildi
                </Text>
              </View>
            )}
            {result.noAnswer.length > 0 && (
              <View style={styles.warning}>
                <Text style={styles.warningIcon}>❓</Text>
                <Text style={styles.warningText}>
                  {result.noAnswer.length} soru boş bırakılmış
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Metadata Form */}
        <View style={styles.metadataCard}>
          <Text style={styles.cardTitle}>Öğrenci Bilgileri (Opsiyonel)</Text>
          <TextInput
            style={styles.input}
            placeholder="Öğrenci No"
            value={metadata.studentId}
            onChangeText={(text) => setMetadata(prev => ({ ...prev, studentId: text }))}
            placeholderTextColor="#9CA3AF"
          />
          <TextInput
            style={styles.input}
            placeholder="Öğrenci Adı"
            value={metadata.studentName}
            onChangeText={(text) => setMetadata(prev => ({ ...prev, studentName: text }))}
            placeholderTextColor="#9CA3AF"
          />
        </View>

        {/* Grade Summary (if answer key provided) */}
        {answerKey && (
          <View style={styles.gradeCard}>
            <View style={styles.gradeHeader}>
              <Text style={styles.cardTitle}>Not Hesaplama</Text>
              <TouchableOpacity
                style={[styles.showGradeButton, showGrade && styles.showGradeButtonActive]}
                onPress={() => setShowGrade(!showGrade)}
              >
                <Text style={styles.showGradeButtonText}>
                  {showGrade ? 'Gizle' : 'Göster'}
                </Text>
              </TouchableOpacity>
            </View>
            {showGrade && grade && (
              <View style={styles.gradeStats}>
                <View style={styles.gradeStat}>
                  <Text style={styles.gradeStatValue}>{grade.score}</Text>
                  <Text style={styles.gradeStatLabel}>Doğru</Text>
                </View>
                <View style={styles.gradeStat}>
                  <Text style={[styles.gradeStatValue, { color: '#EF4444' }]}>
                    {grade.incorrect.length}
                  </Text>
                  <Text style={styles.gradeStatLabel}>Yanlış</Text>
                </View>
                <View style={styles.gradeStat}>
                  <Text style={[styles.gradeStatValue, { color: '#F59E0B' }]}>
                    {grade.unanswered.length}
                  </Text>
                  <Text style={styles.gradeStatLabel}>Boş</Text>
                </View>
                <View style={styles.gradeStat}>
                  <Text style={[styles.gradeStatValue, { color: '#3B82F6' }]}>
                    %{grade.percentage.toFixed(1)}
                  </Text>
                  <Text style={styles.gradeStatLabel}>Başarı</Text>
                </View>
              </View>
            )}
          </View>
        )}

        {/* Answers Grid */}
        <View style={styles.answersCard}>
          <View style={styles.answersHeader}>
            <Text style={styles.cardTitle}>Cevaplar</Text>
            <TouchableOpacity
              style={[styles.editButton, isEditing && styles.editButtonActive]}
              onPress={() => setIsEditing(!isEditing)}
            >
              <Text style={styles.editButtonText}>
                {isEditing ? '✓ Tamam' : '✏️ Düzenle'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.answersGrid}>
            {editedAnswers.map((answer, index) => (
              <View key={index} style={styles.answerItem}>
                <Text style={styles.answerNumber}>{index + 1}.</Text>
                {isEditing ? (
                  <View style={styles.answerOptions}>
                    {['A', 'B', 'C', 'D', 'E'].map((option) => (
                      <TouchableOpacity
                        key={option}
                        style={[
                          styles.answerOption,
                          answer === option && styles.answerOptionSelected,
                        ]}
                        onPress={() => handleAnswerEdit(index, answer === option ? null : option)}
                      >
                        <Text
                          style={[
                            styles.answerOptionText,
                            answer === option && styles.answerOptionTextSelected,
                          ]}
                        >
                          {option}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : (
                  <View style={[styles.answerBadge, getAnswerStyle(index, answer)]}>
                    <Text
                      style={[
                        styles.answerBadgeText,
                        answer === null && styles.answerBadgeTextEmpty,
                      ]}
                    >
                      {answer || '-'}
                    </Text>
                    {answerKey && showGrade && answer !== answerKey[index] && (
                      <Text style={styles.correctAnswer}>({answerKey[index]})</Text>
                    )}
                  </View>
                )}
              </View>
            ))}
          </View>
        </View>

        {/* Export Button */}
        <TouchableOpacity style={styles.exportButton} onPress={handleExportJSON}>
          <Text style={styles.exportButtonText}>📤 JSON Olarak Dışa Aktar</Text>
        </TouchableOpacity>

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
  headerButton: {
    fontSize: 16,
    color: '#6B7280',
  },
  headerButtonPrimary: {
    fontSize: 16,
    color: '#3B82F6',
    fontWeight: '600',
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
  imageContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
    alignItems: 'center',
  },
  previewImage: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
  },
  rescanButton: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#F3F4F6',
    borderRadius: 20,
  },
  rescanButtonText: {
    color: '#4B5563',
    fontSize: 14,
  },
  confidenceCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  confidenceLabel: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 8,
  },
  confidenceBar: {
    height: 8,
    backgroundColor: '#E5E7EB',
    borderRadius: 4,
    overflow: 'hidden',
  },
  confidenceFill: {
    height: '100%',
    borderRadius: 4,
  },
  confidenceHigh: {
    backgroundColor: '#10B981',
  },
  confidenceMedium: {
    backgroundColor: '#F59E0B',
  },
  confidenceLow: {
    backgroundColor: '#EF4444',
  },
  confidenceValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#1F2937',
    marginTop: 8,
    textAlign: 'center',
  },
  warningsCard: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  warning: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  warningIcon: {
    fontSize: 18,
    marginRight: 8,
  },
  warningText: {
    flex: 1,
    fontSize: 14,
    color: '#92400E',
  },
  metadataCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 12,
  },
  input: {
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: '#1F2937',
    marginBottom: 10,
  },
  gradeCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  gradeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  showGradeButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
  },
  showGradeButtonActive: {
    backgroundColor: '#DBEAFE',
  },
  showGradeButtonText: {
    fontSize: 14,
    color: '#3B82F6',
  },
  gradeStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 16,
  },
  gradeStat: {
    alignItems: 'center',
  },
  gradeStatValue: {
    fontSize: 24,
    fontWeight: '700',
    color: '#10B981',
  },
  gradeStatLabel: {
    fontSize: 12,
    color: '#6B7280',
    marginTop: 4,
  },
  answersCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  answersHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  editButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
  },
  editButtonActive: {
    backgroundColor: '#DCFCE7',
  },
  editButtonText: {
    fontSize: 14,
    color: '#4B5563',
  },
  answersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  answerItem: {
    width: '20%',
    paddingVertical: 8,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  answerNumber: {
    fontSize: 12,
    color: '#9CA3AF',
    width: 20,
  },
  answerOptions: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  answerOption: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 2,
    marginBottom: 2,
  },
  answerOptionSelected: {
    backgroundColor: '#3B82F6',
    borderColor: '#3B82F6',
  },
  answerOptionText: {
    fontSize: 10,
    color: '#6B7280',
  },
  answerOptionTextSelected: {
    color: '#fff',
  },
  answerBadge: {
    flex: 1,
    height: 28,
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  answerNeutral: {
    backgroundColor: '#F3F4F6',
  },
  answerCorrect: {
    backgroundColor: '#DCFCE7',
  },
  answerIncorrect: {
    backgroundColor: '#FEE2E2',
  },
  answerUnanswered: {
    backgroundColor: '#FEF3C7',
  },
  answerBadgeText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1F2937',
  },
  answerBadgeTextEmpty: {
    color: '#9CA3AF',
  },
  correctAnswer: {
    fontSize: 10,
    color: '#10B981',
    marginLeft: 4,
  },
  exportButton: {
    backgroundColor: '#3B82F6',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  exportButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
