import { copyFile, cp, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const packageRoot = path.dirname(require.resolve('pdfjs-dist/package.json'));
const destination = path.resolve('public/pdfjs');
await mkdir(destination, { recursive: true });
await copyFile(path.join(packageRoot, 'build/pdf.worker.min.mjs'), path.join(destination, 'pdf.worker.min.mjs'));
await cp(path.join(packageRoot, 'cmaps'), path.join(destination, 'cmaps'), { recursive: true });
await cp(path.join(packageRoot, 'standard_fonts'), path.join(destination, 'standard_fonts'), { recursive: true });
console.log('PDF worker, character maps, and fonts match the installed PDF.js version.');
