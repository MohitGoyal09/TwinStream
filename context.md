# PROJECT CONTEXT: TwinStream (Digital Twin for Flood Prediction)

## 1. Project Overview
A real-time 3D Digital Twin of Varanasi, India, used to simulate flood scenarios and predict building risk using Machine Learning.

## 2. Tech Stack
- **Frontend:** React.js, Resium (React wrapper for CesiumJS), Axios.
- **Backend:** Python Flask (API).
- **ML:** TensorFlow/Keras (LSTM Model), Scikit-Learn (Scaling).
- **Data:** GeoJSON vectors, Cesium Ion Terrain.

## 3. Key Assets & Data (CRITICAL)
- **Cesium Terrain Asset ID:** `4417636` (Already processed and uploaded).
- **GeoJSON Files** (Located in `frontend/public/`):
  1. `river.geojson`: Polygon defining the Ganga river water surface.
  2. `buildings_all.geojson`: 11,376 building footprints (Residential + Commercial).
  3. `encroachments.geojson`: Subset of buildings within 100m of the river (High Risk).

## 4. Application Logic
- **Water Level:** Controlled by a slider (Range: 110m to 130m). Default: 115m.
- **Risk Logic:**
  - If `WaterLevel > GroundHeight + 8m`: Status = FLOODED (Red).
  - If `WaterLevel > GroundHeight + 2m`: Status = AT RISK (Orange).
  - Else: Status = SAFE (Green).
- **ML Integration:**
  - User inputs "Rainfall (mm)".
  - Backend loads `flood_model.h5`.
  - API returns predicted `WaterLevel`.
  - Frontend updates the 3D visualization automatically.

## 5. File Structure
TwinStream/
├── backend/
│   ├── app.py (Flask API)
│   ├── flood_model.h5 (Trained Model)
│   ├── scaler_X.save (Input Scaler)
│   └── scaler_y.save (Output Scaler)
├── frontend/
│   ├── public/
│   │   ├── river.geojson
│   │   ├── buildings_all.geojson
│   │   └── encroachments.geojson
│   ├── src/
│   │   ├── App.js (Main Logic)
│   │   └── components/ (UI Overlays)
│   └── package.json