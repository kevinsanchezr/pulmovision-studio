# PulmoVision Studio

PulmoVision Studio is a visual and teaching-oriented tool for exploring pulmonary computed tomography in a local environment. It started from an academic medical image processing lab, but it has evolved into a clearer interface for explanation, demonstration, and visual understanding.

![PulmoVision Studio interface](./CT.png)

## What it does

- Loads real CT slices in `NIfTI (.nii.gz)` format.
- Provides interactive visualization with `window width` and `window level`.
- Displays estimated lung and vessel segmentation.
- Computes per-slice physical metrics using `pixdim`.
- Presents the workflow as a serious, clear, and responsive web experience.

## Project direction

This repository is no longer framed as only “Lab 2”. The original lab remains the conceptual and methodological base, but the current project is oriented toward:

- local medical visualization
- teaching CT and Hounsfield Unit concepts
- explaining segmentation pipelines
- technical presentation for classes, portfolio work, or demonstrations

## Local architecture

- `frontend`: Vite + JavaScript
- `backend`: local Node.js server
- `viewer`: browser-based rendering of real CT slices
- `data`: `Images/slice*.nii.gz` files

## Main structure

- `src/main.js`: main interface and viewer logic
- `src/ct-core.js`: CT processing helpers, histograms, and masks
- `src/styles.css`: visual design and responsive behavior
- `server.mjs`: local API for `manifest`, `slices`, and PDF access
- `scripts/dev-local.mjs`: starts backend and frontend together
- `LAB-Nº2-KEVIN-IMAGE PROCESSING  (1).pdf`: source document behind the workflow

## Local usage

Install dependencies:

```bash
npm install
```

Start backend and frontend:

```bash
npm run dev
```

Open in the browser:

```text
http://localhost:5173/
```

## Scripts

- `npm run dev`: starts the local backend and Vite frontend together
- `npm run backend`: starts only the local API
- `npm run frontend`: starts only Vite
- `npm run build`: generates a static frontend build
- `npm run preview`: previews the frontend build

## Dataset and source

The CT data used here comes from the `Images` folder included in this project. The methodological content, objectives, and original processing pipeline come from the academic PDF report, which is reinterpreted here as an interactive visual tool.

## Current local flow

1. the backend serves real slices and metadata
2. the frontend consumes `/api/manifest` and `/api/slices/:file`
3. the browser renders windowing, histogram, overlays, and metrics

## Histogram and control relevance

The histogram is a key teaching element in the viewer. It shows how voxel intensities are distributed across Hounsfield Units in the current slice.

- `Window Width` controls how much of the HU range is displayed.
- `Window Level` controls where that displayed interval is centered.
- `Overlay Opacity` controls how strongly the segmentation mask is blended with the grayscale image.

These controls are related but not identical:

- width and level directly affect which portion of the histogram is emphasized in the image view
- overlay opacity does not modify the histogram itself, because the histogram is computed from raw HU values
- overlay opacity changes only how visible the segmentation mask is when compared against the currently windowed image

This relationship is also explained directly in the interface below the histogram panel.

## Possible next improvements

- tissue presets for lung, soft tissue, and bone
- side-by-side comparison between slices
- CSV export from the interface
- guided teaching mode with step-by-step explanations
- local upload support for new CT studies
