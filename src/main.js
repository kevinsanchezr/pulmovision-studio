import './styles.css';
import * as nifti from 'nifti-reader-js';
import {
  buildSliceSummary,
  computeHistogram,
  createTypedDataView,
  windowToByteArray
} from './ct-core.js';

const app = document.querySelector('#app');

const reportedResult = {
  image: 'slice001',
  lungArea: 56375.516614162225,
  vesselArea: 32424.098009633082,
  ratio: 57.51450267240256
};

const apiBase = '/api';

const codeSnippets = [
  {
    title: '1. Study loading and physical conversion',
    caption:
      'The workflow starts from NIfTI data and uses the `pixdim` header values to convert pixels into square millimeters.',
    code: `import nibabel as nib\nimport numpy as np\n\ndef find_pix_dim(ct_img):\n    pix_dim = ct_img.header["pixdim"]\n    return [pix_dim[1], pix_dim[2]]\n\ndef compute_area(mask, pixdim):\n    mask[mask >= 1] = 1\n    lung_pixels = np.sum(mask)\n    return lung_pixels * pixdim[0] * pixdim[1]`
  },
  {
    title: '2. Lung segmentation',
    caption:
      'The pipeline first isolates the lung-air interval between -1000 and -300 HU and then removes irrelevant regions.',
    code: `from skimage import measure\nfrom scipy.spatial import ConvexHull\n\ndef intensity_seg(ct_numpy, min_hu, max_hu):\n    clipped = ct_numpy.clip(min_hu, max_hu)\n    clipped[clipped != max_hu] = 1\n    clipped[clipped == max_hu] = 0\n    return measure.find_contours(clipped, 0.95)\n\ndef find_lungs(contours):\n    body_and_lung_contours = []\n    for contour in contours:\n        hull = ConvexHull(contour)\n        if hull.volume > 2000:\n            body_and_lung_contours.append(contour)\n    return body_and_lung_contours`
  },
  {
    title: '3. Vessel segmentation',
    caption:
      'After the lung mask is built, the algorithm reuses it to isolate vessels with a second HU rule.',
    code: `def create_vessel_mask(lung_mask, ct_numpy):\n    vessels = lung_mask * ct_numpy\n    vessels[vessels == 0] = -1000\n    vessels[vessels >= -500] = 1\n    vessels[vessels < -500] = 0\n    return vessels\n\nratio = (vessel_area / lung_area) * 100 if lung_area > 0 else 0`
  }
];

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function formatNumber(value, digits = 2) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits
  }).format(value);
}

function buildCodeCards() {
  return codeSnippets
    .map(
      (snippet) => `
        <article class="code-card reveal">
          <div class="section-tag">Source code</div>
          <h3>${snippet.title}</h3>
          <p>${snippet.caption}</p>
          <pre><code>${escapeHtml(snippet.code)}</code></pre>
        </article>
      `
    )
    .join('');
}

