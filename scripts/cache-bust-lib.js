/**
 * Zero-dependency cache-busting rewriter for local static HTML and ES6 module files.
 * Rewrites local relative .js and .css references to carry a single consistent `?v=<guid>`
 * token while strictly leaving external CDN URLs (`http://`, `https://`, `//`) untouched.
 */

const crypto = require('node:crypto');

const SAFE_CACHE_TOKEN_REGEX = /^[A-Za-z0-9._-]{1,64}$/;
const EXTERNAL_OR_DATA_URL_REGEX = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i;

// Matches `<script ... src="...">` and `<link ... href="...">` attributes in HTML.
const HTML_ASSET_ATTR_REGEX = /(<(?:script|link)\b[^>]*?\b(?:src|href)\s*=\s*)(["'])([^"']+)(\2)/gi;

// Matches static ES module `import ... from '...'`, `export ... from '...'`, side-effect `import '...'`, and dynamic `import('...')`.
const JS_FROM_IMPORT_REGEX = /(\b(?:import|export)\b[^;'"]*?\bfrom\s*)(["'])([^"']+)(\2)/g;
const JS_SIDE_EFFECT_IMPORT_REGEX = /(\bimport\s*)(["'])([^"']+)(\2)/g;
const JS_DYNAMIC_IMPORT_REGEX = /(\bimport\s*\(\s*)(["'])([^"']+)(\2)(\s*\))/g;

/**
 * Generates a fresh UUID v4 cache-busting token.
 */
function createCacheBustGuid() {
    return crypto.randomUUID();
}

/**
 * Validates an externally supplied cache token against a strict allow-list.
 */
function sanitizeCacheToken(candidateToken, fallbackToken) {
    if (typeof candidateToken === 'string' && SAFE_CACHE_TOKEN_REGEX.test(candidateToken)) {
        return candidateToken;
    }
    return fallbackToken || createCacheBustGuid();
}

/**
 * Returns true if the URL points to a local relative .js or .css asset (never an external CDN).
 */
function isLocalBustableAsset(rawUrl) {
    if (typeof rawUrl !== 'string' || rawUrl.length === 0) {
        return false;
    }
    const trimmedUrl = rawUrl.trim();
    if (EXTERNAL_OR_DATA_URL_REGEX.test(trimmedUrl)) {
        return false;
    }
    const pathWithoutHash = trimmedUrl.split('#')[0];
    const pathWithoutQuery = pathWithoutHash.split('?')[0];
    return /\.(?:js|mjs|css)$/i.test(pathWithoutQuery);
}

/**
 * Appends or replaces the `v=<cacheToken>` query parameter on a local asset URL.
 */
function appendCacheTokenToUrl(rawUrl, cacheToken) {
    if (!isLocalBustableAsset(rawUrl)) {
        return rawUrl;
    }

    const hashIdx = rawUrl.indexOf('#');
    const hashSuffix = hashIdx >= 0 ? rawUrl.slice(hashIdx) : '';
    const beforeHash = hashIdx >= 0 ? rawUrl.slice(0, hashIdx) : rawUrl;

    const queryIdx = beforeHash.indexOf('?');
    const basePath = queryIdx >= 0 ? beforeHash.slice(0, queryIdx) : beforeHash;
    const rawQuery = queryIdx >= 0 ? beforeHash.slice(queryIdx + 1) : '';

    const queryParams = new URLSearchParams(rawQuery);
    queryParams.set('v', cacheToken);
    return `${basePath}?${queryParams.toString()}${hashSuffix}`;
}

/**
 * Rewrites all local relative .js and .css `<script>` / `<link>` URLs in an HTML document.
 */
function rewriteHtmlAssetLinks(htmlText, cacheToken) {
    const safeToken = sanitizeCacheToken(cacheToken);
    return htmlText.replace(
        HTML_ASSET_ATTR_REGEX,
        (fullMatch, prefixPart, quoteChar, assetUrl) => {
            if (!isLocalBustableAsset(assetUrl)) {
                return fullMatch;
            }
            const stampedUrl = appendCacheTokenToUrl(assetUrl, safeToken);
            return `${prefixPart}${quoteChar}${stampedUrl}${quoteChar}`;
        }
    );
}

/**
 * Rewrites all local relative .js ES module imports/exports in a JavaScript file.
 */
function rewriteJsModuleImports(jsText, cacheToken) {
    const safeToken = sanitizeCacheToken(cacheToken);

    const replaceSpecifier = (fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote, trailingPart = '') => {
        if (!isLocalBustableAsset(moduleUrl)) {
            return fullMatch;
        }
        const stampedUrl = appendCacheTokenToUrl(moduleUrl, safeToken);
        return `${prefixPart}${quoteChar}${stampedUrl}${closingQuote}${trailingPart}`;
    };

    return jsText
        .replace(JS_FROM_IMPORT_REGEX, (fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote) =>
            replaceSpecifier(fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote)
        )
        .replace(JS_SIDE_EFFECT_IMPORT_REGEX, (fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote) =>
            replaceSpecifier(fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote)
        )
        .replace(
            JS_DYNAMIC_IMPORT_REGEX,
            (fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote, trailingPart) =>
                replaceSpecifier(fullMatch, prefixPart, quoteChar, moduleUrl, closingQuote, trailingPart)
        );
}

module.exports = {
    createCacheBustGuid,
    sanitizeCacheToken,
    isLocalBustableAsset,
    appendCacheTokenToUrl,
    rewriteHtmlAssetLinks,
    rewriteJsModuleImports
};
