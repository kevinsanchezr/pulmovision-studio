import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as nifti from 'nifti-reader-js';
import { buildSliceSummary, createTypedDataView } from './src/ct-core.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = __dirname;
const imagesDir = path.join(root, 'Images');
const pdfPath = path.join(root, 'LAB-Nº2-KEVIN-IMAGE PROCESSING  (1).pdf');
const port = Number(process.env.PORT || 8787);

let manifestCache = null;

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

async function buildManifest() {
  const files = (await readdir(imagesDir))
    .filter((file) => file.endsWith('.nii.gz'))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  const manifest = [];

  for (const file of files) {
    manifest.push({
      file,
      id: file.replace('.nii.gz', ''),
      ...(await parseSlice(path.join(imagesDir, file)))
    });
  }

  manifestCache = manifest;
  return manifest;
}

function setCorsHeaders(response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function sendJson(response, statusCode, payload) {
  setCorsHeaders(response);
  response.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify(payload));
}

function sendBinary(response, statusCode, body, contentType) {
  setCorsHeaders(response);
  response.writeHead(statusCode, { 'Content-Type': contentType });
  response.end(body);
}

const server = createServer(async (request, response) => {
  const requestUrl = new URL(request.url || '/', `http://${request.headers.host}`);

  if (request.method === 'OPTIONS') {
    setCorsHeaders(response);
    response.writeHead(204);
    response.end();
    return;
  }

  try {
    if (requestUrl.pathname === '/api/health') {
      sendJson(response, 200, { ok: true });
      return;
    }

    if (requestUrl.pathname === '/api/manifest') {
      const manifest = manifestCache || (await buildManifest());
      sendJson(response, 200, manifest);
      return;
    }

    if (requestUrl.pathname.startsWith('/api/slices/')) {
      const filename = decodeURIComponent(requestUrl.pathname.replace('/api/slices/', ''));
      const safeName = path.basename(filename);

      if (!safeName.endsWith('.nii.gz')) {
        sendJson(response, 400, { error: 'Invalid slice filename.' });
        return;
      }

      const fileBuffer = await readFile(path.join(imagesDir, safeName));
      sendBinary(response, 200, fileBuffer, 'application/octet-stream');
      return;
    }

    if (requestUrl.pathname === '/api/report') {
      const fileBuffer = await readFile(pdfPath);
      sendBinary(response, 200, fileBuffer, 'application/pdf');
      return;
    }

    sendJson(response, 404, { error: 'Not found.' });
  } catch (error) {
    sendJson(response, 500, { error: error instanceof Error ? error.message : 'Unknown server error.' });
  }
});

await buildManifest();

server.listen(port, () => {
  console.log(`Local API running on http://localhost:${port}`);
});
