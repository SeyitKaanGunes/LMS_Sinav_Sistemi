import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { api, type ScormPackageSummary } from '@/lib/api';
import { useLocale } from '@/context/LocaleContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

function formatVersion(version: string) {
  if (version === 'SCORM_1_2') return 'SCORM 1.2';
  if (version === 'SCORM_2004') return 'SCORM 2004';
  return version;
}

export default function ScormListScreen() {
  const router = useRouter();
  const { locale } = useLocale();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [items, setItems] = useState<ScormPackageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const formatDate = (dateStr: string) => {
    const localeMap = { tr: 'tr-TR', en: 'en-US', de: 'de-DE' };
    try {
      return new Date(dateStr).toLocaleString(localeMap[locale] || 'en-US');
    } catch {
      return dateStr;
    }
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.listScormPackages();
      setItems(data || []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((pkg) => {
      return (
        pkg.title?.toLowerCase().includes(q) ||
        pkg.course?.title?.toLowerCase().includes(q) ||
        pkg.uploadedBy?.name?.toLowerCase().includes(q)
      );
    });
  }, [items, query]);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: 'SCORM' }} />
      <View style={styles.container}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Ara..."
            placeholderTextColor={colors.placeholder}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {!!query && (
            <TouchableOpacity onPress={() => setQuery('')} accessibilityRole="button">
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="cube-outline" size={34} color={colors.textMuted} />
              <Text style={styles.emptyText}>{query ? 'İçerik bulunamadı' : 'Henüz SCORM paketi yok'}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.85}
              accessibilityRole="button"
              onPress={() => router.push(`/scorm/${item.id}`)}
            >
              <View style={styles.cardHeader}>
                <View style={styles.iconWrap}>
                  <Ionicons name="cube-outline" size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardSubtitle} numberOfLines={1}>
                    {item.course?.title || '-'}
                  </Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <Text style={styles.metaText} numberOfLines={1}>
                  {formatVersion(item.version)}
                </Text>
                <Text style={styles.metaDot}>•</Text>
                <Text style={styles.metaText} numberOfLines={1}>
                  {formatDate(item.createdAt)}
                </Text>
              </View>

              <Text style={styles.playText}>Aç {'>'}</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    searchBox: {
      margin: 16,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    searchInput: {
      flex: 1,
      color: colors.text,
      fontSize: 14,
      paddingVertical: 0,
    },
    list: {
      paddingHorizontal: 16,
      paddingBottom: 24,
    },
    empty: {
      padding: 32,
      alignItems: 'center',
      gap: 10,
    },
    emptyText: {
      color: colors.textMuted,
    },
    card: {
      backgroundColor: colors.card,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 12,
    },
    cardHeader: {
      flexDirection: 'row',
      gap: 12,
      alignItems: 'center',
    },
    iconWrap: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
    },
    cardTitle: {
      color: colors.text,
      fontSize: 15,
      fontWeight: '700',
    },
    cardSubtitle: {
      marginTop: 2,
      color: colors.textMuted,
      fontSize: 12,
    },
    metaRow: {
      marginTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    metaText: {
      color: colors.textMuted,
      fontSize: 12,
    },
    metaDot: {
      color: colors.textMuted,
      fontSize: 12,
    },
    playText: {
      marginTop: 10,
      color: colors.primary,
      fontWeight: '700',
    },
  });
