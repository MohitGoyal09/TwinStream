# TwinStream System Overview

## 1. Introduction
TwinStream is a Digital Twin application designed for real-time flood prediction and visualization in the Varanasi (Ganges) region. It integrates a machine learning backend with a high-fidelity 3D frontend to simulate flood scenarios and assess building risks.

## 2. System Architecture

The system follows a client-server architecture:

```mermaid
graph LR
    User[User Interaction] -->|Slider/Rainfall| Frontend[React + CesiumJS]
    Frontend -->|POST /predict| Backend[Flask API]
    Backend -->|Data Processing| Model[XGBoost Regressor]
    Model -->|Prediction| Backend
    Backend -->|JSON Response| Frontend
    Frontend -->|3D Animation| Visualization[Flood Simulation]
```

### Components
- **Frontend**: A React application using **Resium/CesiumJS** for 3D geospatial rendering.
- **Backend**: A Python Flask server hosting the **XGBoost** flood prediction model.
- **Model**: An XGBoost regressor trained on historical Water Surface Elevation (WSE) data from Varanasi.

---

## 3. Data Flow & Logic

### A. The Prediction Loop
1.  **Input**: The user selects a water level (e.g., 118m) and rainfall parameters in the frontend sidebar.
2.  **API Request**: The frontend sends a payload to the backend:
    ```json
    {
      "rainfall": [5, 10, 0, ...], 
      "current_level": 118.0
    }
    ```
3.  **Datum Alignment (Critical)**: 
    - The frontend simulation uses a vertical datum where the river bed is **~110m**.
    - The real-world training data (Varanasi) has water levels around **65-75m**.
    - The backend applies a **-45m offset** to the input level (e.g., 118m -> 73m) before feeding it to the model.
4.  **Inference**:
    - The XGBoost model uses the input level to construct a historical context.
    - It predicts the next likely water level (e.g., 73.5m).
5.  **Response**: 
    - The backend adds the **+45m offset** back to the prediction (73.5m -> 118.5m).
    - It returns the result to the frontend.

### B. Visualization Mechanism
The frontend uses **CesiumJS** to render a dynamic flood simulation:

1.  **River Volume**:
    - A 3D polygon represents the river water.
    - Its height is dynamically updated to match the `predicted_level` from the API.
    - **Animation**: The water level interpolates smoothly (over 1.5s) to the new value.

2.  **Building Risk Analysis**:
    - Each building has a computed `groundElevation` (approx. 115m).
    - The system calculates `waterAboveGround = currentWaterLevel - groundElevation`.
    - Buildings change color based on risk depth:
        - 🟢 **SAFE**: Water below ground.
        - 🟡 **AT RISK**: Water depth 0-3m.
        - 🟠 **FLOODED**: Water depth > 3m.

---

## 4. Model Details
The system currently relies on a **Pure XGBoost Model**:
- **Type**: Autoregressive Regressor.
- **Inputs**: Historical Water Levels (derived from current user input).
- **Training Data**: Historical WSE from Varanasi (2013-2024).
- **Note**: Rainfall inputs are preserved for future hydrological integrations but are currently secondary to the water level trend.

## 5. Deployment
- **Backend**: Python 3.10+, Dependencies in `backend/requirements.txt`.
- **Frontend**: Node.js/Vite, Dependencies in `frontend/package.json`.
- **Data**: GeoJSON files for Buildings, River, and Encroachments are loaded from `frontend/public/geojson/`.
