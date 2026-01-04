// PWA utilities for offline content management

/**
 * Check if service worker is supported
 */
export function isPWASupported(): boolean {
    return typeof window !== 'undefined' && 'serviceWorker' in navigator;
}

/**
 * Check if currently online
 */
export function isOnline(): boolean {
    return typeof window !== 'undefined' ? navigator.onLine : true;
}

/**
 * Cache a URL for offline access
 */
export async function cacheContent(url: string, cacheName: string = 'user-content'): Promise<boolean> {
    if (!isPWASupported()) return false;

    try {
        const cache = await caches.open(cacheName);
        await cache.add(url);
        return true;
    } catch (error) {
        console.error('Failed to cache content:', error);
        return false;
    }
}

/**
 * Remove cached content
 */
export async function removeCachedContent(url: string, cacheName: string = 'user-content'): Promise<boolean> {
    if (!isPWASupported()) return false;

    try {
        const cache = await caches.open(cacheName);
        const deleted = await cache.delete(url);
        return deleted;
    } catch (error) {
        console.error('Failed to remove cached content:', error);
        return false;
    }
}

/**
 * Check if content is cached
 */
export async function isContentCached(url: string, cacheName: string = 'user-content'): Promise<boolean> {
    if (!isPWASupported()) return false;

    try {
        const cache = await caches.open(cacheName);
        const response = await cache.match(url);
        return !!response;
    } catch (error) {
        console.error('Failed to check cache:', error);
        return false;
    }
}

/**
 * Get all cached URLs
 */
export async function getCachedUrls(cacheName: string = 'user-content'): Promise<string[]> {
    if (!isPWASupported()) return [];

    try {
        const cache = await caches.open(cacheName);
        const requests = await cache.keys();
        return requests.map(req => req.url);
    } catch (error) {
        console.error('Failed to get cached URLs:', error);
        return [];
    }
}

/**
 * Get cache storage estimate
 */
export async function getCacheSize(): Promise<{ usage: number; quota: number }> {
    if (!('storage' in navigator && 'estimate' in navigator.storage)) {
        return { usage: 0, quota: 0 };
    }

    try {
        const estimate = await navigator.storage.estimate();
        return {
            usage: estimate.usage || 0,
            quota: estimate.quota || 0,
        };
    } catch (error) {
        console.error('Failed to get cache size:', error);
        return { usage: 0, quota: 0 };
    }
}

/**
 * Format bytes to human readable
 */
export function formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

/**
 * Request persistent storage
 */
export async function requestPersistentStorage(): Promise<boolean> {
    if (!('storage' in navigator && 'persist' in navigator.storage)) {
        return false;
    }

    try {
        const isPersisted = await navigator.storage.persist();
        return isPersisted;
    } catch (error) {
        console.error('Failed to request persistent storage:', error);
        return false;
    }
}

/**
 * Send message to service worker
 */
export function sendMessageToSW(message: any): Promise<any> {
    return new Promise((resolve, reject) => {
        if (!navigator.serviceWorker.controller) {
            reject(new Error('No service worker controller'));
            return;
        }

        const messageChannel = new MessageChannel();
        messageChannel.port1.onmessage = (event) => {
            if (event.data.error) {
                reject(event.data.error);
            } else {
                resolve(event.data);
            }
        };

        navigator.serviceWorker.controller.postMessage(message, [messageChannel.port2]);
    });
}
