import { useEffect } from 'react';
import * as ScreenCapture from 'expo-screen-capture';

/**
 * Prevent screenshots during quiz
 * Uses expo-screen-capture to block screenshots
 */
export function useScreenshotPrevention() {
    useEffect(() => {
        let isActive = true;

        const preventScreenshots = async () => {
            try {
                // Check if screen capture is available
                const hasPermissions = await ScreenCapture.hasPermissionsAsync();

                if (hasPermissions) {
                    await ScreenCapture.preventScreenCaptureAsync();
                    console.log('[Anti-Cheat] Screenshot prevention enabled');
                }
            } catch (error) {
                console.error('[Anti-Cheat] Screenshot prevention error:', error);
            }
        };

        preventScreenshots();

        // Cleanup: Re-allow screenshots when component unmounts
        return () => {
            if (isActive) {
                ScreenCapture.allowScreenCaptureAsync().catch(console.error);
                console.log('[Anti-Cheat] Screenshot prevention disabled');
            }
            isActive = false;
        };
    }, []);
}
