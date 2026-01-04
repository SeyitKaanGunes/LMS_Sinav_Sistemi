'use client';

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from 'react';

export type ProctorEventType =
  | 'FACE_NOT_DETECTED'
  | 'MULTIPLE_FACES'
  | 'TAB_SWITCH'
  | 'WINDOW_BLUR'
  | 'COPY_PASTE_ATTEMPT'
  | 'RIGHT_CLICK'
  | 'DEVTOOLS_OPEN'
  | 'SCREEN_SHARE_STOPPED'
  | 'AUDIO_DETECTED'
  | 'PHONE_DETECTED'
  | 'LOOKING_AWAY'
  | 'IDENTITY_MISMATCH'
  | 'RECORDING_STARTED'
  | 'RECORDING_STOPPED'
  | 'RECORDING_ERROR';

interface ProctorEvent {
  type: ProctorEventType;
  timestamp: Date;
  description?: string;
  metadata?: Record<string, any>;
}

interface ProctoringSession {
  id: string;
  attemptId: string;
  quizId: string;
  startedAt: Date;
  trustScore: number;
  webcamEnabled: boolean;
  screenShareEnabled: boolean;
  faceDetectionEnabled: boolean;
}

interface ProctoringContextValue {
  // State
  session: ProctoringSession | null;
  isActive: boolean;
  isRecording: boolean;
  events: ProctorEvent[];
  trustScore: number;
  lastFaceDetected: Date | null;
  faceCount: number;

  // Actions
  startSession: (attemptId: string, quizId: string, settings: ProctoringSettings) => Promise<void>;
  endSession: () => Promise<void>;
  logEvent: (type: ProctorEventType, description?: string, metadata?: Record<string, any>) => void;
  uploadRecordingChunk: (blob: Blob, chunkIndex: number, type?: 'WEBCAM' | 'SCREEN' | 'AUDIO') => Promise<void>;
  submitIdentityVerification: (idDocument: File, faceCapture: File) => Promise<void>;
  setFaceCount: (count: number) => void;

  // Settings
  settings: ProctoringSettings;
}

export interface ProctoringSettings {
  webcamRequired: boolean;
  screenShareRequired: boolean;
  identityVerification: boolean;
  recordingRequired: boolean;
  faceDetectionRequired: boolean;
}

const defaultSettings: ProctoringSettings = {
  webcamRequired: true,
  screenShareRequired: false,
  identityVerification: false,
  recordingRequired: true,
  faceDetectionRequired: true,
};

const ProctoringContext = createContext<ProctoringContextValue | null>(null);

export const useProctoringContext = () => {
  const context = useContext(ProctoringContext);
  if (!context) {
    throw new Error('useProctoringContext must be used within a ProctoringProvider');
  }
  return context;
};

interface ProctoringProviderProps {
  children: React.ReactNode;
  apiBaseUrl?: string;
}

