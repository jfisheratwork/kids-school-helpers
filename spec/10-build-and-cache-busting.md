# 10 - Zero-Dependency Build Pipeline & Dynamic Cache-Busting (`dist/` & `server.js`)

## 1. Motivation & Scope

As **Kids School Helpers** grows into a multi-module educational suite with nested ES6 modules (`index.html` → `js/app.js` → `js/solver-ui.js` → `js/hints-player.js` → `shared/js/*`), browsers and embedded webviews can retain stale nested ES module imports across normal reloads—and GitHub Pages' CDN (`max-age=600`) can serve stale static assets after a deploy.

This specification introduces a **zero-npm-dependency Node.js (`>= 20.x`) build and cache-busting pipeline** while keeping the runtime application pure Vanilla ES6+, HTML5, Tailwind CSS (`3.4.4`), and KaTeX (`0.16.10`):

1. **Single Global GUID Cache-Busting (`scripts/cache-bust-lib.js`):**
   - Stamps **one consistent GUID** (`?v=<guid>`) onto all local relative `.js` and `.css` references in both `.html` files (`<script src>`, `<link href>`) and `.js` files (ES `import ... from '...'`, `export ... from '...'`, and dynamic `import('...')`).
   - Preserves all external CDN URLs (`http://`, `https://`, `//`) untouched so pinned Tailwind (`3.4.4`), KaTeX (`0.16.10`), and Google Fonts URLs remain intact.
   - Using a single global GUID per page load / production build guarantees that shared ES modules (such as `shared/js/fraction.js`) instantiate **exactly once** in the browser's module graph.
2. **Dynamic Local Dev Rewriting (`server.js`):**
   - On every HTML request in dev mode, `server.js` generates a fresh `crypto.randomUUID()` and stamps `?v=<pageGuid>` onto all local `.js`/`.css` includes in that HTML response.
   - When the browser subsequently fetches `/module/js/app.js?v=<pageGuid>`, `server.js` propagates that exact same `<pageGuid>` into all nested relative ES module imports inside `.js` files.
   - Result: every standard browser refresh (`Cmd+R` / `F5`) immediately loads fresh code across the entire ES module graph without restarting `server.js` or hard-reloading.
3. **Production Static Build (`scripts/build-dist.js` & `make build`):**
   - Copies only deployable public assets (`index.html`, `shared/`, and all live solver directories containing an `index.html`) into `dist/` (which is `.gitignore`d).
   - Stamps a single build-wide GUID (`--build-id <id>`, `BUILD_ID`, or `crypto.randomUUID()`) across every local `.html` and `.js` file in `dist/` and emits `dist/build-info.json`.
   - Excludes developer/governance files (`.agents/`, `spec/`, `scripts/`, `test/`, `my_sessions/`, `local_only/`, `Makefile`) from the public GitHub Pages deployment artifact.
4. **GitHub Pages CI (`.github/workflows/deploy.yml`):**
   - Runs Node 20, executes `make test-unit`, `make check-repo`, `make build`, and `make test-build`, and uploads `path: 'dist'` via `actions/upload-pages-artifact@v3`.

## 2. Security & Reliability Invariants

- **Strict Path-Traversal Guard:** `server.js` resolves every request path with `path.resolve(SERVE_ROOT, ...)` and requires `resolvedPath.startsWith(SERVE_ROOT + path.sep)` before reading.
- **Localhost-Only Binding:** `server.js` binds explicitly to `127.0.0.1` (never `0.0.0.0`).
- **Async Request I/O:** `server.js` uses `node:fs/promises` exclusively inside request handlers (zero blocking `readFileSync` on HTTP requests).
- **Allow-List Query Token Validation:** Incoming `?v=` query tokens are validated against `/^[A-Za-z0-9._-]{1,64}$/` before propagation; invalid tokens fall back to a fresh server GUID.

## 3. Makefile Targets

| Target | Command | Purpose |
| :--- | :--- | :--- |
| `make build` | `node scripts/build-dist.js` | Build cache-busted `dist/` static site with a single global GUID |
| `make clean` | `rm -rf dist` | Remove generated `dist/` output |
| `make test-build` | `node scripts/test-build.js` | Verify cache-bust rewriting, CDN preservation, and `dist/` integrity |
| `make serve-dist` | `SERVE_DIR=dist node server.js` | Preview the exact production `dist/` build locally on `http://127.0.0.1:3000` |
| `make restart` | `make stop && make serve` | Restart the background local dev server cleanly |
