import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';

import { api, type H5PContentDetail } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

type Status = 'loading' | 'ready' | 'error';

function buildHtml(params: {
  apiBase: string;
  contentId: string;
  extractedUrl: string;
  accessToken: string;
  user?: { name?: string; email?: string };
}) {
  const { apiBase, contentId, extractedUrl, accessToken, user } = params;
  const safeName = (user?.name || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeEmail = (user?.email || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <link rel="stylesheet" href="${apiBase}/h5p-standalone/styles/h5p.css" />
    <style>
      html, body { height: 100%; margin: 0; background: #0b1220; }
      #root { min-height: 100%; display: flex; flex-direction: column; }
      #header { padding: 10px 12px; color: #e5e7eb; font-family: -apple-system, system-ui, Segoe UI, Roboto, Arial; font-size: 12px; opacity: 0.9; }
      #container { flex: 1; padding: 10px; }
      #frame { background: #ffffff; border-radius: 10px; padding: 10px; }
      #loader { color: #e5e7eb; font-family: -apple-system, system-ui, Segoe UI, Roboto, Arial; font-size: 13px; padding: 10px 0; }
      #error { color: #fecaca; white-space: pre-wrap; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; font-size: 12px; }
    </style>
  </head>
  <body>
    <div id="root">
      <div id="header">H5P</div>
      <div id="container">
        <div id="loader">Yükleniyor...</div>
        <div id="error" style="display:none"></div>
        <div id="frame"><div id="h5p"></div></div>
      </div>
    </div>

    <script>
      window.__MINILMS = {
        apiBase: ${JSON.stringify(apiBase)},
        contentId: ${JSON.stringify(contentId)},
        extractedUrl: ${JSON.stringify(extractedUrl)},
        accessToken: ${JSON.stringify(accessToken)},
        user: { name: ${JSON.stringify(safeName)}, mail: ${JSON.stringify(safeEmail)} }
      };

      function postMessage(type, payload) {
        try {
          window.ReactNativeWebView && window.ReactNativeWebView.postMessage(JSON.stringify({ type, payload }));
        } catch (e) {}
      }

      function showError(message) {
        const loader = document.getElementById('loader');
        const err = document.getElementById('error');
        if (loader) loader.style.display = 'none';
        if (err) {
          err.style.display = 'block';
          err.textContent = message || 'Unknown error';
        }
        postMessage('error', { message });
      }
    </script>

    <script src="${apiBase}/h5p-standalone/main.bundle.js"></script>
    <script>
      (async function init() {
        try {
          const cfg = window.__MINILMS;
          const loader = document.getElementById('loader');
          const container = document.getElementById('h5p');

          if (!window.H5PStandalone || !window.H5PStandalone.H5P) {
            throw new Error('H5P player assets are missing (H5PStandalone not found).');
          }

          // Optional attempt start (does not block playback)
          try {
            await fetch(cfg.apiBase + '/api/h5p/' + encodeURIComponent(cfg.contentId) + '/start', {
              method: 'POST',
              headers: { 'Authorization': 'Bearer ' + cfg.accessToken }
            });
          } catch (e) {}

          const options = {
            h5pJsonPath: cfg.apiBase + cfg.extractedUrl,
            frameJs: cfg.apiBase + '/h5p-standalone/frame.bundle.js',
            frameCss: cfg.apiBase + '/h5p-standalone/styles/h5p.css',
            fullScreen: true,
            export: false,
            embed: false,
            icon: false,
            copyright: true,
            user: (cfg.user && cfg.user.name && cfg.user.mail) ? { name: cfg.user.name, mail: cfg.user.mail } : undefined,
            xAPIObjectIRI: cfg.apiBase + '/h5p/' + cfg.contentId
          };

          await new window.H5PStandalone.H5P(container, options);

          let completionSent = false;
          const handler = async function (event) {
            const statement = event && event.data && event.data.statement;
            const verbId = statement && statement.verb && statement.verb.id;
            if (!verbId) return;

            // Keep traffic low: only completion-like events.
            if (!verbId.includes('completed') && !verbId.includes('passed') && !verbId.includes('failed')) return;
            if (completionSent) return;
            completionSent = true;

            try {
              await fetch(cfg.apiBase + '/api/h5p/' + encodeURIComponent(cfg.contentId) + '/xapi', {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Authorization': 'Bearer ' + cfg.accessToken
                },
                body: JSON.stringify(statement)
              });
              postMessage('xapi', { verbId });
            } catch (e) {
              postMessage('xapi_error', { message: (e && e.message) ? e.message : String(e) });
            }
          };

          try {
            const dispatcher = window.H5P && window.H5P.externalDispatcher;
            if (dispatcher && dispatcher.on) dispatcher.on('xAPI', handler);
          } catch (e) {}

          if (loader) loader.style.display = 'none';
          postMessage('ready', {});
        } catch (e) {
          showError((e && e.message) ? e.message : String(e));
        }
      })();
    </script>
  </body>
</html>`;
}

export default function H5PPlayerScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token, user } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [content, setContent] = useState<H5PContentDetail | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setStatus('loading');
    setError('');
    try {
      const data = await api.getH5PContent(id);
      setContent(data);
      setStatus('ready');
    } catch (err: any) {
      setError(err.message || 'H5P yüklenemedi');
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status === 'error' || !content) {
    return (
      <>
        <Stack.Screen options={{ title: 'H5P' }} />
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error || 'H5P yüklenemedi'}</Text>
          <View style={styles.actions}>
            <TouchableOpacity style={styles.secondaryButton} onPress={load}>
              <Text style={styles.secondaryButtonText}>Tekrar dene</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryButton} onPress={() => router.back()}>
              <Text style={styles.primaryButtonText}>Geri</Text>
            </TouchableOpacity>
          </View>
        </View>
      </>
    );
  }

  if (!token) {
    return (
      <>
        <Stack.Screen options={{ title: content.title || 'H5P' }} />
        <View style={styles.centered}>
          <Text style={styles.errorText}>Oturum bilgisi bulunamadı. Lütfen tekrar giriş yapın.</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={() => router.replace('/login')}>
            <Text style={styles.primaryButtonText}>Giriş</Text>
          </TouchableOpacity>
        </View>
      </>
    );
  }

  const apiBase = api.getFileUrl('');
  const html = buildHtml({
    apiBase,
    contentId: content.id,
    extractedUrl: content.extractedUrl,
    accessToken: token,
    user: { name: user?.name, email: user?.email },
  });

  return (
    <>
      <Stack.Screen options={{ title: content.title || 'H5P' }} />
      <View style={styles.container}>
        <WebView
          originWhitelist={['*']}
          source={{ html }}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
          onMessage={() => {}}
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
      padding: 24,
      backgroundColor: colors.background,
    },
    errorText: {
      color: colors.error,
      textAlign: 'center',
      marginBottom: 16,
    },
    actions: {
      flexDirection: 'row',
      gap: 12,
    },
    primaryButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 12,
    },
    primaryButtonText: {
      color: colors.onPrimary,
      fontWeight: '700',
    },
    secondaryButton: {
      backgroundColor: colors.surface,
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    secondaryButtonText: {
      color: colors.primary,
      fontWeight: '700',
    },
  });

