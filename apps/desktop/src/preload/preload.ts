import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
    // App info
    getAppInfo: () => ipcRenderer.invoke('get-app-info'),

    // Configuration
    getConfig: (key: string) => ipcRenderer.invoke('get-config', key),
    setConfig: (key: string, value: any) => ipcRenderer.invoke('set-config', key, value),

    // Window control
    showWindow: () => ipcRenderer.invoke('show-window'),

    // Network status
    isOnline: () => ipcRenderer.invoke('is-online'),

    // Download manager
    download: {
        start: (url: string, filename?: string) => ipcRenderer.invoke('download-start', url, filename),
        list: () => ipcRenderer.invoke('download-list'),
        open: (id: string) => ipcRenderer.invoke('download-open', id),
        showInFolder: (id: string) => ipcRenderer.invoke('download-show-in-folder', id),
        delete: (id: string) => ipcRenderer.invoke('download-delete', id),
        getPath: () => ipcRenderer.invoke('download-get-path'),
        selectSaveLocation: () => ipcRenderer.invoke('select-save-location'),
        onProgress: (callback: (data: any) => void) => {
            ipcRenderer.on('download-progress', (_event, data) => callback(data));
        },
    },

    // Offline sync
    offline: {
        syncCourse: (courseId: string) => ipcRenderer.invoke('sync-course', courseId),
        getCachedCourses: () => ipcRenderer.invoke('get-cached-courses'),
        clearCache: () => ipcRenderer.invoke('clear-cache'),
    },

    // Auto-updater
    updater: {
        checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
        downloadUpdate: () => ipcRenderer.invoke('download-update'),
        installUpdate: () => ipcRenderer.invoke('install-update'),
        onStatus: (callback: (data: any) => void) => {
            ipcRenderer.on('update-status', (_event, data) => callback(data));
        },
    },

    // Media devices
    media: {
        requestPermission: (type: 'camera' | 'microphone') =>
            ipcRenderer.invoke('request-media-permission', type),
        getPermissionStatus: (type: 'camera' | 'microphone') =>
            ipcRenderer.invoke('get-media-permission-status', type),
        requestScreenPermission: () => ipcRenderer.invoke('request-screen-permission'),
    },

    // Navigation events from main process
    onNavigate: (callback: (path: string) => void) => {
        ipcRenderer.on('navigate', (_event, path) => callback(path));
    },

    // Platform info
    platform: process.platform,
    arch: process.arch,
});

// Type definitions for TypeScript
declare global {
    interface Window {
        electronAPI: {
            getAppInfo: () => Promise<{
                version: string;
                name: string;
                platform: string;
                arch: string;
            }>;
            getConfig: (key: string) => Promise<any>;
            setConfig: (key: string, value: any) => Promise<boolean>;
            showWindow: () => Promise<void>;
            isOnline: () => Promise<boolean>;
            download: {
                start: (url: string, filename?: string) => Promise<string>;
                list: () => Promise<any[]>;
                open: (id: string) => Promise<boolean>;
                showInFolder: (id: string) => Promise<boolean>;
                delete: (id: string) => Promise<boolean>;
                getPath: () => Promise<string>;
                selectSaveLocation: () => Promise<string | undefined>;
                onProgress: (callback: (data: any) => void) => void;
            };
            offline: {
                syncCourse: (courseId: string) => Promise<boolean>;
                getCachedCourses: () => Promise<any[]>;
                clearCache: () => Promise<void>;
            };
            updater: {
                checkForUpdates: () => Promise<{ success: boolean; version?: string; error?: string }>;
                downloadUpdate: () => Promise<{ success: boolean; error?: string }>;
                installUpdate: () => void;
                onStatus: (callback: (data: any) => void) => void;
            };
            media: {
                requestPermission: (type: 'camera' | 'microphone') => Promise<boolean>;
                getPermissionStatus: (type: 'camera' | 'microphone') => Promise<string>;
                requestScreenPermission: () => Promise<boolean>;
            };
            onNavigate: (callback: (path: string) => void) => void;
            platform: string;
            arch: string;
        };
    }
}
