'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

type H5PContent = {
  id: string;
  title: string;
  description: string | null;
  extractedUrl: string;
  h5pFileUrl: string;
  libraryName: string;
  majorVersion: number;
  minorVersion: number;
};

type H5PAttempt = {
  id: string;
  startedAt: string;
};

declare global {
  interface Window {
    H5PStandalone?: any;
    H5P?: any;
  }
}

const loadedScripts = new Map<string, Promise<void>>();

function loadScriptOnce(src: string): Promise<void> {
  const existing = loadedScripts.get(src);
  if (existing) return existing;

  const promise = new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = src;
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.body.appendChild(tag);
  });

  loadedScripts.set(src, promise);
  return promise;
}

function toProxyPath(url: string): string {
  return url.startsWith('/h5p/') ? url.replace(/^\/h5p\//, '/h5p-content/') : url;
}

export default function H5PPlayerPage() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const h5pContentId = params.id as string;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const xapiHandlerRef = useRef<((event: any) => void) | null>(null);
  const completedSentRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [playerLoading, setPlayerLoading] = useState(true);
  const [error, setError] = useState('');
  const [content, setContent] = useState<H5PContent | null>(null);
  const [attempt, setAttempt] = useState<H5PAttempt | null>(null);

  const extractedPath = useMemo(() => {
    if (!content?.extractedUrl) return '';
    return toProxyPath(content.extractedUrl);
  }, [content?.extractedUrl]);

  useEffect(() => {
    completedSentRef.current = false;
    setContent(null);
    setAttempt(null);
    setError('');
    setLoading(true);

    const load = async () => {
      try {
        const loadedContent = await api.request<H5PContent>(`/h5p/${h5pContentId}`);
        setContent(loadedContent);

        try {
          const startedAttempt = await api.request<H5PAttempt>(`/h5p/${h5pContentId}/start`, { method: 'POST' });
          setAttempt(startedAttempt);
        } catch {
          // Attempt is optional for playback; scoring is still captured from xAPI.
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load H5P content');
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [h5pContentId]);

  useEffect(() => {
    if (!content || !extractedPath) return;
    if (!containerRef.current) return;

    let cancelled = false;

    const cleanupXapiListener = () => {
      try {
        const dispatcher = window.H5P?.externalDispatcher;
        const handler = xapiHandlerRef.current;
        if (dispatcher && handler) {
          if (typeof dispatcher.off === 'function') dispatcher.off('xAPI', handler);
          else if (typeof dispatcher.removeListener === 'function') dispatcher.removeListener('xAPI', handler);
        }
      } catch {
        // ignore
      } finally {
        xapiHandlerRef.current = null;
      }
    };

    const initPlayer = async () => {
      try {
        setPlayerLoading(true);
        setError('');

        await loadScriptOnce('/h5p-standalone/main.bundle.js');
        if (cancelled) return;

        const el = containerRef.current;
        if (!el) return;
        el.innerHTML = '';

        if (!window.H5PStandalone?.H5P) {
          throw new Error('H5P player assets are missing. Run `pnpm --filter web install` and reload.');
        }

        const options = {
          h5pJsonPath: extractedPath,
          frameJs: '/h5p-standalone/frame.bundle.js',
          frameCss: '/h5p-standalone/styles/h5p.css',
          fullScreen: true,
          export: false,
          embed: false,
          icon: false,
          copyright: true,
          user: user?.name && user?.email ? { name: user.name, mail: user.email } : undefined,
          xAPIObjectIRI: `${window.location.origin}/h5p/${content.id}`,
        };

        cleanupXapiListener();

        await new window.H5PStandalone.H5P(el, options);
        if (cancelled) return;

        const handler = async (event: any) => {
          const statement = event?.data?.statement;
          const verbId: string | undefined = statement?.verb?.id;

          // Keep traffic low: only send completion-like events.
          if (!verbId || (!verbId.includes('completed') && !verbId.includes('passed') && !verbId.includes('failed'))) {
            return;
          }

          if (completedSentRef.current) return;
          completedSentRef.current = true;

          try {
            await api.request(`/h5p/${content.id}/xapi`, {
              method: 'POST',
              body: statement,
            });
          } catch {
            // ignore xAPI delivery failures (does not block learner)
          }
        };

        xapiHandlerRef.current = handler;

        const dispatcher = window.H5P?.externalDispatcher;
        if (dispatcher?.on) {
          dispatcher.on('xAPI', handler);
        }
      } catch (err: any) {
        setError(err.message || 'Failed to initialize H5P player');
      } finally {
        setPlayerLoading(false);
      }
    };

    initPlayer();

    return () => {
      cancelled = true;
      cleanupXapiListener();
      if (containerRef.current) containerRef.current.innerHTML = '';
    };
  }, [content, extractedPath, user?.email, user?.name]);

  const handleExit = () => {
    router.push('/h5p');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading H5P content...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="text-red-500 text-5xl mb-4">❌</div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Failed to Load</h2>
          <p className="text-gray-600 mb-6">{error}</p>
          <button
            onClick={() => router.push('/h5p')}
            className="bg-green-600 text-white px-6 py-2 rounded-lg hover:bg-green-700"
          >
            Back to H5P
          </button>
        </div>
      </div>
    );
  }

  if (!content) return null;

  return (
    <div className="fixed inset-0 flex flex-col bg-gray-100">
      <div className="bg-white border-b border-gray-200 p-4 flex justify-between items-center">
        <div className="flex items-center space-x-4">
          <button onClick={handleExit} className="text-gray-600 hover:text-gray-900" title="Exit H5P">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          <div>
            <h1 className="text-lg font-semibold">H5P Player</h1>
            <p className="text-xs text-gray-500">
              {content.title}  {content.libraryName} {content.majorVersion}.{content.minorVersion}
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          {attempt && (
            <div className="text-sm text-gray-500">
              Attempt: {attempt.id.slice(0, 8)}...
            </div>
          )}
          <button onClick={handleExit} className="bg-gray-200 hover:bg-gray-300 text-gray-700 px-4 py-2 rounded-lg transition">
            Exit
          </button>
        </div>
      </div>

      <div className="flex-1 relative overflow-auto">
        {playerLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70 z-10">
            <div className="text-center">
              <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-green-600 mx-auto mb-3"></div>
              <p className="text-gray-700">Initializing player...</p>
            </div>
          </div>
        )}

        <div className="max-w-5xl mx-auto p-4">
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <div ref={containerRef} />
          </div>
        </div>
      </div>

      <div className="bg-white border-t border-gray-200 px-4 py-2 text-xs text-gray-500">
        <p>💡 Tip: Completion is captured via xAPI and saved to the LMS.</p>
      </div>
    </div>
  );
}