app.innerHTML = `
  <div class="page-shell">
    <header class="topbar">
      <div class="brand">
        <span class="brand-kicker">Saint Petersburg ETU “LETI”</span>
        <strong>PulmoVision Studio</strong>
      </div>
      <nav class="topnav">
        <a href="#vision">Overview</a>
        <a href="#viewer">Viewer</a>
        <a href="#code">Code</a>
        <a href="#applications">Applications</a>
      </nav>
    </header>

    <main>
      <section class="hero">
        <div class="hero-copy reveal">
          <div class="section-tag">Visual teaching tool</div>
          <h1>
            Pulmonary CT.
            <span>Windowing, segmentation, and clinical metrics.</span>
          </h1>
          <p class="hero-lead">
            A clearer web-based interface for explaining, with real data, how NIfTI slices are loaded, how Hounsfield-based
            windowing works, and how lung and vessel structures can be segmented.
          </p>
          <div class="hero-actions">
            <a class="button button-primary" href="#viewer">Open interactive viewer</a>
            <a class="button button-secondary" href="${apiBase}/report" target="_blank" rel="noreferrer">Open original PDF</a>
          </div>
          <div class="hero-meta">
            <span>Python → Browser</span>
            <span>Real NIfTI <code>.nii.gz</code> slices</span>
          </div>
        </div>

        <aside class="hero-panel reveal">
          <div class="panel-grid">
            <article>
              <span class="metric-label">Academic foundation</span>
              <strong>CT, HU, windowing, and automated segmentation</strong>
            </article>
            <article>
              <span class="metric-label">Dataset</span>
              <strong id="slice-count">21 thoracic slices</strong>
            </article>
            <article>
              <span class="metric-label">Reported result</span>
              <strong>${formatNumber(reportedResult.ratio)}% vessel-to-lung ratio</strong>
            </article>
            <article>
              <span class="metric-label">Approach</span>
              <strong>Clear, serious, and oriented toward real use cases</strong>
            </article>
          </div>
          <div class="report-card">
            <div class="report-eyebrow">Exact value from the PDF report</div>
            <p><strong>slice001</strong> reports <strong>${formatNumber(reportedResult.lungArea)} mm²</strong> of lung area and <strong>${formatNumber(reportedResult.vesselArea)} mm²</strong> of vascular area.</p>
          </div>
        </aside>
      </section>

      <section id="vision" class="overview">
        <div class="overview-intro reveal">
          <div class="section-tag">Overview</div>
          <h2>What this project demonstrates</h2>
        </div>
        <div class="overview-grid">
          <article class="info-card reveal">
            <h3>1. Physical basis</h3>
            <p>CT images are not arbitrary grayscale values: each voxel follows an absolute radiodensity scale.</p>
            <ul>
              <li>Air: -1000 HU</li>
              <li>Water: 0 HU</li>
              <li>Soft tissue: +30 to +45 HU</li>
              <li>Dense bone: &gt; +1000 HU</li>
            </ul>
          </article>
          <article class="info-card reveal">
            <h3>2. Clinical windowing</h3>
            <p>A wide window centered on low values emphasizes lung parenchyma and reveals subtle structures that would be lost in a standard grayscale view.</p>
          </article>
          <article class="info-card reveal">
            <h3>3. Quantitative segmentation</h3>
            <p>The pipeline combines intensity thresholds, spatial filtering, and physical scaling through <code>pixdim</code> to convert pixels into useful biometrics.</p>
          </article>
          <article class="info-card reveal">
            <h3>4. Real impact</h3>
            <p>The vessel-to-lung ratio and anatomical masking form a base for CAD systems, fibrosis monitoring, emphysema analysis, and vascular assessment.</p>
          </article>
        </div>
      </section>

      <section class="theory reveal">
        <div class="section-tag">Theory</div>
        <div class="theory-layout">
          <div>
            <h2>From Hounsfield Units to clinical interpretation</h2>
            <p>
              The project starts from one central fact: in CT, intensity is already physically calibrated. That makes explicit,
              reproducible, and comparable segmentation rules possible across studies.
            </p>
          </div>
          <div class="scale-card">
            <div class="scale-bar">
              <span style="--stop:0%">-1000 · Air</span>
              <span style="--stop:36%">-600 · Lung</span>
              <span style="--stop:63%">0 · Water</span>
              <span style="--stop:78%">+40 · Soft tissue</span>
              <span style="--stop:100%">+1000 · Bone</span>
            </div>
            <p>
              In the original lab workflow, a typical lung window uses <strong>Level = -600</strong> and
              <strong>Width = 1500</strong> to increase contrast in respiratory tissue.
            </p>
          </div>
        </div>
      </section>

      <section class="pipeline">
        <div class="section-tag reveal">Processing pipeline</div>
        <div class="pipeline-grid">
          <article class="pipeline-step reveal">
            <span>01</span>
            <h3>NIfTI loading</h3>
            <p>Each <code>.nii.gz</code> slice is opened and its physical dimensions are read from the header to preserve clinical scale.</p>
          </article>
          <article class="pipeline-step reveal">
            <span>02</span>
            <h3>Windowing and leveling</h3>
            <p>The visible HU interval is adjusted to emphasize lung tissue, soft tissue, or bone depending on the diagnostic goal.</p>
          </article>
          <article class="pipeline-step reveal">
            <span>03</span>
            <h3>Lung mask</h3>
            <p>Internal air between -1000 and -300 HU is filtered to isolate both lung cavities and reject the background.</p>
          </article>
          <article class="pipeline-step reveal">
            <span>04</span>
            <h3>Vessel segmentation</h3>
            <p>Inside the segmented lung region, denser structures are identified with a second threshold starting at -500 HU.</p>
          </article>
          <article class="pipeline-step reveal">
            <span>05</span>
            <h3>Biometrics and CSV</h3>
            <p>Binary counts are converted into physical area, enabling comparable vascular percentages across slices.</p>
          </article>
        </div>
      </section>

      <section id="viewer" class="viewer-section">
        <div class="viewer-heading reveal">
          <div class="section-tag">Interactive viewer</div>
          <h2>The workflow translated into the browser</h2>
          <p>
            The panels below use the real slices stored in the <code>Images</code> directory. You can move the sliders to
            change the slice, window width, window level, and overlay opacity while inspecting the segmentation directly in the browser.
          </p>
        </div>

        <div class="viewer-layout">
          <div class="viewer-stage reveal">
            <div class="viewer-canvases">
              <figure class="canvas-card">
                <figcaption>Rescaled original</figcaption>
                <canvas id="canvas-original" width="512" height="512"></canvas>
              </figure>
              <figure class="canvas-card">
                <figcaption>Lung window</figcaption>
                <canvas id="canvas-windowed" width="512" height="512"></canvas>
              </figure>
              <figure class="canvas-card canvas-card-wide">
                <figcaption>Estimated segmentation: lung + vessels</figcaption>
                <canvas id="canvas-overlay" width="512" height="512"></canvas>
              </figure>
            </div>

            <div class="controls">
              <label>
                <span>Selected slice <strong id="slice-label">slice001</strong></span>
                <input id="slice-range" type="range" min="0" max="20" step="1" value="0" />
              </label>
              <label>
                <span>Window Width <strong id="width-label">1500</strong></span>
                <input id="width-range" type="range" min="400" max="2200" step="10" value="1500" />
              </label>
              <label>
                <span>Window Level <strong id="level-label">-600</strong></span>
                <input id="level-range" type="range" min="-900" max="200" step="10" value="-600" />
              </label>
              <label>
                <span>Overlay opacity <strong id="opacity-label">0.58</strong></span>
                <input id="opacity-range" type="range" min="0.1" max="1" step="0.02" value="0.58" />
              </label>
            </div>
          </div>

          <aside class="viewer-sidebar reveal">
            <div class="sidebar-card">
              <div class="section-tag">Slice reading</div>
              <h3>What you are looking at</h3>
              <p id="slice-summary">
                Loading slice...
              </p>
            </div>
            <div class="sidebar-card metrics-card">
              <h3>Browser metrics</h3>
              <dl>
                <div>
                  <dt>Lung area</dt>
                  <dd id="metric-lung">-</dd>
                </div>
                <div>
                  <dt>Vessel area</dt>
                  <dd id="metric-vessel">-</dd>
                </div>
                <div>
                  <dt>Vessel-to-lung ratio</dt>
                  <dd id="metric-ratio">-</dd>
                </div>
                <div>
                  <dt>Slice HU range</dt>
                  <dd id="metric-range">-</dd>
                </div>
              </dl>
            </div>
            <div class="sidebar-card">
              <h3>HU histogram</h3>
              <canvas id="canvas-histogram" width="540" height="250"></canvas>
            </div>
            <div class="sidebar-card histogram-guide">
              <div class="section-tag">Histogram guide</div>
              <h3>How to read the controls</h3>
              <p><strong>Expected information:</strong> the histogram shows how voxel intensities are distributed across HU values in the current slice. Peaks on the left usually correspond to air or very low-density regions, while peaks farther right indicate denser tissues.</p>
              <p><strong>Window Width:</strong> this defines how much of the HU range is visible. A wider width includes more tissue classes but reduces local contrast. A narrower width increases contrast around the selected interval.</p>
              <p><strong>Window Level:</strong> this shifts the center of the visible interval. Moving the level left favors low-density tissue such as lung parenchyma; moving it right favors denser anatomy.</p>
              <p><strong>Overlay opacity:</strong> this does not change the histogram itself, because the histogram is built from raw HU values. It changes how strongly the segmentation overlay is blended on top of the windowed image, making anatomical masks easier or harder to compare against the grayscale data.</p>
              <p><strong>Relationship to the histogram:</strong> the vertical markers represent the active window bounds and center. As you change width and level, those markers move across the histogram, showing exactly which part of the HU distribution is being emphasized in the displayed image.</p>
            </div>
          </aside>
        </div>
      </section>

      <section class="results-section">
        <div class="section-tag reveal">Results and traceability</div>
        <div class="results-grid">
          <article class="result-card reveal">
            <h3>Exact result reported in the document</h3>
            <table>
              <thead>
                <tr>
                  <th>Image</th>
                  <th>Lung area (mm²)</th>
                  <th>Vessel area (mm²)</th>
                  <th>Vessel %</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>${reportedResult.image}</td>
                  <td>${formatNumber(reportedResult.lungArea)}</td>
                  <td>${formatNumber(reportedResult.vesselArea)}</td>
                  <td>${formatNumber(reportedResult.ratio)}</td>
                </tr>
              </tbody>
            </table>
          </article>
          <article class="result-card reveal">
            <h3>What this web version adds</h3>
            <ul>
              <li>It reinterprets the PDF as a navigable technical presentation.</li>
              <li>It makes HU, W/L, and segmentation visible directly in the browser.</li>
              <li>It keeps the academic rigor while improving clarity for teaching or presentation.</li>
              <li>It supports both interactive local study and visual explanation of the original workflow.</li>
            </ul>
          </article>
        </div>
      </section>

      <section id="code" class="code-section">
        <div class="code-heading reveal">
          <div class="section-tag">Explained code</div>
          <h2>From the original Python script to a teaching-oriented web narrative</h2>
          <p>
            The page does not replace the report code. It reorganizes the logic visually and makes it easier to understand step by step.
            Each block highlights one key decision in the pipeline.
          </p>
        </div>
        <div class="code-grid">
          ${buildCodeCards()}
        </div>
        <div class="translation-card reveal">
          <div class="section-tag">Conceptual bridge</div>
          <h3>How Python becomes a web experience</h3>
          <div class="translation-grid">
            <article>
              <strong>Python</strong>
              <p>Processes slices, thresholds HU values, computes physical areas, and exports numerical results.</p>
            </article>
            <article>
              <strong>Browser</strong>
              <p>Renders the same data as interactive panels, sliders, overlays, and teaching-oriented visualizations.</p>
            </article>
            <article>
              <strong>Added value</strong>
              <p>Turns a technical report into a tool for explanation, presentation, and visual understanding.</p>
            </article>
          </div>
        </div>
      </section>

      <section id="applications" class="applications">
        <div class="section-tag reveal">Real applications</div>
        <div class="applications-grid">
          <article class="application-card reveal">
            <h3>Pulmonary disease screening</h3>
            <p>Thresholds and masks make it possible to quantify abnormal regions consistent with emphysema, fibrosis, or volume loss.</p>
          </article>
          <article class="application-card reveal">
            <h3>CAD support</h3>
            <p>The combination of filtering, segmentation, and physical metrics forms a base for Computer-Aided Diagnosis systems.</p>
          </article>
          <article class="application-card reveal">
            <h3>Longitudinal monitoring</h3>
            <p>The vessel-to-lung ratio can track changes across studies and provide comparable quantitative indicators.</p>
          </article>
          <article class="application-card reveal">
            <h3>Biomedical engineering education</h3>
            <p>The project combines medical physics, computer vision, and numerical analysis in a compact and demonstrable example.</p>
          </article>
        </div>
      </section>

    </main>
  </div>
`;

