#!/usr/bin/env node

/**
 * Zero-dependency production static site builder for Kids School Helpers.
 * Copies deployable public assets into `dist/` and stamps a single global build GUID
 * onto all local relative .js and .css references across HTML and ES module files.
 *
 * Usage:
 *   node scripts/build-dist.js
 *   node scripts/build-dist.js --build-id <custom-guid>
 */

const fs = require('node:fs');
const path = require('node:path');
const {
    createCacheBustGuid,
    sanitizeCacheToken,
    rewriteHtmlAssetLinks,
    rewriteJsModuleImports
} = require('./cache-bust-lib.js');

const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const NON_DEPLOYABLE_ROOT_DIRS = new Set([
    '.git',
    '.github',
    '.githooks',
    '.agents',
    '.vscode',
    'dist',
    'node_modules',
    'my_sessions',
    'local_only',
    'scripts',
    'spec',
    'test'
]);

const SKIPPED_SUBDIR_NAMES = new Set(['specs', 'node_modules', '.git']);

function parseBuildIdArg(argvList) {
    const flagIdx = argvList.indexOf('--build-id');
    if (flagIdx >= 0 && argvList[flagIdx + 1]) {
        return sanitizeCacheToken(argvList[flagIdx + 1]);
    }
    if (process.env.BUILD_ID) {
        return sanitizeCacheToken(process.env.BUILD_ID);
    }
    return createCacheBustGuid();
}

function discoverDeployableDirectories(rootDir) {
    const deployDirs = ['shared'];
    const rootEntries = fs.readdirSync(rootDir, { withFileTypes: true });

    for (const dirEntry of rootEntries) {
        if (!dirEntry.isDirectory() || dirEntry.isSymbolicLink()) {
            continue;
        }
        if (NON_DEPLOYABLE_ROOT_DIRS.has(dirEntry.name) || dirEntry.name === 'shared') {
            continue;
        }
        const candidateIndex = path.join(rootDir, dirEntry.name, 'index.html');
        if (fs.existsSync(candidateIndex)) {
            deployDirs.push(dirEntry.name);
        }
    }

    return deployDirs.sort();
}

function copyAndStampFile(srcFilePath, destFilePath, buildGuid, buildStats) {
    fs.mkdirSync(path.dirname(destFilePath), { recursive: true });
    const fileExt = path.extname(srcFilePath).toLowerCase();

    if (fileExt === '.html') {
        const rawHtml = fs.readFileSync(srcFilePath, 'utf8');
        const stampedHtml = rewriteHtmlAssetLinks(rawHtml, buildGuid);
        fs.writeFileSync(destFilePath, stampedHtml, 'utf8');
        buildStats.htmlStamped++;
        return;
    }

    if (fileExt === '.js' || fileExt === '.mjs') {
        const rawJs = fs.readFileSync(srcFilePath, 'utf8');
        const stampedJs = rewriteJsModuleImports(rawJs, buildGuid);
        fs.writeFileSync(destFilePath, stampedJs, 'utf8');
        buildStats.jsStamped++;
        return;
    }

    fs.copyFileSync(srcFilePath, destFilePath);
    buildStats.assetsCopied++;
}

function copyDirectoryTree(srcDirPath, destDirPath, buildGuid, buildStats) {
    const dirEntries = fs.readdirSync(srcDirPath, { withFileTypes: true });

    for (const entryItem of dirEntries) {
        if (entryItem.isSymbolicLink()) {
            continue;
        }
        const srcEntryPath = path.join(srcDirPath, entryItem.name);
        const destEntryPath = path.join(destDirPath, entryItem.name);

        if (entryItem.isDirectory()) {
            if (SKIPPED_SUBDIR_NAMES.has(entryItem.name)) {
                continue;
            }
            copyDirectoryTree(srcEntryPath, destEntryPath, buildGuid, buildStats);
        } else if (entryItem.isFile()) {
            copyAndStampFile(srcEntryPath, destEntryPath, buildGuid, buildStats);
        }
    }
}

function runProductionBuild() {
    const buildGuid = parseBuildIdArg(process.argv.slice(2));
    const buildStats = { htmlStamped: 0, jsStamped: 0, assetsCopied: 0 };

    fs.rmSync(DIST_DIR, { recursive: true, force: true });
    fs.mkdirSync(DIST_DIR, { recursive: true });

    const rootIndexSrc = path.join(ROOT_DIR, 'index.html');
    const rootIndexDest = path.join(DIST_DIR, 'index.html');
    copyAndStampFile(rootIndexSrc, rootIndexDest, buildGuid, buildStats);

    const deployableDirs = discoverDeployableDirectories(ROOT_DIR);
    for (const dirName of deployableDirs) {
        const srcFolder = path.join(ROOT_DIR, dirName);
        const destFolder = path.join(DIST_DIR, dirName);
        if (fs.existsSync(srcFolder)) {
            copyDirectoryTree(srcFolder, destFolder, buildGuid, buildStats);
        }
    }

    const buildInfo = {
        buildId: buildGuid,
        builtAt: new Date().toISOString(),
        commitSha: process.env.GITHUB_SHA || null,
        modules: deployableDirs.filter((dirName) => dirName !== 'shared'),
        stats: buildStats
    };
    fs.writeFileSync(
        path.join(DIST_DIR, 'build-info.json'),
        `${JSON.stringify(buildInfo, null, 2)}\n`,
        'utf8'
    );

    console.log(
        `✔ Built dist/ with global cache-bust GUID ${buildGuid} (${buildStats.htmlStamped} HTML, ${buildStats.jsStamped} JS, ${buildStats.assetsCopied} static assets across ${buildInfo.modules.length} modules).`
    );
}

try {
    runProductionBuild();
} catch (buildDistError) {
    console.error(`Build failed: ${buildDistError.message}`);
    process.exit(1);
}
