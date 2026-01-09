import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { WebView } from 'react-native-webview';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { api, type ScormLaunchData } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { ThemeColors, useTheme } from '@/context/ThemeContext';

type Status = 'loading' | 'ready' | 'error';

function buildHtml(params: {
  apiBase: string;
  attemptId: string;
  launchUrl: string;
  accessToken: string;
  title?: string;
}) {
  const { apiBase, attemptId, launchUrl, accessToken, title } = params;

  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
    <style>
      html, body { height: 100%; margin: 0; padding: 0; background: #0b1220; }
      #root { height: 100%; display: flex; flex-direction: column; }
      #top { padding: 10px 12px; color: #e5e7eb; font-family: -apple-system, system-ui, Segoe UI, Roboto, Arial; font-size: 12px; opacity: 0.9; }
      #frameWrap { flex: 1; position: relative; }
      #frame { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; background: #ffffff; }
      #loader { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #e5e7eb; font-family: -apple-system, system-ui, Segoe UI, Roboto, Arial; font-size: 13px; }
      #hint { padding: 8px 12px; color: #9ca3af; font-family: -apple-system, system-ui, Segoe UI, Roboto, Arial; font-size: 11px; }
    </style>
  </head>
  <body>
    <div id="root">
      <div id="top">${(title || 'SCORM').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
      <div id="frameWrap">
        <div id="loader">Yükleniyor...</div>
        <iframe
          id="frame"
          src="${launchUrl}"
          title="SCORM Content"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          sandbox="allow-same-origin allow-scripts allow-forms allow-popups allow-modals"
        ></iframe>
      </div>
      <div id="hint">İlerleme SCORM API ile kaydedilir.</div>
    </div>

    <script>
      (function init() {
        const API_BASE = ${JSON.stringify(apiBase)};
        const RUNTIME_BASE_URL = API_BASE.replace(/\\/$/, '') + '/api/scorm/runtime';
        const token = ${JSON.stringify(accessToken)};
        const attemptId = ${JSON.stringify(attemptId)};

        function syncRequest(method, url, body) {
          const xhr = new XMLHttpRequest();
          xhr.open(method, url, false);
          if (token) xhr.setRequestHeader('Authorization', 'Bearer ' + token);
          if (body !== undefined) xhr.setRequestHeader('Content-Type', 'application/json');
          xhr.send(body !== undefined ? JSON.stringify(body) : null);
          return xhr;
        }

        function SCORMAPIWrapper(attemptId) {
          this.attemptId = attemptId;
          this.initialized = false;
          this.cache = {};
          this.errorCode = '0';
        }

        SCORMAPIWrapper.prototype.LMSInitialize = function LMSInitialize(param) {
          if (this.initialized) {
            this.errorCode = '101';
            return 'false';
          }
          this.initialized = true;
          this.errorCode = '0';
          return 'true';
        };

        SCORMAPIWrapper.prototype.LMSGetValue = function LMSGetValue(element) {
          if (!this.initialized) {
            this.errorCode = '301';
            return '';
          }
          if (this.cache[element] !== undefined) return String(this.cache[element] ?? '');
          try {
            const xhr = syncRequest('GET', RUNTIME_BASE_URL + '/' + this.attemptId + '/cmi/' + encodeURIComponent(element));
            if (xhr.status === 200) {
              const data = JSON.parse(xhr.responseText || '{}');
              this.cache[element] = data.value;
              this.errorCode = '0';
              return String(data.value || '');
            }
          } catch (e) {
            this.errorCode = '101';
          }
          return '';
        };

        SCORMAPIWrapper.prototype.LMSSetValue = function LMSSetValue(element, value) {
          if (!this.initialized) {
            this.errorCode = '301';
            return 'false';
          }
          this.cache[element] = value;
          this.errorCode = '0';
          return 'true';
        };

        SCORMAPIWrapper.prototype.LMSCommit = function LMSCommit(param) {
          if (!this.initialized) {
            this.errorCode = '301';
            return 'false';
          }
          try {
            // Commit heartbeat
            try { syncRequest('POST', RUNTIME_BASE_URL + '/' + this.attemptId + '/commit'); } catch (e) {}

            const keys = Object.keys(this.cache);
            for (let i = 0; i < keys.length; i++) {
              const element = keys[i];
              const value = this.cache[element];
              try {
                syncRequest(
                  'POST',
                  RUNTIME_BASE_URL + '/' + this.attemptId + '/cmi/' + encodeURIComponent(element),
                  { value: value }
                );
              } catch (e) {}
            }
            this.errorCode = '0';
            return 'true';
          } catch (e) {
            this.errorCode = '101';
            return 'false';
          }
        };

        SCORMAPIWrapper.prototype.LMSFinish = function LMSFinish(param) {
          if (!this.initialized) {
            this.errorCode = '301';
            return 'false';
          }
          try { this.LMSCommit(''); } catch (e) {}
          try { syncRequest('POST', RUNTIME_BASE_URL + '/' + this.attemptId + '/finish'); } catch (e) {}
          this.initialized = false;
          this.errorCode = '0';
          return 'true';
        };

        SCORMAPIWrapper.prototype.LMSGetLastError = function LMSGetLastError() {
          return this.errorCode;
        };

        SCORMAPIWrapper.prototype.LMSGetErrorString = function LMSGetErrorString(errorCode) {
          const errors = {
            '0': 'No error',
            '101': 'General exception',
            '201': 'Invalid argument error',
            '202': 'Element cannot have children',
            '203': 'Element not an array',
            '301': 'Not initialized',
            '401': 'Not implemented error',
            '402': 'Invalid set value',
            '403': 'Element is read only',
            '404': 'Element is write only',
            '405': 'Incorrect data type',
          };
          return errors[String(errorCode)] || 'Unknown error';
        };

        SCORMAPIWrapper.prototype.LMSGetDiagnostic = function LMSGetDiagnostic(errorCode) {
          return this.LMSGetErrorString(errorCode);
        };

        // SCORM 2004 aliases
        SCORMAPIWrapper.prototype.Initialize = function Initialize(param) { return this.LMSInitialize(param); };
        SCORMAPIWrapper.prototype.GetValue = function GetValue(element) { return this.LMSGetValue(element); };
        SCORMAPIWrapper.prototype.SetValue = function SetValue(element, value) { return this.LMSSetValue(element, value); };
        SCORMAPIWrapper.prototype.Commit = function Commit(param) { return this.LMSCommit(param); };
        SCORMAPIWrapper.prototype.Terminate = function Terminate(param) { return this.LMSFinish(param); };
        SCORMAPIWrapper.prototype.GetLastError = function GetLastError() { return this.LMSGetLastError(); };
        SCORMAPIWrapper.prototype.GetErrorString = function GetErrorString(errorCode) { return this.LMSGetErrorString(errorCode); };
        SCORMAPIWrapper.prototype.GetDiagnostic = function GetDiagnostic(errorCode) { return this.LMSGetDiagnostic(errorCode); };

        const api = new SCORMAPIWrapper(attemptId);
        window.API = api;
        window.API_1484_11 = api;

        const iframe = document.getElementById('frame');
        const loader = document.getElementById('loader');
        if (iframe && loader) {
          iframe.addEventListener('load', function () {
            loader.style.display = 'none';
          });
        }
      })();
    </script>
  </body>
</html>`;
}

export default function ScormPlayerScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useAuth();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const webViewRef = useRef<WebView>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState('');
  const [launchData, setLaunchData] = useState<ScormLaunchData | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setStatus('loading');
    setError('');
    try {
      const data = await api.launchScormPackage(id);
      setLaunchData(data);
      setStatus('ready');
    } catch (err: any) {
      setError(err?.message || 'SCORM paketi başlatılamadı');
      setStatus('error');
    }
  }, [id]);

  const finishAttempt = useCallback(() => {
    webViewRef.current?.injectJavaScript(
      "try{window.API&&window.API.LMSFinish&&window.API.LMSFinish('');}catch(e){}; true;"
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', () => {
      finishAttempt();
    });
    return unsubscribe;
  }, [finishAttempt, navigation]);

  if (status === 'loading') {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (status === 'error' || !launchData) {
    return (
      <>
        <Stack.Screen options={{ title: 'SCORM' }} />
        <View style={styles.centered}>
          <Text style={styles.errorText}>{error || 'SCORM paketi açılmadı'}</Text>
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
        <Stack.Screen options={{ title: launchData.title || 'SCORM' }} />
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
    attemptId: launchData.attemptId,
    launchUrl: launchData.launchUrl,
    accessToken: token,
    title: launchData.title,
  });

  return (
    <>
      <Stack.Screen
        options={{
          title: launchData.title || 'SCORM',
          headerRight: () => (
            <TouchableOpacity
              onPress={() => {
                finishAttempt();
                router.back();
              }}
              style={{ paddingHorizontal: 12 }}
              accessibilityRole="button"
            >
              <Ionicons name="exit-outline" size={20} color={colors.text} />
            </TouchableOpacity>
          ),
        }}
      />
      <View style={styles.container}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{ html, baseUrl: apiBase }}
          javaScriptEnabled
          domStorageEnabled
          setSupportMultipleWindows={false}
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