const originalCanvas = document.querySelector('#canvas-original');
const windowedCanvas = document.querySelector('#canvas-windowed');
const overlayCanvas = document.querySelector('#canvas-overlay');
const histogramCanvas = document.querySelector('#canvas-histogram');

const sliceRange = document.querySelector('#slice-range');
const widthRange = document.querySelector('#width-range');
const levelRange = document.querySelector('#level-range');
const opacityRange = document.querySelector('#opacity-range');

const sliceLabel = document.querySelector('#slice-label');
const widthLabel = document.querySelector('#width-label');
const levelLabel = document.querySelector('#level-label');
const opacityLabel = document.querySelector('#opacity-label');

const sliceCountNode = document.querySelector('#slice-count');
const sliceSummaryNode = document.querySelector('#slice-summary');
const metricLung = document.querySelector('#metric-lung');
const metricVessel = document.querySelector('#metric-vessel');
const metricRatio = document.querySelector('#metric-ratio');
const metricRange = document.querySelector('#metric-range');

const state = {
  manifest: [],
  currentIndex: 0,
  windowWidth: 1500,
  windowLevel: -600,
  overlayOpacity: 0.58,
  cache: new Map()
};

function drawGrayscale(canvas, bytes, width, height) {
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);

  for (let index = 0; index < bytes.length; index += 1) {
    const offset = index * 4;
    const gray = bytes[index];
    image.data[offset] = gray;
    image.data[offset + 1] = gray;
    image.data[offset + 2] = gray;
    image.data[offset + 3] = 255;
  }

  context.putImageData(image, 0, 0);
}

