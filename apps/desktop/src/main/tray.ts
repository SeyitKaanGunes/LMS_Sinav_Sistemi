import { Tray, Menu, nativeImage, BrowserWindow, app } from 'electron';
import * as path from 'path';
import Store from 'electron-store';

let tray: Tray | null = null;

export function createTray(mainWindow: BrowserWindow | null, store: Store): void {
    // Create tray icon
    const iconPath = path.join(__dirname, '../../resources/icon.png');
    let trayIcon = nativeImage.createFromPath(iconPath);

    // Resize for tray (16x16 on Windows, 22x22 on macOS)
    if (process.platform === 'win32') {
        trayIcon = trayIcon.resize({ width: 16, height: 16 });
    } else if (process.platform === 'darwin') {
        trayIcon = trayIcon.resize({ width: 22, height: 22 });
    }

    tray = new Tray(trayIcon);
    tray.setToolTip('Mini LMS');

    const contextMenu = Menu.buildFromTemplate([
        {
            label: 'Mini LMS\'i Aç',
            click: () => {
                mainWindow?.show();
                mainWindow?.focus();
            },
        },
        { type: 'separator' },
        {
            label: 'Bildirimler',
            enabled: false,
        },
        { type: 'separator' },
        {
            label: 'Ayarlar',
            submenu: [
                {
                    label: 'Simge durumuna küçült',
                    type: 'checkbox',
                    checked: store.get('minimizeToTray') as boolean,
                    click: (menuItem) => {
                        store.set('minimizeToTray', menuItem.checked);
                    },
                },
                {
                    label: 'Otomatik güncelleme',
                    type: 'checkbox',
                    checked: store.get('autoUpdate') as boolean,
                    click: (menuItem) => {
                        store.set('autoUpdate', menuItem.checked);
                    },
                },
            ],
        },
        { type: 'separator' },
        {
            label: 'Çevrimdışı İçerikler',
            click: () => {
                mainWindow?.show();
                mainWindow?.webContents.send('navigate', '/offline');
            },
        },
        {
            label: 'İndirilenler',
            click: () => {
                mainWindow?.show();
                mainWindow?.webContents.send('navigate', '/downloads');
            },
        },
        { type: 'separator' },
        {
            label: `Sürüm ${app.getVersion()}`,
            enabled: false,
        },
        { type: 'separator' },
        {
            label: 'Çıkış',
            click: () => {
                (app as any).isQuitting = true;
                app.quit();
            },
        },
    ]);

    tray.setContextMenu(contextMenu);

    // Double-click to show window
    tray.on('double-click', () => {
        mainWindow?.show();
        mainWindow?.focus();
    });
}

export function destroyTray(): void {
    if (tray) {
        tray.destroy();
        tray = null;
    }
}

export function updateTrayMenu(mainWindow: BrowserWindow | null, store: Store): void {
    // Recreate tray menu with updated data (e.g., notifications count)
    if (tray) {
        destroyTray();
        createTray(mainWindow, store);
    }
}
