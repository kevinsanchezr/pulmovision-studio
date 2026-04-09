import * as nifti from 'nifti-reader-js';

export function createTypedDataView(header, imageBuffer) {
  switch (header.datatypeCode) {
    case nifti.NIFTI1.TYPE_UINT8:
      return new Uint8Array(imageBuffer);
    case nifti.NIFTI1.TYPE_INT16:
      return new Int16Array(imageBuffer);
    case nifti.NIFTI1.TYPE_INT32:
      return new Int32Array(imageBuffer);
    case nifti.NIFTI1.TYPE_FLOAT32:
      return new Float32Array(imageBuffer);
    case nifti.NIFTI1.TYPE_FLOAT64:
      return new Float64Array(imageBuffer);
    case nifti.NIFTI1.TYPE_INT8:
      return new Int8Array(imageBuffer);
    case nifti.NIFTI1.TYPE_UINT16:
      return new Uint16Array(imageBuffer);
    case nifti.NIFTI1.TYPE_UINT32:
      return new Uint32Array(imageBuffer);
    default:
      throw new Error(`Unsupported NIfTI datatype code: ${header.datatypeCode}`);
  }
}

export function computeHistogram(pixels, bins = 88, minValue = -1100, maxValue = 500) {
  const counts = new Array(bins).fill(0);
  const step = (maxValue - minValue) / bins;

  for (let index = 0; index < pixels.length; index += 1) {
    const value = pixels[index];

    if (value < minValue || value > maxValue) {
      continue;
    }

    const binIndex = Math.min(bins - 1, Math.floor((value - minValue) / step));
    counts[binIndex] += 1;
  }

  return {
    bins,
    counts,
    minValue,
    maxValue,
    step
  };
}

export function windowToByteArray(pixels, level, width) {
  const lowerBound = level - width / 2;
  const upperBound = level + width / 2;
  const bytes = new Uint8ClampedArray(pixels.length);

  for (let index = 0; index < pixels.length; index += 1) {
    const value = pixels[index];
    const normalized = ((value - lowerBound) / (upperBound - lowerBound)) * 255;
    bytes[index] = Math.max(0, Math.min(255, Math.round(normalized)));
  }

  return bytes;
}

function floodFill(mask, width, height, seedIndex, visited) {
  const component = [];
  const queue = [seedIndex];
  visited[seedIndex] = 1;

  while (queue.length > 0) {
    const current = queue.pop();
    component.push(current);

    const x = current % width;
    const y = Math.floor(current / width);

    const neighbors = [];
    if (x > 0) neighbors.push(current - 1);
    if (x < width - 1) neighbors.push(current + 1);
    if (y > 0) neighbors.push(current - width);
    if (y < height - 1) neighbors.push(current + width);

    for (const neighbor of neighbors) {
      if (mask[neighbor] && !visited[neighbor]) {
        visited[neighbor] = 1;
        queue.push(neighbor);
      }
    }
  }

  return component;
}

export function segmentLungs(pixels, width, height) {
  const total = width * height;
  const airMask = new Uint8Array(total);

  for (let index = 0; index < total; index += 1) {
    const value = pixels[index];
    airMask[index] = value >= -1000 && value <= -300 ? 1 : 0;
  }

  const external = new Uint8Array(total);
  const borderQueue = [];

  for (let x = 0; x < width; x += 1) {
    borderQueue.push(x, (height - 1) * width + x);
  }

  for (let y = 1; y < height - 1; y += 1) {
    borderQueue.push(y * width, y * width + width - 1);
  }

  while (borderQueue.length > 0) {
    const current = borderQueue.pop();
    if (!airMask[current] || external[current]) {
      continue;
    }

    external[current] = 1;
    const x = current % width;
    const y = Math.floor(current / width);

    if (x > 0) borderQueue.push(current - 1);
    if (x < width - 1) borderQueue.push(current + 1);
    if (y > 0) borderQueue.push(current - width);
    if (y < height - 1) borderQueue.push(current + width);
  }

  const internalAir = new Uint8Array(total);

  for (let index = 0; index < total; index += 1) {
    internalAir[index] = airMask[index] && !external[index] ? 1 : 0;
  }

  const visited = new Uint8Array(total);
  const components = [];

  for (let index = 0; index < total; index += 1) {
    if (!internalAir[index] || visited[index]) {
      continue;
    }

    const component = floodFill(internalAir, width, height, index, visited);
    const area = component.length;

    if (area > 450) {
      components.push({ area, pixels: component });
    }
  }

  components.sort((first, second) => second.area - first.area);
  const selected = components.slice(0, 2);
  const lungMask = new Uint8Array(total);

  for (const component of selected) {
    for (const pixelIndex of component.pixels) {
      lungMask[pixelIndex] = 1;
    }
  }

  return lungMask;
}

export function createVesselMask(lungMask, pixels, threshold = -500) {
  const vessels = new Uint8Array(lungMask.length);

  for (let index = 0; index < lungMask.length; index += 1) {
    vessels[index] = lungMask[index] && pixels[index] >= threshold ? 1 : 0;
  }

  return vessels;
}

export function computeArea(mask, pixelSizeX, pixelSizeY) {
  let count = 0;

  for (let index = 0; index < mask.length; index += 1) {
    if (mask[index]) {
      count += 1;
    }
  }

  return count * pixelSizeX * pixelSizeY;
}

export function findValueRange(pixels) {
  let minHu = Number.POSITIVE_INFINITY;
  let maxHu = Number.NEGATIVE_INFINITY;

  for (let index = 0; index < pixels.length; index += 1) {
    const value = pixels[index];
    if (value < minHu) minHu = value;
    if (value > maxHu) maxHu = value;
  }

  return { minHu, maxHu };
}

export function buildSliceSummary(pixels, width, height, pixDims) {
  const lungMask = segmentLungs(pixels, width, height);
  const vesselMask = createVesselMask(lungMask, pixels);
  const lungArea = computeArea(lungMask, pixDims[0], pixDims[1]);
  const vesselArea = computeArea(vesselMask, pixDims[0], pixDims[1]);
  const { minHu, maxHu } = findValueRange(pixels);

  return {
    lungMask,
    vesselMask,
    lungArea,
    vesselArea,
    vesselRatio: lungArea > 0 ? (vesselArea / lungArea) * 100 : 0,
    minHu,
    maxHu
  };
}