function drawOverlay(canvas, baseBytes, lungMask, vesselMask, width, height, opacity) {
  const context = canvas.getContext('2d');
  const image = context.createImageData(width, height);

  for (let index = 0; index < baseBytes.length; index += 1) {
    const offset = index * 4;
    const gray = baseBytes[index];
    let red = gray;
    let green = gray;
    let blue = gray;

    if (lungMask[index]) {
      red = Math.round(gray * (1 - opacity) + 103 * opacity);
      green = Math.round(gray * (1 - opacity) + 205 * opacity);
      blue = Math.round(gray * (1 - opacity) + 193 * opacity);
    }

    if (vesselMask[index]) {
      red = Math.round(gray * (1 - opacity) + 209 * opacity);
      green = Math.round(gray * (1 - opacity) + 140 * opacity);
      blue = Math.round(gray * (1 - opacity) + 84 * opacity);
    }

    image.data[offset] = red;
    image.data[offset + 1] = green;
    image.data[offset + 2] = blue;
    image.data[offset + 3] = 255;
  }

  context.putImageData(image, 0, 0);
  drawMaskOutline(context, lungMask, width, height, '#f2fbfb');
}

function drawMaskOutline(context, mask, width, height, strokeStyle) {
  context.save();
  context.strokeStyle = strokeStyle;
  context.lineWidth = 1;
  context.beginPath();

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = y * width + x;
      if (!mask[index]) {
        continue;
      }

      const left = mask[index - 1];
      const right = mask[index + 1];
      const top = mask[index - width];
      const bottom = mask[index + width];

      if (!(left && right && top && bottom)) {
        context.rect(x, y, 1, 1);
      }
    }
  }

  context.stroke();
  context.restore();
}

