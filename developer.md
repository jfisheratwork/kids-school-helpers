# Developer Onboarding

Welcome to the Kids School Helpers repository! 

## Local Environment Setup

This project runs in the browser as pure HTML5, Tailwind CSS, and Vanilla ES6+ JavaScript with **zero npm packages required**. We use **Node.js (`>= 20.x`)** for local dev serving with automatic per-refresh GUID cache-busting, production `dist/` static builds, linting, and automated testing.

### Starting the Local Server

1. Open your terminal in the repository root directory.
2. Run the local dev server:
   ```bash
   make start
   # or run in background:
   make serve
   make restart
   make stop
   ```
3. Open your browser to `http://localhost:3000`.
   - Every normal browser refresh (`Cmd+R` / `F5`) automatically stamps a fresh single GUID (`?v=<guid>`) onto all local `.js` and `.css` links and nested ES module imports so code edits take effect immediately without restarting the server or hard-reloading.

### Production Build (`dist/`) & GitHub Pages Preview

To build the exact cache-busted static bundle deployed to GitHub Pages:
```bash
make build       # Builds dist/ with a single global cache-bust GUID + dist/build-info.json
make test-build  # Verifies HTML/JS cache-bust rewriting, CDN preservation, and dist/ output
make serve-dist  # Previews dist/ locally at http://localhost:3000
make clean       # Removes dist/
```

## Running the Unit Test Suite

We have a client-side unit test suite located in the `/test` directory. It verifies all Fraction arithmetic, expression parsing, and Equation Generator steps.

To run the test suite:
1. Ensure the local development server is running (`node server.js` or `make start`).
2. Navigate to **[http://localhost:3000/test/](http://localhost:3000/test/)** in your browser, or run headless tests via `make test`.
3. The dashboard will automatically execute the tests and render pass/fail reports with execution times.

## Code Quality & Pre-Commit Hooks

We enforce lightweight, sub-second code quality checks with zero heavy dependencies:

1. **Install Git Hooks:**
   ```bash
   make install-hooks
   ```
2. **Check JavaScript Syntax:**
   ```bash
   make lint
   ```
3. **Scan AST Structural Rules (`ast-grep`):**
   ```bash
   make lint-rules
   ```
4. **Run Pre-Commit Gates Manually:**
   ```bash
   make pre-commit
   ```

## GitHub Actions & Pages Setup

The repository is configured to deploy automatically to GitHub Pages. If you are setting this up for the first time or on a fork, follow these steps:

1. Navigate to your repository on GitHub.
2. Go to **Settings** -> **Pages**.
3. Under **Build and deployment**, select **GitHub Actions** as the source.
4. Our workflow is defined in `.github/workflows/deploy.yml`. Once you push to the `main` branch, GitHub Actions runs `make test-unit`, `make check-repo`, `make build`, and `make test-build`, then uploads and deploys the clean cache-busted `dist/` directory.
