import { ipcMain, systemPreferences } from 'electron';

export function setupMediaHandlers() {
    // Request media access (macOS)
    ipcMain.handle('request-media-access', async (event, type: 'camera' | 'microphone') => {
        if (process.platform !== 'darwin') {
            return true; // Not macOS, assume granted
        }

        const mediaType = type === 'camera' ? 'camera' : 'microphone';
        const status = systemPreferences.getMediaAccessStatus(mediaType);

        if (status === 'granted') {
            return true;
        }

        if (status === 'denied') {
            return false;
        }

        // Request access
        try {
            const granted = await systemPreferences.askForMediaAccess(mediaType);
            return granted;
        } catch (error) {
            console.error(`Failed to request ${mediaType} access:`, error);
            return false;
        }
    });

    // Get available media devices
    ipcMain.handle('get-media-devices', async () => {
        try {
            // This will be called from renderer process navigator.mediaDevices.enumerateDevices()
            return { success: true };
        } catch (error) {
            return { success: false, error: String(error) };
        }
    });
}
