import { copyFile, cp, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const packageRoot = path.dirname(require.resolve('pdfjs-dist/package.json'));
const { version } = require('pdfjs-dist/package.json');
const destination = path.resolve('public/pdfjs');
await mkdir(destination, { recursive: true });
const workerSource = path.join(packageRoot, 'build/pdf.worker.min.mjs');
// Some hosts serve .mjs as text/plain, which browsers reject for module workers.
// The contents remain an ES module; .js supplies the correct hosting MIME mapping.
// Put the package version in the filename to prevent a stale worker after upgrades.
await copyFile(workerSource, path.join(destination, `pdf.worker-${version}.min.js`));
// Keep the previous asset URL available to already-loaded application bundles.
await copyFile(workerSource, path.join(destination, 'pdf.worker.min.mjs'));
await cp(path.join(packageRoot, 'cmaps'), path.join(destination, 'cmaps'), { recursive: true });
await cp(path.join(packageRoot, 'standard_fonts'), path.join(destination, 'standard_fonts'), { recursive: true });
console.log(`PDF.js ${version}: JavaScript worker, character maps, and fonts synchronized.`);
