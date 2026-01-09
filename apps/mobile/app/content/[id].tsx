import { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Linking,
  TextInput,
  ScrollView,
  Alert,
  Share,
} from 'react-native';
import { useLocalSearchParams, Stack } from 'expo-router';
import { WebView } from 'react-native-webview';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { api } from '@/lib/api';
import { cacheContent, getCachedContent } from '@/lib/storage';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

export default function ContentViewScreen() {
  const { id, moduleId } = useLocalSearchParams();
  const { t } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [content, setContent] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [localPdfPath, setLocalPdfPath] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);
  const [note, setNote] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    loadContent();
    loadNote();
    loadProgress();
  }, [id, moduleId]);

  const loadContent = async () => {
    try {
      // Check if cached first
      const cached = await getCachedContent(id as string);
      if (cached?.localPath) {
        const fileInfo = await FileSystem.getInfoAsync(cached.localPath);
        if (fileInfo.exists) {
          setLocalPdfPath(cached.localPath);
          setIsOffline(true);
        }
      }

      const { contents } = await api.getModuleContents(moduleId as string);
      const foundContent = contents?.find((c: any) => c.id === id);

      if (foundContent) {
        setContent(foundContent);
      }
    } catch (error) {
      console.error('Failed to load content:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadNote = async () => {
    try {
      const { note: savedNote } = await api.getNote(id as string);
      if (savedNote) {
        setNote(savedNote.text);
      }
    } catch (error) {
      // Note not found is okay
    }
  };

  const loadProgress = async () => {
    try {
      const { progress } = await api.getContentProgress(id as string);
      if (progress?.completed) {
        setCompleted(true);
      }
    } catch (error) {
      // Progress not found is okay
    }
  };

  const handleDownload = async () => {
    if (!content?.filePath) return;
    setDownloading(true);
    try {
      await cacheContent({
        id: content.id,
        title: content.title,
        type: content.type,
        filePath: content.filePath,
      });
      const cached = await getCachedContent(content.id);
      if (cached?.localPath) {
        setLocalPdfPath(cached.localPath);
        setIsOffline(true);
        Alert.alert(t('success') || 'Başarılı', 'PDF indirildi');
      }
    } catch (error) {
      Alert.alert(t('error'), 'İndirme başarısız');
    } finally {
      setDownloading(false);
    }
  };

  const handleOpenExternal = async () => {
    if (localPdfPath) {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(localPdfPath);
      }
    }
  };

  const handleSaveNote = async () => {
    setSavingNote(true);
    try {
      await api.saveNote(id as string, note);
      Alert.alert(t('success') || 'Başarılı', 'Not kaydedildi');
      setShowNotes(false);
    } catch (error) {
      Alert.alert(t('error'), 'Not kaydedilemedi');
    } finally {
      setSavingNote(false);
    }
  };

  const handleMarkComplete = async () => {
    try {
      await api.markContentComplete(id as string);
      setCompleted(true);
    } catch (error) {
      console.error('Failed to mark complete:', error);
    }
  };

  const openExternalUrl = (url: string) => {
    Linking.openURL(url);
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!content) {
    return (
      <View style={styles.centered}>
        <Text style={styles.errorText}>İçerik bulunamadı</Text>
      </View>
    );
  }

  // Video content
  if (content.type === 'VIDEO') {
    // Convert YouTube URL to embed format
    let embedUrl = content.url;
    if (content.url?.includes('youtube.com/watch')) {
      const videoId = content.url.split('v=')[1]?.split('&')[0];
      embedUrl = `https://www.youtube.com/embed/${videoId}`;
    } else if (content.url?.includes('youtu.be/')) {
      const videoId = content.url.split('youtu.be/')[1]?.split('?')[0];
      embedUrl = `https://www.youtube.com/embed/${videoId}`;
    }

    return (
      <>
        <Stack.Screen options={{ title: content.title }} />
        <View style={styles.container}>
          <WebView
            source={{ uri: embedUrl }}
            style={styles.webview}
            allowsFullscreenVideo
            javaScriptEnabled
          />
          <View style={styles.info}>
            <Text style={styles.title}>{content.title}</Text>
            <TouchableOpacity
              style={styles.button}
              onPress={() => openExternalUrl(content.url)}
            >
              <Text style={styles.buttonText}>Tarayıcıda Aç</Text>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }

  // PDF content
  if (content.type === 'PDF') {
    const pdfUrl = content.filePath
      ? api.getFileUrl(content.filePath)
      : content.url;

    // Use local file if available, otherwise Google Docs viewer
    const viewerUrl = localPdfPath
      ? localPdfPath
      : `https://docs.google.com/viewer?url=${encodeURIComponent(pdfUrl)}&embedded=true`;

    // Notes modal
    if (showNotes) {
      return (
        <>
          <Stack.Screen options={{ title: 'Notlar' }} />
          <View style={styles.notesContainer}>
            <TextInput
              style={styles.notesInput}
              value={note}
              onChangeText={setNote}
              placeholder="Notlarınızı buraya yazın..."
              multiline
              textAlignVertical="top"
            />
            <View style={styles.notesButtons}>
              <TouchableOpacity
                style={styles.notesCancelButton}
                onPress={() => setShowNotes(false)}
              >
                <Text style={styles.notesCancelText}>{t('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.notesSaveButton}
                onPress={handleSaveNote}
                disabled={savingNote}
              >
                <Text style={styles.notesSaveText}>
                  {savingNote ? t('loading') : t('save')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </>
      );
    }

    return (
      <>
        <Stack.Screen options={{ title: content.title }} />
        <View style={styles.container}>
          {localPdfPath ? (
            // If we have local file, show open button
            <View style={styles.offlineContainer}>
              <Text style={styles.offlineIcon}>📄</Text>
              <Text style={styles.offlineText}>PDF İndirildi</Text>
              <Text style={styles.offlineSubtext}>
                PDF okuyucuda açmak için aşağıdaki butona tıklayın
              </Text>
              <TouchableOpacity style={styles.openButton} onPress={handleOpenExternal}>
                <Text style={styles.openButtonText}>PDF'i Aç (Zoom/Arama)</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <WebView
              source={{ uri: viewerUrl }}
              style={styles.webview}
              javaScriptEnabled
            />
          )}
          <View style={styles.info}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{content.title}</Text>
              {completed && <Text style={styles.completedBadge}>✓</Text>}
            </View>
            <View style={styles.buttonRow}>
              {!isOffline && content.filePath && (
                <TouchableOpacity
                  style={[styles.iconButton, downloading && styles.iconButtonDisabled]}
                  onPress={handleDownload}
                  disabled={downloading}
                >
                  <Text style={styles.iconButtonText}>
                    {downloading ? '⏳' : '⬇️'} İndir
                  </Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.iconButton} onPress={() => setShowNotes(true)}>
                <Text style={styles.iconButtonText}>📝 Not</Text>
              </TouchableOpacity>
              {!completed && (
                <TouchableOpacity style={styles.iconButton} onPress={handleMarkComplete}>
                  <Text style={styles.iconButtonText}>✓ Tamamla</Text>
                </TouchableOpacity>
              )}
              {!localPdfPath && (
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() => openExternalUrl(pdfUrl)}
                >
                  <Text style={styles.iconButtonText}>🔗 Aç</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </>
    );
  }

  return (
    <View style={styles.centered}>
      <Text style={styles.errorText}>Desteklenmeyen içerik tipi</Text>
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
  webview: {
    flex: 1,
  },
  info: {
    backgroundColor: colors.surface,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
    flex: 1,
  },
  completedBadge: {
    fontSize: 20,
    color: colors.success,
    marginLeft: 8,
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconButton: {
    backgroundColor: colors.surfaceVariant,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  iconButtonDisabled: {
    opacity: 0.5,
  },
  iconButtonText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  errorText: {
    color: colors.textMuted,
    fontSize: 16,
  },
  // Offline PDF styles
  offlineContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  offlineIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  offlineText: {
    fontSize: 20,
    fontWeight: '600',
    color: colors.text,
    marginBottom: 8,
  },
  offlineSubtext: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: 24,
  },
  openButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 12,
  },
  openButtonText: {
    color: colors.onPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  // Notes styles
  notesContainer: {
    flex: 1,
    backgroundColor: colors.surface,
    padding: 16,
  },
  notesInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    marginBottom: 16,
    backgroundColor: colors.inputBackground,
    color: colors.text,
  },
  notesButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  notesCancelButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  notesCancelText: {
    color: colors.textMuted,
    fontWeight: '600',
  },
  notesSaveButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 8,
  },
  notesSaveText: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
});
