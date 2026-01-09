import { app, BrowserWindow, ipcMain, dialog, Tray, Menu, nativeImage } from 'electron';
import { autoUpdater } from 'electron-updater';
import path from 'path';

// Use app.isPackaged - true when running from packaged app, false in development
const isDev = !app.isPackaged;

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;

// Auto-updater configuration
autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1280,
        height: 720,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js'),
        },
        icon: path.join(__dirname, '../resources/icon.png'),
    });

    // Remote URL for production (tunnel)
    const PRODUCTION_URL = 'https://sinavsistemi.seyitkaangunes.site';

    const startUrl = isDev
        ? 'http://localhost:3000'
        : PRODUCTION_URL;

    mainWindow.loadURL(startUrl);

    // Always open DevTools for debugging (can be removed later)
    mainWindow.webContents.openDevTools();

    // Window event handlers
    mainWindow.on('close', (event) => {
        if (!app.isQuitting) {
            event.preventDefault();
            mainWindow?.hide();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    // Check for updates (not in dev)
    if (!isDev) {
        setTimeout(() => {
            checkForUpdates();
        }, 3000);
    }
}

function createTray() {
    const iconPath = path.join(__dirname, '../resources/tray-icon.png');
    const icon = nativeImage.createFromPath(iconPath);

    tray = new Tray(icon.resize({ width: 16, height: 16 }));

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Aç',
            click: () => {
                mainWindow?.show();
            },
        },
        {
            label: 'Bildirimler',
            click: () => {
                // Open notifications
            },
        },
        { type: 'separator' },
        {
            label: 'Güncelleme Kontrolü',
            click: () => {
                checkForUpdates();
            },
        },
        { type: 'separator' },
        {
            label: 'Çıkış',
            click: () => {
                app.isQuitting = true;
                app.quit();
            },
        },
    ]);

    tray.setToolTip('Mini LMS');
    tray.setContextMenu(contextMenu);

    tray.on('click', () => {
        mainWindow?.isVisible() ? mainWindow?.hide() : mainWindow?.show();
    });
}

// Auto-update functions
function checkForUpdates() {
    autoUpdater.checkForUpdates();
}

autoUpdater.on('update-available', (info) => {
    dialog
        .showMessageBox({
            type: 'info',
            title: 'Güncelleme Mevcut',
            message: `Yeni sürüm mevcut: ${info.version}`,
            buttons: ['İndir', 'Sonra'],
            defaultId: 0,
            cancelId: 1,
        })
        .then((result) => {
            if (result.response === 0) {
                autoUpdater.downloadUpdate();
            }
        });
});

autoUpdater.on('update-not-available', () => {
    if (mainWindow) {
        mainWindow.webContents.send('update-not-available');
    }
});

autoUpdater.on('download-progress', (progress) => {
    if (mainWindow) {
        mainWindow.webContents.send('download-progress', progress);
    }
});

autoUpdater.on('update-downloaded', () => {
    dialog
        .showMessageBox({
            type: 'info',
            title: 'Güncelleme Hazır',
            message: 'Güncelleme indirildi. Şimdi yüklensin mi?',
            buttons: ['Şimdi Yükle', 'Sonra'],
            defaultId: 0,
            cancelId: 1,
        })
        .then((result) => {
            if (result.response === 0) {
                autoUpdater.quitAndInstall();
            }
        });
});

// App lifecycle
app.on('ready', () => {
    createWindow();
    createTray();
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (mainWindow === null) {
        createWindow();
    } else {
        mainWindow.show();
    }
});

// IPC handlers
ipcMain.handle('check-for-updates', async () => {
    if (!isDev) {
        checkForUpdates();
    }
    return { checking: true };
});

ipcMain.handle('get-app-version', () => {
    return app.getVersion();
});

// File system handlers
ipcMain.handle('select-file', async (event, options) => {
    const result = await dialog.showOpenDialog({
        properties: ['openFile', ...(options?.multiSelect ? ['multiSelections'] : [])],
        filters: options?.filters || [],
    });

    return result;
});

ipcMain.handle('select-directory', async () => {
    const result = await dialog.showOpenDialog({
        properties: ['openDirectory'],
    });

    return result;
});

// Download handlers
ipcMain.on('download-file', (event, url) => {
    mainWindow?.webContents.downloadURL(url);
});

export { mainWindow };
