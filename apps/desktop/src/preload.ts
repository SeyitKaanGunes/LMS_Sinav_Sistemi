import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electron', {
    // App info
    getAppVersion: () => ipcRenderer.invoke('get-app-version'),

    // Updates
    checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
    onUpdateAvailable: (callback: (info: any) => void) => {
        ipcRenderer.on('update-available', (_, info) => callback(info));
    },
    onUpdateNotAvailable: (callback: () => void) => {
        ipcRenderer.on('update-not-available', () => callback());
    },
    onDownloadProgress: (callback: (progress: any) => void) => {
        ipcRenderer.on('download-progress', (_, progress) => callback(progress));
    },

    // File system
    selectFile: (options?: any) => ipcRenderer.invoke('select-file', options),
    selectDirectory: () => ipcRenderer.invoke('select-directory'),

    // Downloads
    downloadFile: (url: string) => ipcRenderer.send('download-file', url),
    onDownloadProgress: (callback: (progress: any) => void) => {
        ipcRenderer.on('download-progress', (_, progress) => callback(progress));
    },
    onDownloadComplete: (callback: (file: any) => void) => {
        ipcRenderer.on('download-complete', (_, file) => callback(file));
    },

    // Offline sync
    saveOfflineData: (key: string, data: any) => ipcRenderer.invoke('save-offline-data', key, data),
    getOfflineData: (key: string) => ipcRenderer.invoke('get-offline-data', key),
    deleteOfflineData: (key: string) => ipcRenderer.invoke('delete-offline-data', key),

    // Media devices
    getMediaDevices: () => ipcRenderer.invoke('get-media-devices'),
    requestMediaAccess: (type: 'camera' | 'microphone') =>
        ipcRenderer.invoke('request-media-access', type),
});

// Type definitions for TypeScript
export interface IElectronAPI {
    getAppVersion: () => Promise<string>;
    checkForUpdates: () => Promise<any>;
    onUpdateAvailable: (callback: (info: any) => void) => void;
    onUpdateNotAvailable: (callback: () => void) => void;
    onDownloadProgress: (callback: (progress: any) => void) => void;
    selectFile: (options?: any) => Promise<any>;
    selectDirectory: () => Promise<any>;
    downloadFile: (url: string) => void;
    onDownloadComplete: (callback: (file: any) => void) => void;
    saveOfflineData: (key: string, data: any) => Promise<void>;
    getOfflineData: (key: string) => Promise<any>;
    deleteOfflineData: (key: string) => Promise<void>;
    getMediaDevices: () => Promise<MediaDeviceInfo[]>;
    requestMediaAccess: (type: 'camera' | 'microphone') => Promise<boolean>;
}

declare global {
    interface Window {
        electron: IElectronAPI;
    }
}
