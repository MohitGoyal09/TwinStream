# TwinStream Architecture Documentation

## System Overview
TwinStream is a **Digital Twin** flood prediction system for Varanasi, India. It integrates real-time or simulated rainfall data with a Machine Learning model to predict Ganges water levels and visualize the impact on urban infrastructure using a 3D geospatial interface.

### High-Level Data Flow
```mermaid
graph LR
    User[User Input] -->|Rainfall / Scenario| Frontend
    Frontend -->|REST API POST /predict| Backend
    Backend -->|Rainfall Data| ML_Model[XGBoost Model]
    ML_Model -->|Predicted Water Level (m)| Backend
    Backend -->|Calibration & Range Check| Backend
    Backend -->|JSON Response| Frontend
    Frontend -->|Update 3D Globe| CesiumJS
    CesiumJS -->|Dynamic Coloring| Buildings
```

---

## 1. Frontend Architecture
**Tech Stack**: React, Vite, Resium (CesiumJS for React), TailwindCSS (implied/styled components).

### Core Components
- **`App.jsx`**: Main entry point, handles layout.
- **`MapLayers.jsx`**: Manages 3D geospatial layers.
  - **`BuildingLayer`**: Renders 45,000+ buildings as extruded 3D polygons.
    - *Dynamic Styling*: Colors buildings Green/Yellow/Orange/Red based on real-time risk status.
    - *Optimization*: Uses robust property parsing and batched updates.
  - **`RiverLayer`**: Renders the Ganges river surface, elevating it dynamically based on predicted water levels.
  - **`EncroachmentLayer`**: Visualizes illegal construction zones near the river bank.
- **`Sidebar.jsx`**: Main control panel.
  - **Scenarios**: Quick presets (Normal, Heavy, Cloudburst) with calibrated rainfall.
  - **Slider control**: Manual water level adjustment with visual Warning/Danger markers.
  - **Real-time Stats**: Counts of Safe vs. At-Risk buildings.
  - **Notifications**: Toast alerts crossing critical thresholds.

### Logic & Utilities
- **`usePrediction.js`**: Custom hook for fetching predictions. Contains a **Simulated Fallback** engine using a square-root law (`Level = Base + 1.2 * sqrt(Rain)`) to provide instant feedback if the backend is unreachable.
- **`riskHelpers.js`**: Centralized logic for determining building risk status (Safe/At Risk/Flooded/Submerged).
- **`constants.js`**: source of truth for Hydrology (Varanasi coordinates, Riverbed elevation: 58m, Danger Level: 71.262m).

---

## 2. Backend Architecture
**Tech Stack**: Python, Flask, Pandas, NumPy, XGBoost, Joblib.

### Services & API
- **`app.py`**: Flask application entry point.
- **`routes/predict.py`**: Validates input (7-day rainfall array) and delegates to service.
- **`services/prediction_service.py`**: Singleton service that orchestrates the model ensemble.
  - Currently loads `XGBoostModel` as the primary active model (100% weight).

### Machine Learning Pipeline (`models/`)
- **`xgboost_model.py`**: Wrapper for the trained XGBoost artifact (`xgboost_model.pkl`).
  - **Feature Engineering**: Converts raw 7-day rainfall into complex features:
    - *Lags*: 1-day, 2-day lags.
    - *Rolling Averages*: 7-day, 30-day, 90-day trends.
    - *Hydrology*: Derived Discharge ($m^3/s$) and Runoff using catchment area parameters.
    - *Seasonality*: Month and Season flags.
  - **Calibration Layer**: explicit post-processing to ensure predictions match factual observer ranges:
    - **Dry**: < 59m
    - **Normal**: 59m - 66m
    - **Heavy**: 66m - 70.2m
    - **Extreme**: 71.3m - 73.9m
  - *Note*: Capable of predicting extreme events up to **50m above riverbed** (108m absolute) if inputs force it.

---

## 3. Key Hydrological Parameters (Varanasi)
The system is strictly calibrated to the following geodetic levels:

| Parameter | Value (Absolute Elevation) | Description |
|-----------|---------------------------:|-------------|
| **River Bed** | **58.0 m** | Base elevation of the Ganges at Varanasi. |
| **Normal Level** | **~62.0 m** | Typical non-monsoon water level. |
| **Warning Level** | **70.262 m** | Official warning threshold. |
| **Danger Level** | **71.262 m** | Official CWC danger mark. |
| **Max Simulation** | **100.0 m** | Upper bound for extreme scenario testing. |

---

## 4. Deployment Checklists
### Frontend
- [x] Cesium Token configured in `.env`.
- [x] GeoJSON assets (`buildings_final.geojson`, etc.) placed in `public/`.
- [x] Slider markers and precise levels configured.

### Backend
- [x] `xgboost_model.pkl` present in backend root.
- [x] Python dependencies (`scikit-learn`, `xgboost`, `pandas`, `flask`) installed.
- [x] Port 5000 exposed for API.
