import { app, BrowserWindow, ipcMain, session, clipboard, shell, net } from 'electron';
import * as path from 'path';
import { createTray, destroyTray } from './tray';
import { setupAutoUpdater } from './auto-updater';
import { setupDownloadManager } from './download-manager';
import { OfflineSync } from './offline-sync';
import { setupMediaDevices } from './media-devices';
import Store from 'electron-store';

// Type for app with isQuitting property
type AppWithQuitting = typeof app & { isQuitting?: boolean };
const appWithQuitting = app as AppWithQuitting;

// Check if we're in development mode
const isDev = !app.isPackaged;

// Initialize store for persistent data
const store = new Store({
    name: 'mini-lms-config',
    defaults: {
        windowBounds: { width: 1280, height: 800 },
        apiUrl: isDev ? 'http://localhost:4000' : 'https://sinavsistemi.seyitkaangunes.site',
        webUrl: isDev ? 'http://localhost:3000' : 'https://sinavsistemi.seyitkaangunes.site',
        minimizeToTray: true,
        autoUpdate: true,
    },
});

let mainWindow: BrowserWindow | null = null;
let offlineSync: OfflineSync | null = null;

// Check if quiz requires SEB using Electron's net module
async function checkQuizSEB(quizId: string, token: string | null): Promise<{ sebRequired: boolean; quiz: any } | null> {
    return new Promise((resolve) => {
        try {
            const apiUrl = store.get('apiUrl') as string;
            const url = `${apiUrl}/api/quizzes/${quizId}`;

            const request = net.request({
                method: 'GET',
                url,
            });

            request.setHeader('Content-Type', 'application/json');
            if (token) {
                request.setHeader('Authorization', `Bearer ${token}`);
            }

            let responseData = '';

            request.on('response', (response) => {
                if (response.statusCode !== 200) {
                    resolve(null);
                    return;
                }

                response.on('data', (chunk) => {
                    responseData += chunk.toString();
                });

                response.on('end', () => {
                    try {
                        const data = JSON.parse(responseData);
                        resolve({
                            sebRequired: data.quiz?.sebRequired || false,
                            quiz: data.quiz,
                        });
                    } catch (e) {
                        console.error('[SEB Check] Parse error:', e);
                        resolve(null);
                    }
                });
            });

            request.on('error', (error) => {
                console.error('[SEB Check] Request error:', error);
                resolve(null);
            });

            request.end();
        } catch (error) {
            console.error('[SEB Check] Error:', error);
            resolve(null);
        }
    });
}

