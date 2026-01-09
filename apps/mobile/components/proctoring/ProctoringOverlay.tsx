import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  AppStateStatus,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as FaceDetector from 'expo-face-detector';

import { api, ProctorEventType, ProctoringSettings } from '@/lib/api';

interface ProctoringOverlayProps {
  attemptId: string;
  quizId: string;
  settings: ProctoringSettings;
  enabled?: boolean;
  snapshotIntervalMs?: number;
  onReady?: (sessionId: string) => void;
  onError?: (message: string) => void;
}

export default function ProctoringOverlay({
  attemptId,
  quizId,
  settings,
  enabled = true,
  snapshotIntervalMs = 15000,
  onReady,
  onError,
}: ProctoringOverlayProps) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isMinimized, setIsMinimized] = useState(false);
  const [faceCount, setFaceCount] = useState(0);
  const [warningMessage, setWarningMessage] = useState<string>('');
  const [isCameraReady, setIsCameraReady] = useState(false);

  const cameraRef = useRef<CameraView | null>(null);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  const snapshotTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastFaceSeenAtRef = useRef<number>(Date.now());
  const lastEventAtRef = useRef<Record<ProctorEventType, number>>({} as any);
  const captureInFlightRef = useRef(false);
  const captureIndexRef = useRef(0);
  const initInFlightRef = useRef(false);
  const initializedForRef = useRef<string | null>(null);

  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  const active = useMemo(() => enabled && !!sessionId, [enabled, sessionId]);

  const showWarning = useCallback((message: string) => {
    setWarningMessage(message);
    setTimeout(() => setWarningMessage(''), 2500);
  }, []);

  const logEvent = useCallback(
    async (type: ProctorEventType, description?: string, metadata?: Record<string, any>) => {
      if (!sessionId) return;

      const now = Date.now();
      const lastAt = lastEventAtRef.current[type] || 0;
      if (now - lastAt < 15000) return; // throttle
      lastEventAtRef.current[type] = now;

      try {
        await api.logProctoringEvent(sessionId, {
          type,
          description,
          metadata,
        });
      } catch {
        // Non-blocking
      }
    },
    [sessionId]
  );

  // Handle unsupported requirements on mobile
  useEffect(() => {
    if (!enabled) return;
    if (settings.screenShareRequired && Platform.OS !== 'web') {
      onError?.('Ekran paylaşımı mobilde desteklenmiyor. Lütfen web/desktop üzerinden sınava girin.');
      setIsInitializing(false);
    }
  }, [enabled, settings.screenShareRequired, onError]);

  // Start proctoring session
  useEffect(() => {
    if (!enabled) return;
    if (settings.screenShareRequired && Platform.OS !== 'web') return;

    const initKey = `${attemptId}:${quizId}:${settings.webcamRequired}:${settings.screenShareRequired}:${settings.faceDetectionRequired}`;
    if (initializedForRef.current === initKey) return;
    if (initInFlightRef.current) return;

    const init = async () => {
      initInFlightRef.current = true;
      try {
        setIsInitializing(true);

        if (settings.webcamRequired) {
          const granted = cameraPermission?.granted ?? false;
          if (!granted) {
            const res = await requestCameraPermission();
            if (!res.granted) {
              onError?.('Kamera izni verilmedi. Gözetimli sınav için kamera izni gereklidir.');
              setIsInitializing(false);
              return;
            }
          }
        }

        const res = await api.startProctoringSession({
          attemptId,
          quizId,
          webcamEnabled: settings.webcamRequired,
          screenShareEnabled: settings.screenShareRequired,
          faceDetectionEnabled: settings.faceDetectionRequired,
          audioMonitoring: false,
        });

        setSessionId(res.session.id);
        initializedForRef.current = initKey;
        onReadyRef.current?.(res.session.id);
      } catch (e: any) {
        onError?.(e?.message || 'Gözetim oturumu başlatılamadı');
      } finally {
        setIsInitializing(false);
        initInFlightRef.current = false;
      }
    };

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    enabled,
    attemptId,
    quizId,
    settings.faceDetectionRequired,
    settings.screenShareRequired,
    settings.webcamRequired,
    cameraPermission?.granted,
    requestCameraPermission,
  ]);

  // End proctoring session on unmount
  useEffect(() => {
    return () => {
      if (!sessionId) return;
      api.endProctoringSession(sessionId).catch(() => {});
    };
  }, [sessionId]);

  // App background monitoring (mobile)
  useEffect(() => {
    if (!active) return;

    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'background') {
        logEvent('WINDOW_BLUR', 'App moved to background');
        showWarning('Uygulama arka plana alındı!');
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [active, logEvent, showWarning]);

  const captureAndProcess = useCallback(async () => {
    if (!sessionId) return;
    if (!settings.webcamRequired) return;
    if (!settings.faceDetectionRequired && !settings.recordingRequired) return;
    if (captureInFlightRef.current) return;
    if (!cameraRef.current) return;
    if (!isCameraReady) return;

    captureInFlightRef.current = true;

    try {
      const picture = await cameraRef.current.takePictureAsync({
        quality: 0.2,
        shutterSound: false,
        skipProcessing: true,
      });

      if (!picture?.uri) return;

      // Face detection
      if (settings.faceDetectionRequired) {
        const detection = await FaceDetector.detectFacesAsync(picture.uri, {
          mode: FaceDetector.FaceDetectorMode.fast,
          detectLandmarks: FaceDetector.FaceDetectorLandmarks.none,
          runClassifications: FaceDetector.FaceDetectorClassifications.none,
        });

        const faces = detection?.faces || [];
        setFaceCount(faces.length);

        if (faces.length > 0) {
          lastFaceSeenAtRef.current = Date.now();
        }

        if (faces.length === 0) {
          const msSinceFace = Date.now() - lastFaceSeenAtRef.current;
          if (msSinceFace > 5000) {
            logEvent('FACE_NOT_DETECTED', 'No face detected', { msSinceFace });
            showWarning('Yüz algılanmadı!');
          }
        } else if (faces.length > 1) {
          logEvent('MULTIPLE_FACES', `${faces.length} faces detected`, { count: faces.length });
          showWarning(`${faces.length} yüz algılandı!`);
        }
      }

      if (settings.recordingRequired) {
        // Upload snapshot as a recording "chunk" (near-live view)
        await api.uploadProctoringRecording(sessionId, {
          uri: picture.uri,
          type: 'WEBCAM',
          name: `webcam-${Date.now()}.jpg`,
          mimeType: 'image/jpeg',
          chunkIndex: captureIndexRef.current++,
          totalChunks: 1,
          duration: 0,
        });
      }
    } catch (e: any) {
      logEvent('RECORDING_ERROR', e?.message || 'Snapshot upload failed');
    } finally {
      captureInFlightRef.current = false;
    }
  }, [
    sessionId,
    settings.webcamRequired,
    settings.faceDetectionRequired,
    settings.recordingRequired,
    isCameraReady,
    logEvent,
    showWarning,
  ]);

  // Snapshot interval loop
  useEffect(() => {
    if (!active) return;
    if (!settings.faceDetectionRequired && !settings.recordingRequired) return;

    // Initial run
    captureAndProcess();

    snapshotTimerRef.current = setInterval(() => {
      captureAndProcess();
    }, snapshotIntervalMs);

    return () => {
      if (snapshotTimerRef.current) {
        clearInterval(snapshotTimerRef.current);
        snapshotTimerRef.current = null;
      }
    };
  }, [
    active,
    snapshotIntervalMs,
    captureAndProcess,
    settings.faceDetectionRequired,
    settings.recordingRequired,
  ]);

  if (!enabled) return null;

  // If webcam not required, still allow event stream but no UI
  if (!settings.webcamRequired) {
    return null;
  }

  const hasPermission = cameraPermission?.granted ?? false;

  return (
    <View pointerEvents="box-none" style={styles.root}>
      <View style={[styles.overlay, isMinimized && styles.overlayMinimized]}>
        <TouchableOpacity
          style={styles.minimizeButton}
          onPress={() => setIsMinimized((prev) => !prev)}
        >
          <Text style={styles.minimizeButtonText}>{isMinimized ? '▢' : '—'}</Text>
        </TouchableOpacity>

        {isMinimized ? (
          <View style={styles.minimizedContent}>
            <Text style={styles.minimizedTitle}>Gözetim</Text>
            <Text style={styles.minimizedSubtitle}>
              {faceCount === 0 ? 'Yüz yok' : faceCount === 1 ? '1 yüz' : `${faceCount} yüz`}
            </Text>
          </View>
        ) : (
          <View style={styles.content}>
            <View style={styles.previewWrap}>
              {!hasPermission ? (
                <View style={styles.permissionWrap}>
                  <Text style={styles.permissionText}>Kamera izni gerekli</Text>
                  <TouchableOpacity
                    style={styles.permissionButton}
                    onPress={() => requestCameraPermission()}
                  >
                    <Text style={styles.permissionButtonText}>İzin Ver</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <CameraView
                  ref={(ref) => {
                    cameraRef.current = ref;
                  }}
                  style={styles.preview}
                  facing="front"
                  mute
                  animateShutter={false}
                  onCameraReady={() => setIsCameraReady(true)}
                />
              )}
            </View>

            <View style={styles.statusRow}>
              {isInitializing ? (
                <View style={styles.statusPill}>
                  <ActivityIndicator size="small" color="#2563eb" />
                  <Text style={styles.statusText}>Başlatılıyor</Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.statusPill,
                    faceCount === 0 ? styles.statusDanger : faceCount > 1 ? styles.statusWarn : styles.statusOk,
                  ]}
                >
                  <Text style={styles.statusText}>
                    {faceCount === 0 ? 'Yüz yok' : faceCount === 1 ? 'Yüz OK' : `${faceCount} yüz`}
                  </Text>
                </View>
              )}
            </View>

            {!!warningMessage && (
              <View style={styles.warningBanner}>
                <Text style={styles.warningText}>{warningMessage}</Text>
              </View>
            )}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    left: 12,
    alignItems: 'flex-end',
  },
  overlay: {
    width: 170,
    backgroundColor: 'rgba(17, 24, 39, 0.92)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  overlayMinimized: {
    width: 140,
  },
  content: {
    padding: 10,
    gap: 8,
  },
  minimizedContent: {
    padding: 10,
    paddingTop: 26,
  },
  minimizedTitle: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 13,
  },
  minimizedSubtitle: {
    color: '#d1d5db',
    fontSize: 12,
    marginTop: 2,
  },
  minimizeButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    zIndex: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  minimizeButtonText: {
    color: '#fff',
    fontWeight: '800',
    marginTop: -1,
  },
  previewWrap: {
    height: 170,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  preview: {
    width: '100%',
    height: '100%',
  },
  permissionWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 10,
  },
  permissionText: {
    color: '#e5e7eb',
    fontSize: 12,
    textAlign: 'center',
  },
  permissionButton: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  permissionButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  statusRow: {
    alignItems: 'center',
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  statusOk: {
    backgroundColor: 'rgba(34, 197, 94, 0.25)',
  },
  statusWarn: {
    backgroundColor: 'rgba(234, 179, 8, 0.25)',
  },
  statusDanger: {
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
  },
  statusText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  warningBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    borderColor: 'rgba(239, 68, 68, 0.35)',
    borderWidth: 1,
    padding: 8,
    borderRadius: 10,
  },
  warningText: {
    color: '#fecaca',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
});
