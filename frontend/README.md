# TwinStream Frontend 🌊

![Status](https://img.shields.io/badge/status-active-success.svg)
![License](https://img.shields.io/badge/license-MIT-blue.svg)
![React](https://img.shields.io/badge/react-%2320232a.svg?style=flat&logo=react&logoColor=%2361DAFB)
![Cesium](https://img.shields.io/badge/cesium-3D-orange)

A high-fidelity **Digital Twin** interface for the TwinStream Flood Prediction System. This application renders a real-time 3D simulation of the Ganges river in Varanasi, visualizing flood scenarios and building risks based on AI model predictions.

---



## 🚀 Features

- **3D Geospatial Visualization**:
  - Full-scale 3D rendering of Varanasi using **CesiumJS**.
  - Dynamic river water volume that rises and recedes in real-time.
  - Interactive camera controls (Zoom, Pan, Tilt).

- **Real-Time Flood Simulation**:
  - **Dynamic Water Level**: Slider-controlled simulation from **110m (River Bed)** to **130m (Max Flood)**.
  - **Color-Coded Risk Analysis**:
    - 🟢 **Safe**: Building above water.
    - 🟡 **At Risk**: Water at foundation (0-3m).
    - 🟠 **Flooded**: Water breaching ground floor (>3m).
    - 🔴 **Submerged**: Structure completely underwater.
  - **Live Counters**: Real-time stats on total buildings affected.

- **AI Integration**:
  - Connects to the TwinStream Backend API to get **XGBoost** predictions.
  - Sends user scenarios (Rainfall history + Current Water Level).
  - Animates the predicted outcome smoothly over time.

---

## 🛠 Tech Stack

- **Core**: [React 18](https://reactjs.org/) + [Vite](https://vitejs.dev/)
- **3D Engine**: [CesiumJS](https://cesium.com/platform/cesiumjs/) / [Resium](https://resium.darwineducation.com/)
- **State Management**: React Hooks (`usePrediction`, `useGeoJSONData`)
- **Styling**: RAW CSS modules for high performance (no heavy UI framework overhead).
- **HTTP Client**: Axios

---

## 📂 Project Structure

```bash
frontend/
├── public/
│   ├── geojson/           # Map Data (Buildings.json, River.json)
│   └── cesium/            # Cesium Static Assets
├── src/
│   ├── components/
│   │   ├── MapLayers.jsx  # 3D Logic (River & Building Rendering)
│   │   └── Sidebar.jsx    # UI Controls (Slider, Stats, Inputs)
│   ├── hooks/             # Custom Hooks (API, Data Loading)
│   ├── utils/             # Constants & Helpers
│   └── App.jsx            # Main Layout
├── index.html
└── package.json
```

---

## ⚡ Getting Started

### Prerequisites
- Node.js (v16+)
- npm or yarn

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/YourRepo/TwinStream.git
   cd TwinStream/frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the Development Server**
   ```bash
   npm run dev
   ```
   The app will open at `http://localhost:5173`.

---

## 🔧 Configuration

### Environment Variables
You can configure the backend connection in `src/utils/constants.js`:

```javascript
export const API_URL = 'http://localhost:5000'; // Backend Address
export const PREDICT_TIMEOUT = 5000;            // API Timeout (ms)
```

### GeoJSON Data
Place your layout files in `public/geojson/`:
- `Varanasi_Buildings.geojson`: Polygon features with `CATEGORY` property.
- `Ganges_River.geojson`: Polygon features for the water body.

---

## 🤝 Connectivity
This frontend requires the **TwinStream Backend** to be running on port 5000 for prediction features. If the backend is offline, the app will simulate predictions locally (fallback mode).
