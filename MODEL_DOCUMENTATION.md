# Flood Prediction Model Documentation

## Overview
The TwinStream flood prediction system utilizes an ensemble approach, with the primary model being an **XGBoost Regressor**. This model is designed to predict water levels of the Ganges river in Varanasi based on historical water surface elevation (WSE) data.

## XGBoost Model Architecture

### 1. Data Source & Preparation
- **Location**: Varanasi, India (Ganges River).
- **Data Range**: Historical water levels typically ranging from **60.0m to 80.0m**.
- **Target Variable**: Water Surface Elevation (WSE) at time `t`.
- **Input Features**: 40 distinct features derived from historical WSE data.

### 2. Feature Engineering
The model transforms raw time-series data into a supervised learning problem using a window-based approach. Key features include:

#### A. Lag Features (Autoregression)
Capture direct temporal dependencies at specific past intervals:
- `wse_lag_1`, `..._2`, `..._3` (Recent hours)
- `wse_lag_6`, `..._12`, `..._24` (Daily cycle)
- `wse_lag_48`, `..._72`, `..._168` (Multi-day/Weekly trends)

#### B. Rolling Statistics
Capture trends and volatility over moving windows (6h, 12h, 24h, 48h, 168h):
- **Mean**: Smooth trend line.
- **Std Dev**: Volatility/change rate.
- **Min/Max**: Extremes within the window.

#### C. Temporal Features (Cyclical Encoding)
Capture seasonality and daily cycles using sine/cosine transformations:
- `hour_sin`, `hour_cos`: Daily cycle (morning/evening effects).
- `dayofyear_sin`, `dayofyear_cos`: Annual seasonality (monsoon timing).
- `month_sin`, `month_cos`: Monthly patterns.

#### D. Differencing
Capture velocity of water level change:
- `diff_1`: Hourly rate of change.
- `diff_24`: Daily rate of change.

### 3. Model Performance
- **Algorithm**: XGBoost (Extreme Gradient Boosting).
- **Metric**: Root Mean Squared Error (RMSE).
- **Score (Test Set)**: **~0.091 meters**.
  - *This indicates extremely high accuracy, predicting water levels within ~9cm on average.*
- **Training**: Optimized with early stopping to prevent overfitting.

## Integration & Inference

### Backend API
The model is served via a Flask API at `/predict`. It runs within a robust `PredictionService` that handles:
1.  **Input Validation**: Checks for valid numerical inputs.
2.  **Data Adaptation**: 
    - Accepts **Full History** (`historical_wse` list > 20 points) for maximum accuracy.
    - Accepts **Rainfall/Current Level** (legacy) usage by synthesizing a history based on the current water level (assuming steady state) if specific history is missing.
3.  **Ensemble**: Currently configured to rely **100% on XGBoost** due to its superior performance over mock/physics models.

### Usage
- **Endpoint**: `POST /predict`
- **Payload**:
  ```json
  {
    "rainfall": [0, 0, 0, 0, 0, 0, 0],   // Optional
    "current_level": 62.5,               // Required for context
    "historical_wse": [62.4, 62.5, ...]  // Optional (Best accuracy)
  }
  ```
- **Response**:
  ```json
  {
    "predicted_level": 62.58,
    "risk_status": "SAFE",
    "confidence": 0.85
  }
  ```

## Maintenance
- **Retraining**: Run `flood_prediction/flood_prediction.py` with updated `data/data_Varanasi.xlsx`.
- **Artifacts**: Saved to `backend/models/saved/xgboost_flood_model.pkl`.
