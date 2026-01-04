import { ipcMain, systemPreferences, dialog } from 'electron';

interface MediaDevice {
    deviceId: string;
    kind: 'audioinput' | 'audiooutput' | 'videoinput';
    label: string;
}

export function setupMediaDevices(): void {
    // Handle media permission requests
    ipcMain.handle('request-media-permission', async (_event, mediaType: 'camera' | 'microphone') => {
        if (process.platform === 'darwin') {
            // macOS requires explicit permission request
            const status = systemPreferences.getMediaAccessStatus(mediaType);

            if (status === 'not-determined') {
                const granted = await systemPreferences.askForMediaAccess(mediaType);
                return granted;
            }

            if (status === 'denied' || status === 'restricted') {
                dialog.showMessageBox({
                    type: 'warning',
                    title: 'İzin Gerekli',
                    message: `${mediaType === 'camera' ? 'Kamera' : 'Mikrofon'} erişimi için Sistem Tercihleri'nden izin vermeniz gerekiyor.`,
                    buttons: ['Tamam'],
                });
                return false;
            }

            return status === 'granted';
        }

        // Windows and Linux - permissions are handled by the browser/Electron automatically
        return true;
    });

    ipcMain.handle('get-media-permission-status', (_event, mediaType: 'camera' | 'microphone') => {
        if (process.platform === 'darwin') {
            return systemPreferences.getMediaAccessStatus(mediaType);
        }
        // For Windows/Linux, assume granted (handled at runtime)
        return 'granted';
    });

    ipcMain.handle('get-media-devices', async () => {
        // This will be handled by the renderer process using navigator.mediaDevices
        // We just provide IPC bridge for permission handling
        return { success: true };
    });

    // Handle screen capture permission (for screen recording/sharing)
    ipcMain.handle('request-screen-permission', async () => {
        if (process.platform === 'darwin') {
            const status = systemPreferences.getMediaAccessStatus('screen');

            if (status !== 'granted') {
                dialog.showMessageBox({
                    type: 'info',
                    title: 'Ekran Kaydı İzni',
                    message: 'Ekran paylaşımı için Sistem Tercihleri > Güvenlik ve Gizlilik > Gizlilik > Ekran Kaydı bölümünden Mini LMS\'e izin vermeniz gerekiyor.',
                    buttons: ['Tamam'],
                });
                return false;
            }

            return true;
        }

        return true;
    });
}

// Utility function to check all media permissions
export async function checkAllMediaPermissions(): Promise<{
    camera: string;
    microphone: string;
    screen: string;
}> {
    if (process.platform === 'darwin') {
        return {
            camera: systemPreferences.getMediaAccessStatus('camera'),
            microphone: systemPreferences.getMediaAccessStatus('microphone'),
            screen: systemPreferences.getMediaAccessStatus('screen'),
        };
    }

    // For Windows/Linux
    return {
        camera: 'granted',
        microphone: 'granted',
        screen: 'granted',
    };
}