export const ProctoringProvider: React.FC<ProctoringProviderProps> = ({
  children,
  apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000',
}) => {
  const [session, setSession] = useState<ProctoringSession | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [events, setEvents] = useState<ProctorEvent[]>([]);
  const [trustScore, setTrustScore] = useState(100);
  const [lastFaceDetected, setLastFaceDetected] = useState<Date | null>(null);
  const [faceCount, setFaceCount] = useState(0);
  const [settings, setSettings] = useState<ProctoringSettings>(defaultSettings);

  const eventQueueRef = useRef<ProctorEvent[]>([]);
  const flushIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Get auth token
  const getAuthToken = useCallback(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('accessToken');
    }
    return null;
  }, []);

  // Start proctoring session
  const startSession = useCallback(
    async (attemptId: string, quizId: string, proctoringSettings: ProctoringSettings) => {
      try {
        const token = getAuthToken();
        if (!token) throw new Error('Not authenticated');

        const response = await fetch(`${apiBaseUrl}/api/proctoring/sessions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            attemptId,
            quizId,
            webcamEnabled: proctoringSettings.webcamRequired,
            screenShareEnabled: proctoringSettings.screenShareRequired,
            faceDetectionEnabled: proctoringSettings.faceDetectionRequired,
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to start proctoring session');
        }

        const data = await response.json();
        setSession({
          id: data.session.id,
          attemptId,
          quizId,
          startedAt: new Date(),
          trustScore: 100,
          webcamEnabled: proctoringSettings.webcamRequired,
          screenShareEnabled: proctoringSettings.screenShareRequired,
          faceDetectionEnabled: proctoringSettings.faceDetectionRequired,
        });
        setSettings(proctoringSettings);
        setIsActive(true);
        setIsRecording(proctoringSettings.recordingRequired);
        setTrustScore(100);
        setEvents([]);

        // Start event flush interval
        flushIntervalRef.current = setInterval(flushEvents, 10000);
      } catch (error) {
        console.error('Failed to start proctoring session:', error);
        throw error;
      }
    },
    [apiBaseUrl, getAuthToken]
  );

  // End proctoring session
  const endSession = useCallback(async () => {
    if (!session) return;

    try {
      const token = getAuthToken();
      if (!token) throw new Error('Not authenticated');

      // Flush remaining events
      await flushEvents();

      await fetch(`${apiBaseUrl}/api/proctoring/sessions/${session.id}/end`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setSession(null);
      setIsActive(false);
      setIsRecording(false);

      if (flushIntervalRef.current) {
        clearInterval(flushIntervalRef.current);
      }
    } catch (error) {
      console.error('Failed to end proctoring session:', error);
    }
  }, [session, apiBaseUrl, getAuthToken]);

  // Flush events to server
  const flushEvents = useCallback(async () => {
    if (!session || eventQueueRef.current.length === 0) return;

    const token = getAuthToken();
    if (!token) return;

    const eventsToFlush = [...eventQueueRef.current];
    eventQueueRef.current = [];

    for (const event of eventsToFlush) {
      try {
        await fetch(`${apiBaseUrl}/api/proctoring/sessions/${session.id}/events`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            type: event.type,
            description: event.description,
            metadata: event.metadata,
          }),
        });
      } catch (error) {
        console.error('Failed to log event:', error);
        // Re-add failed events to queue
        eventQueueRef.current.push(event);
      }
    }
  }, [session, apiBaseUrl, getAuthToken]);

  // Log proctoring event
  const logEvent = useCallback(
    (type: ProctorEventType, description?: string, metadata?: Record<string, any>) => {
      const event: ProctorEvent = {
        type,
        timestamp: new Date(),
        description,
        metadata,
      };

      setEvents((prev) => [...prev, event]);
      eventQueueRef.current.push(event);

      // Update trust score based on event type
      const deductions: Record<ProctorEventType, number> = {
        FACE_NOT_DETECTED: 5,
        MULTIPLE_FACES: 10,
        TAB_SWITCH: 5,
        WINDOW_BLUR: 3,
        COPY_PASTE_ATTEMPT: 5,
        RIGHT_CLICK: 1,
        DEVTOOLS_OPEN: 15,
        SCREEN_SHARE_STOPPED: 10,
        AUDIO_DETECTED: 3,
        PHONE_DETECTED: 10,
        LOOKING_AWAY: 3,
        IDENTITY_MISMATCH: 20,
        RECORDING_STARTED: 0,
        RECORDING_STOPPED: 2,
        RECORDING_ERROR: 5,
      };

      const deduction = deductions[type] || 0;
      if (deduction > 0) {
        setTrustScore((prev) => Math.max(0, prev - deduction));
      }

      // Update face detection timestamp
      if (type !== 'FACE_NOT_DETECTED' && type !== 'MULTIPLE_FACES') {
        // Face was detected
      } else if (type === 'FACE_NOT_DETECTED') {
        // No face detected
      }
    },
    []
  );

  // Upload recording chunk
  const uploadRecordingChunk = useCallback(
    async (blob: Blob, chunkIndex: number, type: 'WEBCAM' | 'SCREEN' | 'AUDIO' = 'WEBCAM') => {
      if (!session) return;

      try {
        const token = getAuthToken();
        if (!token) throw new Error('Not authenticated');

        const formData = new FormData();
        formData.append('video', blob, `${type.toLowerCase()}-chunk-${chunkIndex}.webm`);
        formData.append('type', type);
        formData.append('chunkIndex', String(chunkIndex));

        await fetch(`${apiBaseUrl}/api/proctoring/sessions/${session.id}/recordings`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });
      } catch (error) {
        console.error(`Failed to upload ${type} recording chunk:`, error);
        logEvent('RECORDING_ERROR', `Failed to upload ${type} recording chunk`);
      }
    },
    [session, apiBaseUrl, getAuthToken, logEvent]
  );

  // Submit identity verification
  const submitIdentityVerification = useCallback(
    async (idDocument: File, faceCapture: File) => {
      if (!session) return;

      try {
        const token = getAuthToken();
        if (!token) throw new Error('Not authenticated');

        const formData = new FormData();
        formData.append('idDocument', idDocument);
        formData.append('faceCapture', faceCapture);

        await fetch(`${apiBaseUrl}/api/proctoring/sessions/${session.id}/identity`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: formData,
        });
      } catch (error) {
        console.error('Failed to submit identity verification:', error);
        throw error;
      }
    },
    [session, apiBaseUrl, getAuthToken]
  );

  // Update face count and last detected time
  const handleSetFaceCount = useCallback(
    (count: number) => {
      setFaceCount(count);
      if (count === 1) {
        setLastFaceDetected(new Date());
      }
    },
    []
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (flushIntervalRef.current) {
        clearInterval(flushIntervalRef.current);
      }
    };
  }, []);

  const value: ProctoringContextValue = {
    session,
    isActive,
    isRecording,
    events,
    trustScore,
    lastFaceDetected,
    faceCount,
    startSession,
    endSession,
    logEvent,
    uploadRecordingChunk,
    submitIdentityVerification,
    setFaceCount: handleSetFaceCount,
    settings,
  };

  return (
    <ProctoringContext.Provider value={value}>
      {children}
    </ProctoringContext.Provider>
  );
};

export default ProctoringProvider;
