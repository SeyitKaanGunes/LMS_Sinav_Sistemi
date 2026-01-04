import { BrowserWindow, ipcMain, dialog, app } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';

interface DownloadItem {
    id: string;
    url: string;
    filename: string;
    savePath: string;
    totalBytes: number;
    receivedBytes: number;
    status: 'pending' | 'downloading' | 'completed' | 'failed' | 'paused';
    error?: string;
}

class DownloadManager {
    private downloads: Map<string, DownloadItem> = new Map();
    private mainWindow: BrowserWindow;
    private downloadDir: string;

    constructor(mainWindow: BrowserWindow) {
        this.mainWindow = mainWindow;
        this.downloadDir = path.join(app.getPath('userData'), 'downloads');

        // Ensure download directory exists
        if (!fs.existsSync(this.downloadDir)) {
            fs.mkdirSync(this.downloadDir, { recursive: true });
        }
    }

    async startDownload(url: string, filename?: string): Promise<string> {
        const id = `download-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        const finalFilename = filename || path.basename(new URL(url).pathname) || 'download';
        const savePath = path.join(this.downloadDir, finalFilename);

        const downloadItem: DownloadItem = {
            id,
            url,
            filename: finalFilename,
            savePath,
            totalBytes: 0,
            receivedBytes: 0,
            status: 'pending',
        };

        this.downloads.set(id, downloadItem);
        this.notifyProgress(downloadItem);

        try {
            await this.executeDownload(downloadItem);
        } catch (error) {
            downloadItem.status = 'failed';
            downloadItem.error = (error as Error).message;
            this.notifyProgress(downloadItem);
        }

        return id;
    }

    private executeDownload(item: DownloadItem): Promise<void> {
        return new Promise((resolve, reject) => {
            const protocol = item.url.startsWith('https') ? https : http;

            const request = protocol.get(item.url, (response) => {
                if (response.statusCode === 302 || response.statusCode === 301) {
                    // Handle redirect
                    const redirectUrl = response.headers.location;
                    if (redirectUrl) {
                        item.url = redirectUrl;
                        this.executeDownload(item).then(resolve).catch(reject);
                        return;
                    }
                }

                if (response.statusCode !== 200) {
                    reject(new Error(`HTTP Error: ${response.statusCode}`));
                    return;
                }

                item.totalBytes = parseInt(response.headers['content-length'] || '0', 10);
                item.status = 'downloading';

                const fileStream = fs.createWriteStream(item.savePath);

                response.on('data', (chunk: Buffer) => {
                    item.receivedBytes += chunk.length;
                    this.notifyProgress(item);
                });

                response.pipe(fileStream);

                fileStream.on('finish', () => {
                    fileStream.close();
                    item.status = 'completed';
                    this.notifyProgress(item);
                    resolve();
                });

                fileStream.on('error', (err) => {
                    fs.unlink(item.savePath, () => { }); // Delete partial file
                    reject(err);
                });
            });

            request.on('error', (err) => {
                reject(err);
            });

            request.setTimeout(30000, () => {
                request.destroy();
                reject(new Error('Download timeout'));
            });
        });
    }

    private notifyProgress(item: DownloadItem): void {
        this.mainWindow.webContents.send('download-progress', {
            id: item.id,
            filename: item.filename,
            totalBytes: item.totalBytes,
            receivedBytes: item.receivedBytes,
            progress: item.totalBytes > 0 ? (item.receivedBytes / item.totalBytes) * 100 : 0,
            status: item.status,
            error: item.error,
        });
    }

    getDownload(id: string): DownloadItem | undefined {
        return this.downloads.get(id);
    }

    getAllDownloads(): DownloadItem[] {
        return Array.from(this.downloads.values());
    }

    async openDownload(id: string): Promise<boolean> {
        const item = this.downloads.get(id);
        if (item && item.status === 'completed') {
            const { shell } = require('electron');
            await shell.openPath(item.savePath);
            return true;
        }
        return false;
    }

    async showInFolder(id: string): Promise<boolean> {
        const item = this.downloads.get(id);
        if (item) {
            const { shell } = require('electron');
            shell.showItemInFolder(item.savePath);
            return true;
        }
        return false;
    }

    deleteDownload(id: string): boolean {
        const item = this.downloads.get(id);
        if (item) {
            if (fs.existsSync(item.savePath)) {
                fs.unlinkSync(item.savePath);
            }
            this.downloads.delete(id);
            return true;
        }
        return false;
    }

    getDownloadPath(): string {
        return this.downloadDir;
    }
}

let downloadManager: DownloadManager | null = null;

export function setupDownloadManager(mainWindow: BrowserWindow): void {
    downloadManager = new DownloadManager(mainWindow);

    // IPC handlers for download operations
    ipcMain.handle('download-start', async (_event, url: string, filename?: string) => {
        return downloadManager?.startDownload(url, filename);
    });

    ipcMain.handle('download-list', () => {
        return downloadManager?.getAllDownloads();
    });

    ipcMain.handle('download-open', async (_event, id: string) => {
        return downloadManager?.openDownload(id);
    });

    ipcMain.handle('download-show-in-folder', async (_event, id: string) => {
        return downloadManager?.showInFolder(id);
    });

    ipcMain.handle('download-delete', (_event, id: string) => {
        return downloadManager?.deleteDownload(id);
    });

    ipcMain.handle('download-get-path', () => {
        return downloadManager?.getDownloadPath();
    });

    ipcMain.handle('select-save-location', async () => {
        const result = await dialog.showOpenDialog(mainWindow, {
            properties: ['openDirectory'],
            title: 'İndirme Konumu Seç',
        });
        return result.filePaths[0];
    });
}