// Generate SEB info page HTML
function generateSEBPage(quiz: any, sebLink: string): string {
    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Safe Exam Browser Gerekli - ${quiz.title}</title>
        <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body {
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
                min-height: 100vh;
                display: flex;
                align-items: center;
                justify-content: center;
                padding: 20px;
            }
            .card {
                background: white;
                border-radius: 16px;
                padding: 40px;
                max-width: 500px;
                width: 100%;
                box-shadow: 0 20px 60px rgba(0,0,0,0.3);
                text-align: center;
            }
            .icon { font-size: 64px; margin-bottom: 20px; }
            h1 { color: #1f2937; font-size: 24px; margin-bottom: 12px; }
            .subtitle { color: #6b7280; font-size: 14px; margin-bottom: 24px; line-height: 1.6; }
            .quiz-title {
                background: #f3f4f6;
                padding: 12px 16px;
                border-radius: 8px;
                color: #374151;
                font-weight: 500;
                margin-bottom: 24px;
            }
            .link-box {
                background: #f9fafb;
                border: 1px solid #e5e7eb;
                border-radius: 8px;
                padding: 16px;
                margin-bottom: 20px;
                text-align: left;
            }
            .link-label { font-size: 12px; color: #6b7280; margin-bottom: 8px; font-weight: 600; }
            .link-text {
                font-family: monospace;
                font-size: 13px;
                color: #1f2937;
                word-break: break-all;
                background: #fff;
                padding: 8px;
                border-radius: 4px;
                border: 1px solid #e5e7eb;
            }
            .btn {
                display: block;
                width: 100%;
                padding: 14px 24px;
                border: none;
                border-radius: 10px;
                font-size: 16px;
                font-weight: 600;
                cursor: pointer;
                margin-bottom: 12px;
                transition: transform 0.2s, box-shadow 0.2s;
            }
            .btn:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
            .btn-primary { background: #2563eb; color: white; }
            .btn-secondary { background: #f3f4f6; color: #374151; border: 1px solid #e5e7eb; }
            .btn-back { background: transparent; color: #6b7280; font-size: 14px; }
            .copied { background: #10b981 !important; }
        </style>
    </head>
    <body>
        <div class="card">
            <div class="icon">🔒</div>
            <h1>Güvenli Sınav Modu</h1>
            <p class="subtitle">Bu sınav Safe Exam Browser (SEB) ile açılmalıdır. Aşağıdaki linki kopyalayıp bilgisayarınızdaki SEB uygulamasına yapıştırın.</p>

            <div class="quiz-title">📝 ${quiz.title}</div>

            <div class="link-box">
                <div class="link-label">SEB Linki:</div>
                <div class="link-text" id="seb-link">${sebLink}</div>
            </div>

            <button class="btn btn-primary" id="copy-btn" onclick="copyLink()">Linki Kopyala</button>
            <button class="btn btn-secondary" onclick="openSEB()">SEB'de Aç</button>
            <button class="btn btn-back" onclick="goBack()">← Geri Dön</button>
        </div>

        <script>
            function copyLink() {
                const link = document.getElementById('seb-link').textContent;
                navigator.clipboard.writeText(link).then(() => {
                    const btn = document.getElementById('copy-btn');
                    btn.textContent = 'Link Kopyalandı!';
                    btn.classList.add('copied');
                    setTimeout(() => {
                        btn.textContent = 'Linki Kopyala';
                        btn.classList.remove('copied');
                    }, 2000);
                });
            }

            function openSEB() {
                const link = document.getElementById('seb-link').textContent;
                const sebLink = link.replace('https://', 'sebs://').replace('http://', 'seb://');
                window.location.href = sebLink;
            }

            function goBack() {
                window.history.back();
            }
        </script>
    </body>
    </html>
    `;
}

function createWindow(): void {
    const { width, height } = store.get('windowBounds') as { width: number; height: number };

    mainWindow = new BrowserWindow({
        width,
        height,
        minWidth: 800,
        minHeight: 600,
        title: 'Mini LMS',
        icon: path.join(__dirname, '../../resources/icon.png'),
        webPreferences: {
            preload: path.join(__dirname, '../preload/preload.js'),
            nodeIntegration: false,
            contextIsolation: true,
            webSecurity: true,
            allowRunningInsecureContent: false,
        },
        show: false,
        backgroundColor: '#1a1a2e',
    });

    // Load the web application
    const webUrl = store.get('webUrl') as string;

    if (isDev) {
        mainWindow.loadURL(webUrl);
        mainWindow.webContents.openDevTools();
    } else {
        // In production, load from local files or remote URL
        mainWindow.loadURL(webUrl);
    }

    // Show window when ready
    mainWindow.once('ready-to-show', () => {
        mainWindow?.show();
    });

    // Save window bounds on resize
    mainWindow.on('resize', () => {
        if (mainWindow) {
            const [w, h] = mainWindow.getSize();
            store.set('windowBounds', { width: w, height: h });
        }
    });

    // Handle close to tray
    mainWindow.on('close', (event) => {
        if (store.get('minimizeToTray') && !appWithQuitting.isQuitting) {
            event.preventDefault();
            mainWindow?.hide();
        }
    });

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    // Intercept navigation to quiz attempt pages and check for SEB requirement
    mainWindow.webContents.on('will-navigate', async (event, url) => {
        // Check if navigating to a quiz attempt page
        const quizAttemptMatch = url.match(/\/quizzes\/([a-f0-9-]+)\/attempt/i);
        if (quizAttemptMatch) {
            const quizId = quizAttemptMatch[1];
            console.log('[SEB Check] Checking quiz:', quizId);

            // Get token from cookies or localStorage (via executeJavaScript)
            let token: string | null = null;
            try {
                token = await mainWindow!.webContents.executeJavaScript(
                    `localStorage.getItem('accessToken') || sessionStorage.getItem('accessToken') || ''`
                );
            } catch (e) {
                console.error('[SEB Check] Could not get token:', e);
            }

            const result = await checkQuizSEB(quizId, token);

            if (result && result.sebRequired) {
                // Quiz requires SEB - prevent navigation and show SEB info page
                event.preventDefault();
                const webUrl = store.get('webUrl') as string;
                const sebLink = `${webUrl}/quizzes/${quizId}/attempt`;
                const htmlContent = generateSEBPage(result.quiz, sebLink);
                mainWindow!.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(htmlContent)}`);
                console.log('[SEB Check] Quiz requires SEB, showing info page');
            }
        }
    });

    // Also intercept new window requests (e.g., target="_blank")
    mainWindow.webContents.setWindowOpenHandler(({ url }) => {
        // Check if it's a quiz attempt URL
        const quizAttemptMatch = url.match(/\/quizzes\/([a-f0-9-]+)\/attempt/i);
        if (quizAttemptMatch) {
            // Handle in main window
            mainWindow?.loadURL(url);
            return { action: 'deny' };
        }

        // For external links, open in default browser
        if (url.startsWith('http://') || url.startsWith('https://')) {
            shell.openExternal(url);
            return { action: 'deny' };
        }

        return { action: 'allow' };
    });

    // Setup download manager for this window
    setupDownloadManager(mainWindow);
}

// App event handlers
app.whenReady().then(() => {
    // Set up CSP
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        callback({
            responseHeaders: {
                ...details.responseHeaders,
                'Content-Security-Policy': [
                    "default-src 'self' http://localhost:* https://*; " +
                    "script-src 'self' 'unsafe-inline' 'unsafe-eval' http://localhost:*; " +
                    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
                    "font-src 'self' https://fonts.gstatic.com; " +
                    "img-src 'self' data: https: http:; " +
                    "media-src 'self' https: http: blob:; " +
                    "connect-src 'self' http://localhost:* https://*;"
                ],
            },
        });
    });

    createWindow();
    createTray(mainWindow, store as any);
    setupMediaDevices();

    // Initialize offline sync
    offlineSync = new OfflineSync(store.get('apiUrl') as string);

    // Setup auto-updater in production
    if (!isDev && store.get('autoUpdate')) {
        setupAutoUpdater(mainWindow);
    }

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        } else {
            mainWindow?.show();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('before-quit', () => {
    appWithQuitting.isQuitting = true;
    destroyTray();
    offlineSync?.close();
});

// IPC Handlers
ipcMain.handle('get-config', (_event, key: string) => {
    return store.get(key);
});

ipcMain.handle('set-config', (_event, key: string, value: unknown) => {
    store.set(key, value);
    return true;
});

ipcMain.handle('get-app-info', () => {
    return {
        version: app.getVersion(),
        name: app.getName(),
        platform: process.platform,
        arch: process.arch,
    };
});

ipcMain.handle('show-window', () => {
    mainWindow?.show();
    mainWindow?.focus();
});

ipcMain.handle('is-online', () => {
    return require('electron').net.isOnline();
});

// Offline sync handlers
ipcMain.handle('sync-course', async (_event, courseId: string) => {
    return offlineSync?.syncCourse(courseId);
});

ipcMain.handle('get-cached-courses', () => {
    return offlineSync?.getCachedCourses();
});

ipcMain.handle('clear-cache', () => {
    return offlineSync?.clearCache();
});
