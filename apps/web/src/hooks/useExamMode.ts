'use client';

import { useEffect, useCallback, useState, useRef } from 'react';

interface ExamModeOptions {
  enabled: boolean;
  allowedDomains?: string[];
  onViolation?: (type: string, details?: string) => void;
}

interface Violation {
  type: string;
  timestamp: Date;
  details?: string;
}

export function useExamMode({ enabled, allowedDomains, onViolation }: ExamModeOptions) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [violations, setViolations] = useState<Violation[]>([]);
  const [warningCount, setWarningCount] = useState(0);
  const violationCountRef = useRef(0);

  const logViolation = useCallback((type: string, details?: string) => {
    const violation: Violation = { type, timestamp: new Date(), details };
    setViolations(prev => [...prev, violation]);
    violationCountRef.current++;
    setWarningCount(violationCountRef.current);
    onViolation?.(type, details);
    console.warn(`[ExamMode] Violation: ${type}`, details);
  }, [onViolation]);

  // Request fullscreen
  const enterFullscreen = useCallback(async () => {
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      }
    } catch (err) {
      console.error('[ExamMode] Fullscreen failed:', err);
    }
  }, []);

  // Exit fullscreen
  const exitFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch (err) {
      console.error('[ExamMode] Exit fullscreen failed:', err);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;

    // Block context menu (right-click)
    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      logViolation('CONTEXT_MENU', 'Right-click blocked');
    };

    // Block copy/cut/paste
    const handleCopyPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      logViolation('CLIPBOARD', `${e.type} blocked`);
    };

    // Block keyboard shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      // Block PrintScreen
      if (e.key === 'PrintScreen') {
        e.preventDefault();
        logViolation('PRINTSCREEN', 'Screenshot attempt detected');
        return;
      }

      // Block Ctrl+C, Ctrl+V, Ctrl+X
      if (e.ctrlKey && ['c', 'v', 'x'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        logViolation('CLIPBOARD', `Ctrl+${e.key.toUpperCase()} blocked`);
        return;
      }

      // Block F12 (DevTools)
      if (e.key === 'F12') {
        e.preventDefault();
        logViolation('DEVTOOLS', 'F12 blocked');
        return;
      }

      // Block Ctrl+Shift+I/J/C (DevTools)
      if (e.ctrlKey && e.shiftKey && ['i', 'j', 'c'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        logViolation('DEVTOOLS', 'DevTools shortcut blocked');
        return;
      }
    };

    // Detect tab/window change
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        logViolation('VISIBILITY', 'Tab/window lost focus');
      }
    };

    const handleBlur = () => {
      logViolation('BLUR', 'Window lost focus');
    };

    // Fullscreen change handler
    const handleFullscreenChange = () => {
      const inFullscreen = !!document.fullscreenElement;
      setIsFullscreen(inFullscreen);
      if (!inFullscreen) {
        logViolation('FULLSCREEN_EXIT', 'Exited fullscreen');
      }
    };

    // DevTools detection (basic)
    let devToolsOpen = false;
    const detectDevTools = () => {
      const widthThreshold = window.outerWidth - window.innerWidth > 160;
      const heightThreshold = window.outerHeight - window.innerHeight > 160;

      if (widthThreshold || heightThreshold) {
        if (!devToolsOpen) {
          devToolsOpen = true;
          logViolation('DEVTOOLS', 'DevTools may be open (size difference detected)');
        }
      } else {
        devToolsOpen = false;
      }
    };

    // Block external links
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const link = target.closest('a');

      if (link && link.href) {
        try {
          const url = new URL(link.href);
          const currentHost = window.location.host;

          // Check if external
          if (url.host !== currentHost) {
            // Check whitelist
            if (allowedDomains && allowedDomains.length > 0) {
              const isAllowed = allowedDomains.some(domain =>
                url.host === domain || url.host.endsWith('.' + domain)
              );

              if (!isAllowed) {
                e.preventDefault();
                logViolation('URL_BLOCKED', `External link blocked: ${url.host}`);
              }
            } else {
              e.preventDefault();
              logViolation('URL_BLOCKED', `External link blocked: ${url.host}`);
            }
          }
        } catch {
          // Invalid URL, allow
        }
      }
    };

    // Add event listeners
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyPaste);
    document.addEventListener('cut', handleCopyPaste);
    document.addEventListener('paste', handleCopyPaste);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('click', handleClick, true);
    window.addEventListener('blur', handleBlur);

    // DevTools check interval
    const devToolsInterval = setInterval(detectDevTools, 1000);

    // Auto-enter fullscreen
    enterFullscreen();

    // Cleanup
    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyPaste);
      document.removeEventListener('cut', handleCopyPaste);
      document.removeEventListener('paste', handleCopyPaste);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('click', handleClick, true);
      window.removeEventListener('blur', handleBlur);
      clearInterval(devToolsInterval);
    };
  }, [enabled, allowedDomains, logViolation, enterFullscreen]);

  return {
    isFullscreen,
    violations,
    warningCount,
    enterFullscreen,
    exitFullscreen,
  };
}
