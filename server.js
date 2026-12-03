/**
 * Local static development server for Kids School Helpers.
 * Serves files asynchronously from `SERVE_DIR` (defaults to repo root) bound strictly to 127.0.0.1.
 * In dev mode, dynamically stamps a single fresh GUID (`?v=<guid>`) onto all local .js/.css
 * references per HTML page load and propagates that same GUID through nested ES module imports
 * so every normal browser refresh catches updated code without restarting the server.
 */

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const {
    createCacheBustGuid,
    sanitizeCacheToken,
    rewriteHtmlAssetLinks,
    rewriteJsModuleImports
} = require('./scripts/cache-bust-lib.js');

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 3000;
const WORKSPACE_ROOT = path.resolve(__dirname);
const SERVE_SUBDIR = process.env.SERVE_DIR ? String(process.env.SERVE_DIR) : '';
const SERVE_ROOT = SERVE_SUBDIR
    ? path.resolve(WORKSPACE_ROOT, SERVE_SUBDIR)
    : WORKSPACE_ROOT;

if (SERVE_ROOT !== WORKSPACE_ROOT && !SERVE_ROOT.startsWith(WORKSPACE_ROOT + path.sep)) {
    console.error('Refusing to serve directory outside workspace root.');
    process.exit(1);
}

const DISABLE_DYNAMIC_CACHE_BUST =
    process.argv.includes('--no-cache-bust') ||
    process.env.NO_CACHE_BUST === '1' ||
    SERVE_ROOT !== WORKSPACE_ROOT;

const FALLBACK_SERVER_GUID = createCacheBustGuid();

const MIME_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf'
};

const NO_CACHE_HEADERS = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    Pragma: 'no-cache',
    Expires: '0'
};

async function handleTestResultsPost(req, res) {
    const chunks = [];
    for await (const chunkBuf of req) {
        chunks.push(chunkBuf);
    }
    const bodyText = Buffer.concat(chunks).toString('utf8');
    try {
        await fsp.writeFile(path.join(WORKSPACE_ROOT, 'test-results.json'), bodyText, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ status: 'ok' }));
    } catch (writeResultsError) {
        console.error(`Failed to write test-results.json: ${writeResultsError.message}`);
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Error writing results');
    }
}

function resolveSafeServePath(rawPathname) {
    let normalizedPath = rawPathname;
    if (normalizedPath.endsWith('/')) {
        normalizedPath += 'index.html';
    }
    let decodedPath = normalizedPath;
    try {
        decodedPath = decodeURIComponent(normalizedPath);
    } catch (decodeUrlError) {
        return null;
    }

    const relativeTrimmed = decodedPath.replace(/^\/+/, '');
    const candidatePath = path.resolve(SERVE_ROOT, relativeTrimmed);
    if (candidatePath !== SERVE_ROOT && !candidatePath.startsWith(SERVE_ROOT + path.sep)) {
        return null;
    }
    return candidatePath;
}

async function handleStaticRequest(req, res) {
    const parsedUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
    const pathname = parsedUrl.pathname;

    if (pathname === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
    }

    if (req.method === 'POST' && pathname === '/api/test-results') {
        await handleTestResultsPost(req, res);
        return;
    }

    const filePath = resolveSafeServePath(pathname);
    if (!filePath) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('403 Forbidden');
        return;
    }

    let fileStats = null;
    try {
        fileStats = await fsp.stat(filePath);
    } catch (statFileError) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
    }

    if (!fileStats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found');
        return;
    }

    const fileExt = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[fileExt] || 'application/octet-stream';

    if (!DISABLE_DYNAMIC_CACHE_BUST && fileExt === '.html') {
        const rawHtml = await fsp.readFile(filePath, 'utf8');
        const pageGuid = createCacheBustGuid();
        const stampedHtml = rewriteHtmlAssetLinks(rawHtml, pageGuid);
        res.writeHead(200, {
            'Content-Type': contentType,
            'X-Cache-Bust-Guid': pageGuid,
            ...NO_CACHE_HEADERS
        });
        res.end(stampedHtml, 'utf8');
        return;
    }

    if (!DISABLE_DYNAMIC_CACHE_BUST && (fileExt === '.js' || fileExt === '.mjs')) {
        const rawJs = await fsp.readFile(filePath, 'utf8');
        const requestToken = sanitizeCacheToken(parsedUrl.searchParams.get('v'), FALLBACK_SERVER_GUID);
        const stampedJs = rewriteJsModuleImports(rawJs, requestToken);
        res.writeHead(200, {
            'Content-Type': contentType,
            'X-Cache-Bust-Guid': requestToken,
            ...NO_CACHE_HEADERS
        });
        res.end(stampedJs, 'utf8');
        return;
    }

    res.writeHead(200, {
        'Content-Type': contentType,
        ...NO_CACHE_HEADERS
    });
    const fileStream = fs.createReadStream(filePath);
    fileStream.on('error', (streamReadError) => {
        console.error(`Stream read failed for ${filePath}: ${streamReadError.message}`);
        if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        res.end('Internal Server Error');
    });
    fileStream.pipe(res);
}

const server = http.createServer((req, res) => {
    console.log(`${req.method} ${req.url}`);
    handleStaticRequest(req, res).catch((requestHandlerError) => {
        console.error(`Request failed for ${req.url}: ${requestHandlerError.message}`);
        if (!res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        }
        res.end('Internal Server Error');
    });
});

server.listen(PORT, HOST, () => {
    const modeLabel = DISABLE_DYNAMIC_CACHE_BUST
        ? `static preview (${path.relative(WORKSPACE_ROOT, SERVE_ROOT) || '.'})`
        : 'dynamic per-refresh GUID cache-busting';
    console.log(`Server running at http://localhost:${PORT}/ (${modeLabel})`);
    console.log('Press Ctrl+C to stop.');
});
