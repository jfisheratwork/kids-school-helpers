#!/usr/bin/env node

/**
 * Automated verification suite for the zero-dependency cache-busting library and dist/ builder.
 * Executed via `make test-build` (`node scripts/test-build.js`).
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const {
    sanitizeCacheToken,
    isLocalBustableAsset,
    rewriteHtmlAssetLinks,
    rewriteJsModuleImports
} = require('./cache-bust-lib.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const TEST_GUID = '11111111-2222-4333-8444-555555555555';

function testCacheBustLibRewriting() {
    assert.equal(isLocalBustableAsset('js/app.js'), true);
    assert.equal(isLocalBustableAsset('../shared/css/main.css'), true);
    assert.equal(isLocalBustableAsset('https://cdn.tailwindcss.com?version=3.4.4'), false);
    assert.equal(isLocalBustableAsset('https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css'), false);
    assert.equal(isLocalBustableAsset('./order-of-operations/'), false);

    const sampleHtml = [
        '<script src="https://cdn.tailwindcss.com?version=3.4.4"></script>',
        '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css">',
        '<link rel="stylesheet" href="../shared/css/main.css">',
        '<script type="module" src="js/app.js"></script>'
    ].join('\n');

    const rewrittenHtml = rewriteHtmlAssetLinks(sampleHtml, TEST_GUID);
    assert.ok(rewrittenHtml.includes('https://cdn.tailwindcss.com?version=3.4.4'));
    assert.ok(rewrittenHtml.includes('https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css'));
    assert.ok(rewrittenHtml.includes(`../shared/css/main.css?v=${TEST_GUID}`));
    assert.ok(rewrittenHtml.includes(`js/app.js?v=${TEST_GUID}`));

    const sampleJs = [
        "import { Fraction } from '../../shared/js/fraction.js';",
        "import { initPemdasSolver } from './solver-ui.js';",
        "export { parseExpression } from './parser.js';",
        "const lazyMod = import('./guide.js');"
    ].join('\n');

    const rewrittenJs = rewriteJsModuleImports(sampleJs, TEST_GUID);
    assert.ok(rewrittenJs.includes(`../../shared/js/fraction.js?v=${TEST_GUID}`));
    assert.ok(rewrittenJs.includes(`'./solver-ui.js?v=${TEST_GUID}'`));
    assert.ok(rewrittenJs.includes(`'./parser.js?v=${TEST_GUID}'`));
    assert.ok(rewrittenJs.includes(`import('./guide.js?v=${TEST_GUID}')`));

    const fallbackToken = sanitizeCacheToken('bad token/../../', 'safe-fallback');
    assert.equal(fallbackToken, 'safe-fallback');
}

function testDistProductionBuild() {
    execFileSync(process.execPath, [path.join(ROOT_DIR, 'scripts', 'build-dist.js'), '--build-id', TEST_GUID], {
        cwd: ROOT_DIR,
        stdio: 'pipe'
    });

    const buildInfoPath = path.join(DIST_DIR, 'build-info.json');
    assert.ok(fs.existsSync(buildInfoPath), 'dist/build-info.json must exist');
    const buildInfo = JSON.parse(fs.readFileSync(buildInfoPath, 'utf8'));
    assert.equal(buildInfo.buildId, TEST_GUID);
    assert.ok(buildInfo.modules.includes('order-of-operations'), 'order-of-operations must be in dist/');
    assert.ok(buildInfo.modules.includes('pre-algebra-solver'), 'pre-algebra-solver must be in dist/');

    // Verify private/dev directories are excluded from dist/
    assert.equal(fs.existsSync(path.join(DIST_DIR, '.agents')), false);
    assert.equal(fs.existsSync(path.join(DIST_DIR, 'scripts')), false);
    assert.equal(fs.existsSync(path.join(DIST_DIR, 'spec')), false);
    assert.equal(fs.existsSync(path.join(DIST_DIR, 'order-of-operations', 'specs')), false);

    // Verify single global GUID stamped consistently across HTML and nested JS imports
    const distHtml = fs.readFileSync(path.join(DIST_DIR, 'order-of-operations', 'index.html'), 'utf8');
    const distAppJs = fs.readFileSync(path.join(DIST_DIR, 'order-of-operations', 'js', 'app.js'), 'utf8');
    const distSolverJs = fs.readFileSync(path.join(DIST_DIR, 'order-of-operations', 'js', 'solver-ui.js'), 'utf8');

    assert.ok(distHtml.includes(`js/app.js?v=${TEST_GUID}`));
    assert.ok(distHtml.includes(`../shared/css/main.css?v=${TEST_GUID}`));
    assert.ok(distHtml.includes('https://cdn.tailwindcss.com?version=3.4.4'));
    assert.ok(distAppJs.includes(`./solver-ui.js?v=${TEST_GUID}`));
    assert.ok(distSolverJs.includes(`./hints-player.js?v=${TEST_GUID}`));
    assert.ok(distSolverJs.includes(`../../shared/js/renderer.js?v=${TEST_GUID}`));
}

try {
    testCacheBustLibRewriting();
    testDistProductionBuild();
    console.log('✔ Build & cache-busting tests passed (HTML, ES modules, CDN preservation, and dist/ single-GUID output).');
} catch (buildTestError) {
    console.error(`✖ Build test failed: ${buildTestError.message}`);
    process.exit(1);
}
