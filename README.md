# Zameen Dost Training Portal

Next.js 15 / React 19 frontend for Zameen Dost's Laravel 12 training API. Frontend and backend are separate repositories and deployments.

**Matching backend release: `2026-12-29-lms-reliability`.** The backend repository contains the complete deployment checklist at `docs/LMS_RELIABILITY_DEPLOYMENT.md`.

## Existing production installation

Preserve the existing backend database, uploads, `.env` and application key. This frontend release requires no database migration, seeder, schema import or account reset. Database initialization and bootstrap credentials are deliberately not part of this frontend README.

Deploy the matching backend first and verify its read-only `GET /api/health` response. The expected release marker is `2026-12-29-lms-reliability`. Backend installation and schema readiness are handled through its own repository; do not run database commands from the frontend deployment.

## Requirements and build

Use Node.js **20.9 or newer** and npm. In the frontend hosting/build settings, configure:

```dotenv
LARAVEL_API_ORIGIN=https://api.zameendost.online
```

Then build the approved frontend revision with its committed lock file:

```sh
npm ci
npm run build
```

Restart the existing Node application with its configured port and the `npm run start` start command. Keep existing hosting environment settings; do not replace a live environment file with an example.

The install and prebuild scripts synchronize the PDF.js worker, character maps and standard fonts from the installed PDF.js package. Deploy the generated assets with the same build. A worker copied from a different PDF.js version can break rendering.

## API and media routing

Next.js proxies `/api/*` and `/storage/*` to `LARAVEL_API_ORIGIN`. Set this variable before building and starting the application. The production backend is `https://api.zameendost.online`; the frontend is `https://zameendost.online`.

A Next.js server runtime is required. Uploading static files alone will not execute the API/media rewrites. After deployment, this read-only check should reach the matching backend through the frontend:

```sh
curl --fail --silent --show-error https://zameendost.online/api/health
```

The public readiness response includes only status and release. If it returns 503, use `php artisan portal:health` in the backend environment for the specific readiness failures. Health checks do not repair the database or validate an AI provider account.

## Local development

Use a separate development backend and disposable data. Preserve any existing `.env.local`; create one only if absent, with the development backend origin:

```dotenv
LARAVEL_API_ORIGIN=http://127.0.0.1:8000
```

```sh
npm ci
npm run dev
```

Open `http://localhost:3000` and use accounts belonging to that development backend. Do not use a production database or publish development credentials. The backend project owns its own local environment and schema setup.

## Verification

```sh
npm run lint
npm run test:unit
npm run build
```

Browser checks use Playwright in an environment that supports Chromium:

```sh
npx playwright install chromium
npm run test
```

The browser test configuration uses a local server and intercepted API requests; its fallback API origin cannot reach production. ReactDOM/jsdom regression tests cover form events, assessment review, frozen answers, PDF lifecycle integration and single-owner progress timing. These tests do not replace a staged browser smoke test with the intended deployment environment.

## Learner and administrator behavior

- Role forms preserve validation errors and allow clearing section assignments.
- The course page owns one heartbeat. PDF time depends on a visible, successfully rendered page; video time depends on visible playback. Resource progress refreshes when an item unlocks.
- Module, PDF/video/image resource and final assessments use the same submission/review interface. One-time answer locking begins after the first submitted attempt, not the first click.
- Historical results are displayed from saved snapshots. Existing passes and progress are retained.
- AI generation uses actual uploaded PDF text or supplied video transcripts/captions. Scanned PDFs need OCR before generation. AI tests are created as drafts and must be reviewed and explicitly published.
- Provider configuration belongs only in the backend environment. Never expose an API key through a browser-visible variable.

For rollback, redeploy the recorded previous frontend revision and its matching backend code/dependencies, rebuild and restart the application, and preserve the existing database and uploads. Follow the backend deployment checklist for the complete code-only rollback procedure.
