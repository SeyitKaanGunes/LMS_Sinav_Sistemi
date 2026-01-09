import https from 'https';
import fs from 'fs';
import path from 'path';

/**
 * Create HTTPS server if SSL certificates exist
 * Otherwise fallback to HTTP for development
 */
export function createServer(app: any, PORT: number) {
    const certPath = path.join(__dirname, '../../ssl/cert.pem');
    const keyPath = path.join(__dirname, '../../ssl/key.pem');

    // Check if SSL certificates exist
    if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
        const httpsOptions = {
            key: fs.readFileSync(keyPath),
            cert: fs.readFileSync(certPath),
        };

        const httpsServer = https.createServer(httpsOptions, app);

        httpsServer.listen(PORT, () => {
            console.log(`🔒 HTTPS Server running on https://localhost:${PORT}`);
        });

        return httpsServer;
    } else {
        // Fallback to HTTP for development
        const httpServer = app.listen(PORT, () => {
            console.log(`⚠️  HTTP Server running on http://localhost:${PORT}`);
            console.log(`⚠️  SSL certificates not found. Running in HTTP mode.`);
            console.log(`   To enable HTTPS, run: npm run generate-ssl`);
        });

        return httpServer;
    }
}

/**
 * Middleware to redirect HTTP to HTTPS in production
 */
export function httpsRedirect(req: any, res: any, next: any) {
    if (process.env.NODE_ENV === 'production' && !req.secure) {
        return res.redirect(301, `https://${req.headers.host}${req.url}`);
    }
    next();
}
