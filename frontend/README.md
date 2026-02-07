# TwinStream - Flood Prediction & Visualization System

TwinStream is a React-based 3D visualization platform designed to simulate and predict flood risks in urban environments. It leverages **CesiumJS** to render a digital twin of the city (specifically configured for Varanasi, India) and provides real-time visual feedback on building flood impact based on water levels.

## 🚀 Key Features

*   **3D City Visualization**: Renders thousands of buildings, river bodies, and encroachments in 3D using CesiumJS.
*   **Dynamic Flood Simulation**: Interactive water level slider allows users to simulate rising water levels (110m - 130m).
*   **Real-time Risk Assessment**: Buildings change color dynamically based on flood severity:
    *   🟢 **Safe**: Above water level.
    *   🟡 **At Risk**: Water at ground level.
    *   🟠 **Flooded**: Water entering the ground floor (0-3m).
    *   🔴 **Submerged**: Water above 3m or covering the building.
*   **Automatic Coordinate Transformation**: Seamlessly handles GeoJSON data conversion from UTM Zone 44N (EPSG:32644) to WGS84 (EPSG:4326) for accurate mapping.
*   **3D Extrusion**: Buildings are extruded to realistic heights based on their category (Residential vs Commercial).
*   **Detailed Information**: Click on any building to see its height, ground elevation, and current risk status.

## 🛠️ Tech Stack

*   **Frontend**: React 19, Vite
*   **Map Engine**: CesiumJS (via `resium` and `vite-plugin-cesium`)
*   **Styling**: TailwindCSS
*   **Data Handling**: GeoJSON, proj4 (for coordinate projection)

## 📦 Installation & Setup

1.  **Clone the repository**
    ```bash
    git clone <repository-url>
    cd TwinStream/frontend
    ```

2.  **Install dependencies**
    ```bash
    pnpm install
    # or
    npm install
    ```

3.  **Run the development server**
    ```bash
    pnpm dev
    # or
    npm run dev
    ```

4.  **Open in Browser**
    Navigate to `http://localhost:5173` to view the application.

## 📂 Project Structure

*   `src/App.jsx`: Main application logic, Cesium viewer setup, and UI orchestration.
*   `src/components/MapLayers.jsx`: Handles the rendering of 3D layers (Buildings, River, Encroachments) and dynamic styling logic.
*   `src/hooks/useGeoJSONData.js`: Custom hook for fetching and transforming GeoJSON data.
*   `src/utils/coordTransform.js`: Utility to convert UTM coordinates to WGS84.
*   `src/utils/constants.js`: Configuration for city coordinates, risk thresholds, and colors.

## 🌍 Data Sources

The application visualizes data from:
*   **Buildings**: `buildings_all.geojson`
*   **River**: `river.geojson`
*   **Encroachments**: `encroachments.geojson`

## 🤝 Contributing

Contributions are welcome! Please fork the repository and submit a pull request with your improvements.

## 📄 License

This project is licensed under the MIT License.