function drawHistogram(canvas, pixels, level, width) {
  const context = canvas.getContext('2d');
  const { counts, bins, minValue, maxValue } = computeHistogram(pixels);
  const maxCount = Math.max(...counts, 1);
  const padding = { top: 20, right: 20, bottom: 28, left: 28 };
  const innerWidth = canvas.width - padding.left - padding.right;
  const innerHeight = canvas.height - padding.top - padding.bottom;

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#f3efe8';
  context.fillRect(0, 0, canvas.width, canvas.height);

  context.strokeStyle = 'rgba(21, 35, 45, 0.18)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(padding.left, padding.top);
  context.lineTo(padding.left, canvas.height - padding.bottom);
  context.lineTo(canvas.width - padding.right, canvas.height - padding.bottom);
  context.stroke();

  const barWidth = innerWidth / bins;
  context.fillStyle = '#7a9fa5';

  counts.forEach((count, index) => {
    const heightRatio = count / maxCount;
    const barHeight = heightRatio * innerHeight;
    const x = padding.left + index * barWidth;
    const y = canvas.height - padding.bottom - barHeight;
    context.fillRect(x, y, Math.max(1, barWidth - 1), barHeight);
  });

  const lowerBound = level - width / 2;
  const upperBound = level + width / 2;

  [lowerBound, level, upperBound].forEach((value, markerIndex) => {
    const ratio = (value - minValue) / (maxValue - minValue);
    const x = padding.left + Math.max(0, Math.min(innerWidth, ratio * innerWidth));
    context.strokeStyle = markerIndex === 1 ? '#d18c54' : '#15232d';
    context.setLineDash(markerIndex === 1 ? [] : [5, 4]);
    context.beginPath();
    context.moveTo(x, padding.top);
    context.lineTo(x, canvas.height - padding.bottom);
    context.stroke();
  });

  context.setLineDash([]);
  context.fillStyle = '#15232d';
  context.font = '12px "Source Sans 3", sans-serif';
  context.fillText(`${minValue} HU`, padding.left, canvas.height - 8);
  context.fillText(`${maxValue} HU`, canvas.width - padding.right - 42, canvas.height - 8);
}

