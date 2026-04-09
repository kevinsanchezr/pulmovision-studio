import { cp, mkdir, readdir, rm, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as nifti from 'nifti-reader-js';
import { buildSliceSummary, createTypedDataView } from '../src/ct-core.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const sourceImagesDir = path.join(root, 'Images');
const outputBaseDir = path.join(root, 'public', 'data');
const outputSlicesDir = path.join(outputBaseDir, 'slices');
const pdfSource = path.join(root, 'LAB-Nº2-KEVIN-IMAGE PROCESSING  (1).pdf');
const pdfTarget = path.join(root, 'public', 'lab-report.pdf');
const manifestTarget = path.join(outputBaseDir, 'manifest.json');

function toArrayBuffer(buffer) {
  return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength);
}

async function parseSlice(filePath) {
  const fileBuffer = await readFile(filePath);
  let data = toArrayBuffer(fileBuffer);

  if (nifti.isCompressed(data)) {
    data = nifti.decompress(data);
  }

  const header = nifti.readHeader(data);
  const imageBuffer = nifti.readImage(header, data);
  const pixels = createTypedDataView(header, imageBuffer);
  const width = header.dims[1];
  const height = header.dims[2];
  const pixDims = [header.pixDims[1], header.pixDims[2]];
  const summary = buildSliceSummary(pixels, width, height, pixDims);

  return {
    width,
    height,
    pixDims,
    datatypeCode: header.datatypeCode,
    minHu: summary.minHu,
    maxHu: summary.maxHu,
    lungArea: summary.lungArea,
    vesselArea: summary.vesselArea,
    vesselRatio: summary.vesselRatio
  };
}

await mkdir(outputSlicesDir, { recursive: true });
await rm(outputSlicesDir, { recursive: true, force: true });
await mkdir(outputSlicesDir, { recursive: true });

const files = (await readdir(sourceImagesDir))
  .filter((file) => file.endsWith('.nii.gz'))
  .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

const manifest = [];

for (const file of files) {
  const sourcePath = path.join(sourceImagesDir, file);
  const targetPath = path.join(outputSlicesDir, file);
  await cp(sourcePath, targetPath, { force: true });

  const metrics = await parseSlice(sourcePath);
  manifest.push({
    file,
    id: file.replace('.nii.gz', ''),
    ...metrics
  });
}

await cp(pdfSource, pdfTarget, { force: true });
await writeFile(manifestTarget, JSON.stringify(manifest, null, 2));

console.log(`Prepared ${manifest.length} CT slices and copied lab-report.pdf`);
