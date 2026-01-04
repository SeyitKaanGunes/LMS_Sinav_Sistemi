import { autoUpdater, UpdateInfo } from 'electron-updater';
import { BrowserWindow, dialog, ipcMain } from 'electron';
import log from 'electron-log';

export function setupAutoUpdater(mainWindow: BrowserWindow | null): void {
    // Configure logging
    autoUpdater.logger = log;
    log.transports.file.level = 'info';

    // Configure auto-updater
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;

    // Check for updates on startup
    autoUpdater.checkForUpdates().catch((err: Error) => {
        log.error('Update check failed:', err);
    });

    // Check for updates every 4 hours
    setInterval(() => {
        autoUpdater.checkForUpdates().catch((err: Error) => {
            log.error('Periodic update check failed:', err);
        });
    }, 4 * 60 * 60 * 1000);

    // Event handlers
    autoUpdater.on('checking-for-update', () => {
        log.info('Checking for updates...');
        mainWindow?.webContents.send('update-status', {
            status: 'checking',
            message: 'Güncelleme kontrol ediliyor...',
        });
    });

    autoUpdater.on('update-available', (info: UpdateInfo) => {
        log.info('Update available:', info.version);

        mainWindow?.webContents.send('update-status', {
            status: 'available',
            message: `Yeni sürüm mevcut: v${info.version}`,
            version: info.version,
        });

        // Show dialog to user
        if (mainWindow) {
            dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Güncelleme Mevcut',
                message: `Mini LMS v${info.version} mevcut. Şimdi indirmek ister misiniz?`,
                buttons: ['İndir', 'Daha Sonra'],
                defaultId: 0,
                cancelId: 1,
            }).then(({ response }) => {
                if (response === 0) {
                    autoUpdater.downloadUpdate();
                }
            });
        }
    });

    autoUpdater.on('update-not-available', () => {
        log.info('No updates available');
        mainWindow?.webContents.send('update-status', {
            status: 'not-available',
            message: 'Uygulama güncel.',
        });
    });

    autoUpdater.on('download-progress', (progress: { percent: number; bytesPerSecond: number; transferred: number; total: number }) => {
        log.info(`Download progress: ${progress.percent.toFixed(1)}%`);
        mainWindow?.webContents.send('update-status', {
            status: 'downloading',
            message: `İndiriliyor: ${progress.percent.toFixed(1)}%`,
            progress: progress.percent,
            bytesPerSecond: progress.bytesPerSecond,
            transferred: progress.transferred,
            total: progress.total,
        });
    });

    autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
        log.info('Update downloaded:', info.version);

        mainWindow?.webContents.send('update-status', {
            status: 'downloaded',
            message: `v${info.version} indirildi. Yeniden başlatmak için tıklayın.`,
            version: info.version,
        });

        // Show dialog to restart
        if (mainWindow) {
            dialog.showMessageBox(mainWindow, {
                type: 'info',
                title: 'Güncelleme Hazır',
                message: `Mini LMS v${info.version} indirildi. Yüklemek için uygulamayı yeniden başlatın.`,
                buttons: ['Şimdi Yeniden Başlat', 'Daha Sonra'],
                defaultId: 0,
                cancelId: 1,
            }).then(({ response }) => {
                if (response === 0) {
                    autoUpdater.quitAndInstall(false, true);
                }
            });
        }
    });

    autoUpdater.on('error', (err: Error) => {
        log.error('Auto-updater error:', err);
        mainWindow?.webContents.send('update-status', {
            status: 'error',
            message: 'Güncelleme kontrol edilemedi.',
            error: err.message,
        });
    });

    // IPC handlers for manual update control
    ipcMain.handle('check-for-updates', async () => {
        try {
            const result = await autoUpdater.checkForUpdates();
            return { success: true, version: result?.updateInfo?.version };
        } catch (error) {
            return { success: false, error: (error as Error).message };
        }
    });

    ipcMain.handle('download-update', async () => {
        try {
            await autoUpdater.downloadUpdate();
            return { success: true };
        } catch (error) {
            return { success: false, error: (error as Error).message };
        }
    });

    ipcMain.handle('install-update', () => {
        autoUpdater.quitAndInstall(false, true);
    });
}
