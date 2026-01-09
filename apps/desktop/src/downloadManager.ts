import { ipcMain, session, DownloadItem, app } from 'electron';
import path from 'path';
import fs from 'fs';
import Store from 'electron-store';

const store = new Store();

interface Download {
    id: string;
    url: string;
    filename: string;
    totalBytes: number;
    receivedBytes: number;
    state: 'progressing' | 'completed' | 'cancelled' | 'interrupted';
    savePath: string;
    startTime: number;
}

class DownloadManager {
    private downloads = new Map<string, Download>();
    private downloadItems = new Map<string, DownloadItem>();

    constructor() {
        this.setupDownloadHandler();
    }

    private setupDownloadHandler() {
        session.defaultSession.on('will-download', (event, item, webContents) => {
            const id = Date.now().toString();
            const filename = item.getFilename();
            const savePath = path.join(app.getPath('downloads'), filename);

            // Set save path
            item.setSavePath(savePath);

            const download: Download = {
                id,
                url: item.getURL(),
                filename,
                totalBytes: item.getTotalBytes(),
                receivedBytes: 0,
                state: 'progressing',
                savePath,
                startTime: Date.now(),
            };

            this.downloads.set(id, download);
            this.downloadItems.set(id, item);

            // Send start event
            webContents.send('download-started', { id, filename });

            item.on('updated', (event, state) => {
                if (state === 'progressing') {
                    download.receivedBytes = item.getReceivedBytes();
                    download.totalBytes = item.getTotalBytes();

                    const progress = {
                        id,
                        filename,
                        percent: (download.receivedBytes / download.totalBytes) * 100,
                        receivedBytes: download.receivedBytes,
                        totalBytes: download.totalBytes,
                    };

                    webContents.send('download-progress', progress);
                }
            });

            item.once('done', (event, state) => {
                download.state = state as any;

                if (state === 'completed') {
                    webContents.send('download-complete', {
                        id,
                        filename,
                        savePath,
                    });
                } else if (state === 'cancelled') {
                    webContents.send('download-cancelled', { id });
                } else if (state === 'interrupted') {
                    webContents.send('download-failed', { id, error: 'Download interrupted' });
                }

                // Clean up after 1 minute
                setTimeout(() => {
                    this.downloads.delete(id);
                    this.downloadItems.delete(id);
                }, 60000);
            });
        });
    }

    getDownload(id: string): Download | undefined {
        return this.downloads.get(id);
    }

    getAllDownloads(): Download[] {
        return Array.from(this.downloads.values());
    }

    pauseDownload(id: string): boolean {
        const item = this.downloadItems.get(id);
        if (item && item.canResume()) {
            item.pause();
            return true;
        }
        return false;
    }

    resumeDownload(id: string): boolean {
        const item = this.downloadItems.get(id);
        if (item && item.canResume()) {
            item.resume();
            return true;
        }
        return false;
    }

    cancelDownload(id: string): boolean {
        const item = this.downloadItems.get(id);
        if (item) {
            item.cancel();
            return true;
        }
        return false;
    }
}

// Offline storage manager
class OfflineStorage {
    private dataDir: string;

    constructor() {
        this.dataDir = path.join(app.getPath('userData'), 'offline');
        this.ensureDataDir();
    }

    private ensureDataDir() {
        if (!fs.existsSync(this.dataDir)) {
            fs.mkdirSync(this.dataDir, { recursive: true });
        }
    }

    async saveData(key: string, data: any): Promise<void> {
        const filePath = path.join(this.dataDir, `${key}.json`);
        const jsonData = JSON.stringify(data, null, 2);
        fs.writeFileSync(filePath, jsonData, 'utf-8');
    }

    async getData(key: string): Promise<any> {
        const filePath = path.join(this.dataDir, `${key}.json`);

        if (!fs.existsSync(filePath)) {
            return null;
        }

        const jsonData = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(jsonData);
    }

    async deleteData(key: string): Promise<void> {
        const filePath = path.join(this.dataDir, `${key}.json`);

        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    }

    async saveFile(key: string, buffer: Buffer): Promise<string> {
        const filePath = path.join(this.dataDir, key);
        fs.writeFileSync(filePath, buffer);
        return filePath;
    }

    async getFile(key: string): Promise<Buffer | null> {
        const filePath = path.join(this.dataDir, key);

        if (!fs.existsSync(filePath)) {
            return null;
        }

        return fs.readFileSync(filePath);
    }
}

// Export instances
export const downloadManager = new DownloadManager();
export const offlineStorage = new OfflineStorage();

// IPC handlers
export function setupDownloadHandlers() {
    ipcMain.handle('get-downloads', () => {
        return downloadManager.getAllDownloads();
    });

    ipcMain.handle('pause-download', (event, id: string) => {
        return downloadManager.pauseDownload(id);
    });

    ipcMain.handle('resume-download', (event, id: string) => {
        return downloadManager.resumeDownload(id);
    });

    ipcMain.handle('cancel-download', (event, id: string) => {
        return downloadManager.cancelDownload(id);
    });
}

export function setupOfflineHandlers() {
    ipcMain.handle('save-offline-data', async (event, key: string, data: any) => {
        await offlineStorage.saveData(key, data);
    });

    ipcMain.handle('get-offline-data', async (event, key: string) => {
        return await offlineStorage.getData(key);
    });

    ipcMain.handle('delete-offline-data', async (event, key: string) => {
        await offlineStorage.deleteData(key);
    });

    ipcMain.handle('save-offline-file', async (event, key: string, buffer: Buffer) => {
        return await offlineStorage.saveFile(key, buffer);
    });

    ipcMain.handle('get-offline-file', async (event, key: string) => {
        return await offlineStorage.getFile(key);
    });
}
