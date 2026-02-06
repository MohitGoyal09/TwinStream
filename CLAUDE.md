# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TwinStream is a real-time 3D Digital Twin of Varanasi, India for flood simulation and building risk prediction. It renders ~11,000 building footprints on a CesiumJS globe, colors them dynamically by flood risk, and accepts 7-day rainfall input to predict water levels via a Flask ML API.

## Development Commands

### Frontend (React + Vite + Tailwind v4)
```bash
cd frontend
pnpm install          # install dependencies (uses pnpm)
pnpm dev              # dev server on http://localhost:5173
pnpm build            # production build
pnpm lint             # ESLint
```

### Backend (Python Flask, managed with uv)
```bash
cd backend
uv sync               # install dependencies into .venv
uv run python app.py  # run Flask API on http://localhost:5000
```

Both servers must run simultaneously. The frontend calls `http://localhost:5000/predict` (POST) for ML predictions.

## Architecture

### Frontend (`frontend/src/`)

**App.jsx** — Slim orchestrator (~150 lines). Sets up the Resium `<Viewer>`, composes map layers and sidebar, manages water level state + ref sync, handles viewer initialization (OSM imagery, camera fly-to).

**components/**
- **MapLayers.jsx** — Three `React.memo` components that imperatively add GeoJSON data to the Cesium viewer via `useCesium()`:
  - `BuildingLayer` — Loads building footprints, applies dynamic risk colors via `CallbackProperty` reading `waterLevelRef`, sets per-building height (Commercial=20m, Residential=9m, Default=12m), computes live stats (safe/atRisk/flooded/submerged counts on 500ms interval)
  - `RiverLayer` — Renders river as a blue 3D water polygon whose height dynamically tracks `waterLevelRef`
  - `EncroachmentLayer` — Shows 100m-buffer zone with red fill + yellow outline
- **Sidebar.jsx** — Full sidebar UI: scenario presets (Normal/Heavy/Cloudburst/Dry), 7-day rainfall inputs, predict button with loading spinner, water level slider, building impact stats counter, status badge, risk legend, config info

**hooks/**
- **useGeoJSONData.js** — Fetches GeoJSON, auto-detects UTM coords (EPSG:32644), transforms to WGS84 via coordTransform.js
- **usePrediction.js** — Wraps prediction API call with loading state, error handling, fallback simulation, and animated water level transition (ease-out cubic over 1.5s)

**utils/**
- **constants.js** — Varanasi coords, water level thresholds, building heights, risk colors, scenario presets, API config
- **coordTransform.js** — proj4-based UTM Zone 44N → WGS84 transformation for all GeoJSON geometry types
- **riskHelpers.js** — Risk classification, color mapping, ground elevation derivation, animation utility

### Backend (`backend/`)
- **app.py** — Single Flask endpoint `POST /predict`. Currently uses mock prediction logic (no real model loaded). Expects `{ "rainfall": [7 floats] }`, returns `{ "predicted_level", "risk_status", "confidence" }`.
- Model files (`flood_model.h5`, `scaler_X.save`, `scaler_y.save`) are referenced but the actual TensorFlow loading code is commented out. The mock formula: `predicted_level = 112 + (avg_rainfall / 50) * 2 + random(±0.5)`.

### GeoJSON Data (`frontend/public/`)
- **buildings_all.geojson** — 11,376 building footprints (residential + commercial)
- **river.geojson** — Ganga river polygon
- **encroachments.geojson** — Buildings within 100m of river (high risk subset)

Source GeoJSON files are in UTM Zone 44N (EPSG:32644) coordinates. The app auto-detects values >1000 and transforms to WGS84 at runtime.

### Risk Logic
Building colors update in real-time via Cesium `CallbackProperty` keyed to `waterLevelRef`:
- **Green (SAFE)**: water level <= ground elevation
- **Yellow (AT RISK)**: water 0-3m above ground
- **Orange (FLOODED)**: water 3m+ above ground but below building height
- **Red (SUBMERGED)**: water above building height

Global status thresholds: SAFE <=112m, AT RISK 112-118m, FLOODED >118m.

## Key Technical Details

- Cesium is loaded globally via `vite-plugin-cesium` — accessed as `window.Cesium`, not imported
- Map layer components use `useCesium()` from resium — they must be children of `<Viewer>`
- No Cesium Ion token is used; imagery comes from OpenStreetMap tile server
- The `backend/app.py` file is UTF-16 encoded (note the BOM and wide characters when reading)
- Python 3.12 required; dependencies managed via `uv` with `pyproject.toml`
- Frontend uses pnpm (lockfile: `pnpm-lock.yaml`)
