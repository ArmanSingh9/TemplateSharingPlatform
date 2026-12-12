const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const FRONTEND_DIR = path.join(ROOT_DIR, 'frontend');
const BACKEND_DIR = path.join(ROOT_DIR, 'backend');
const FRONTEND_PORT = Number(process.env.FRONTEND_PORT) || 3000;

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
};

function resolveFrontendFile(urlPath) {
    const cleanPath = decodeURIComponent((urlPath || '/').split('?')[0]);
    let target = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, '');
    if (target === '/' || target === '\\') {
        target = 'index.html';
    }
    const fullPath = path.join(FRONTEND_DIR, target);
    if (!fullPath.startsWith(FRONTEND_DIR)) return null;

    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        return fullPath;
    }
    if (!path.extname(fullPath) && fs.existsSync(`${fullPath}.html`)) {
        return `${fullPath}.html`;
    }
    return null;
}

function startFrontendServer() {
    const server = http.createServer((req, res) => {
        const filePath = resolveFrontendFile(req.url);
        if (!filePath) {
            const notFound = path.join(FRONTEND_DIR, '404.html');
            res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
            if (fs.existsSync(notFound)) {
                fs.createReadStream(notFound).pipe(res);
            } else {
                res.end('404 Not Found');
            }
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(filePath).pipe(res);
    });

    server.listen(FRONTEND_PORT, '127.0.0.1', () => {
        console.log(`[frontend] Serving ${FRONTEND_DIR} at http://localhost:${FRONTEND_PORT}`);
    });
    return server;
}

function startBackendProcess() {
    const child = spawn(process.execPath, ['server.js'], {
        cwd: BACKEND_DIR,
        env: {
            ...process.env,
            NODE_ENV: process.env.NODE_ENV || 'development',
        },
        stdio: 'inherit',
    });
    child.on('exit', (code) => {
        if (code !== null && code !== 0) {
            console.error(`[backend] Exited with code ${code}`);
            process.exit(code);
        }
    });
    return child;
}

const frontendServer = startFrontendServer();
const backendProc = startBackendProcess();

function shutdown() {
    frontendServer.close();
    if (backendProc && !backendProc.killed) {
        backendProc.kill('SIGTERM');
    }
    process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