async function loadSlice(entry) {
  if (state.cache.has(entry.file)) {
    return state.cache.get(entry.file);
  }

  const response = await fetch(`${apiBase}/slices/${encodeURIComponent(entry.file)}`);

  if (!response.ok) {
    throw new Error(`Could not load file ${entry.file}: ${response.status}`);
  }

  let buffer = await response.arrayBuffer();

  if (!buffer.byteLength) {
    throw new Error(`File ${entry.file} is empty.`);
  }

  if (nifti.isCompressed(buffer)) {
    buffer = nifti.decompress(buffer);
  }

  if (!nifti.isNIFTI(buffer)) {
    const contentType = response.headers.get('content-type') || 'unknown';
    throw new Error(`Invalid response for ${entry.file}. Received Content-Type: ${contentType}`);
  }

  const header = nifti.readHeader(buffer);
  const imageBuffer = nifti.readImage(header, buffer);
  const pixels = createTypedDataView(header, imageBuffer);
  const summary = buildSliceSummary(pixels, header.dims[1], header.dims[2], [header.pixDims[1], header.pixDims[2]]);

  const slice = {
    id: entry.id,
    width: header.dims[1],
    height: header.dims[2],
    pixDims: [header.pixDims[1], header.pixDims[2]],
    pixels,
    ...summary
  };

  state.cache.set(entry.file, slice);
  return slice;
}

async function renderCurrentSlice() {
  const entry = state.manifest[state.currentIndex];
  const slice = await loadSlice(entry);

  sliceLabel.textContent = entry.id;
  widthLabel.textContent = String(state.windowWidth);
  levelLabel.textContent = String(state.windowLevel);
  opacityLabel.textContent = state.overlayOpacity.toFixed(2);

  const originalBytes = windowToByteArray(slice.pixels, (entry.minHu + entry.maxHu) / 2, entry.maxHu - entry.minHu || 1);
  const windowedBytes = windowToByteArray(slice.pixels, state.windowLevel, state.windowWidth);

  drawGrayscale(originalCanvas, originalBytes, slice.width, slice.height);
  drawGrayscale(windowedCanvas, windowedBytes, slice.width, slice.height);
  drawOverlay(overlayCanvas, windowedBytes, slice.lungMask, slice.vesselMask, slice.width, slice.height, state.overlayOpacity);
  drawHistogram(histogramCanvas, slice.pixels, state.windowLevel, state.windowWidth);

  metricLung.textContent = `${formatNumber(slice.lungArea)} mm²`;
  metricVessel.textContent = `${formatNumber(slice.vesselArea)} mm²`;
  metricRatio.textContent = `${formatNumber(slice.vesselRatio)} %`;
  metricRange.textContent = `${Math.round(entry.minHu)} to ${Math.round(entry.maxHu)} HU`;

  sliceSummaryNode.innerHTML = `
    <strong>${entry.id}</strong> has a resolution of <strong>${slice.width} × ${slice.height}</strong>,
    an approximate physical spacing of <strong>${formatNumber(slice.pixDims[0], 3)} × ${formatNumber(slice.pixDims[1], 3)} mm</strong>,
    and is currently shown with a window of <strong>${state.windowWidth}</strong> HU centered at
    <strong>${state.windowLevel}</strong> HU.
  `;
}

function registerControls() {
  sliceRange.addEventListener('input', async (event) => {
    state.currentIndex = Number(event.target.value);
    await renderCurrentSlice();
  });

  widthRange.addEventListener('input', async (event) => {
    state.windowWidth = Number(event.target.value);
    await renderCurrentSlice();
  });

  levelRange.addEventListener('input', async (event) => {
    state.windowLevel = Number(event.target.value);
    await renderCurrentSlice();
  });

  opacityRange.addEventListener('input', async (event) => {
    state.overlayOpacity = Number(event.target.value);
    await renderCurrentSlice();
  });
}

function setupRevealObserver() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nodes = document.querySelectorAll('.reveal');

  if (reduceMotion) {
    nodes.forEach((node) => node.classList.add('reveal-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('reveal-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.15 }
  );

  nodes.forEach((node) => observer.observe(node));
}

async function init() {
  setupRevealObserver();
  registerControls();

  const response = await fetch(`${apiBase}/manifest`);

  if (!response.ok) {
    throw new Error(`Could not load manifest.json: ${response.status}`);
  }

  state.manifest = await response.json();

  sliceRange.max = String(state.manifest.length - 1);
  sliceCountNode.textContent = `${state.manifest.length} thoracic slices`;

  await renderCurrentSlice();
}

init();
