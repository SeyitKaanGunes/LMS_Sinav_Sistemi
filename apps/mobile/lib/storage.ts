import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';

const CACHE_KEY = 'content_cache';

interface CachedContent {
  id: string;
  title: string;
  type: 'PDF' | 'VIDEO';
  url?: string;
  localPath?: string;
  cachedAt: number;
}

export async function getCachedContents(): Promise<CachedContent[]> {
  try {
    const data = await AsyncStorage.getItem(CACHE_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function cacheContent(content: {
  id: string;
  title: string;
  type: 'PDF' | 'VIDEO';
  url?: string;
  filePath?: string;
}): Promise<void> {
  try {
    const cached = await getCachedContents();
    const existing = cached.find(c => c.id === content.id);

    let localPath: string | undefined;

    // For PDFs with file path, download and cache
    if (content.type === 'PDF' && content.filePath) {
      const fileName = content.filePath.split('/').pop() || `${content.id}.pdf`;
      localPath = `${FileSystem.documentDirectory}${fileName}`;

      const fileInfo = await FileSystem.getInfoAsync(localPath);
      if (!fileInfo.exists) {
        // Download file
        const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace('/api', '') || 'http://10.0.2.2:4000';
        await FileSystem.downloadAsync(`${apiUrl}${content.filePath}`, localPath);
      }
    }

    const newEntry: CachedContent = {
      id: content.id,
      title: content.title,
      type: content.type,
      url: content.url,
      localPath,
      cachedAt: Date.now(),
    };

    if (existing) {
      const updated = cached.map(c => c.id === content.id ? newEntry : c);
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(updated));
    } else {
      cached.unshift(newEntry);
      // Keep only last 10 items
      const trimmed = cached.slice(0, 10);
      await AsyncStorage.setItem(CACHE_KEY, JSON.stringify(trimmed));
    }
  } catch (error) {
    console.error('Failed to cache content:', error);
  }
}

export async function getCachedContent(id: string): Promise<CachedContent | null> {
  const cached = await getCachedContents();
  return cached.find(c => c.id === id) || null;
}

export async function clearCache(): Promise<void> {
  try {
    const cached = await getCachedContents();
    for (const content of cached) {
      if (content.localPath) {
        try {
          await FileSystem.deleteAsync(content.localPath, { idempotent: true });
        } catch {}
      }
    }
    await AsyncStorage.removeItem(CACHE_KEY);
  } catch (error) {
    console.error('Failed to clear cache:', error);
  }
}
