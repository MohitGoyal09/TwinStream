#!/usr/bin/env python3
"""
Flood Prediction Model for Varanasi (Ganga Basin)
=================================================
Compares Random Forest, XGBoost, and LSTM for Water Level Prediction.

Usage:
    1. Place data_Varanasi.xlsx in data/ folder
    2. Run: python flood_prediction.py
"""

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from datetime import datetime
import joblib
import os
import warnings
from typing import Tuple, Dict, List

# Models
from sklearn.ensemble import RandomForestRegressor
from sklearn.neural_network import MLPRegressor
import xgboost as xgb
from tensorflow.keras.models import Sequential, load_model as keras_load_model
from tensorflow.keras.layers import LSTM, Dense, Dropout
from tensorflow.keras.callbacks import EarlyStopping

# Metrics & Preprocessing
from sklearn.preprocessing import MinMaxScaler
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score

warnings.filterwarnings('ignore')
np.random.seed(42)
sns.set_style("whitegrid")

# =============================================================================
# CONFIGURATION
# =============================================================================

class Config:
    DATA_PATH = "data/data_Varanasi.xlsx"
    MODEL_SAVE_DIR = "models"
    OUTPUT_PATH = "output/"
    FLOOD_PERCENTILE = 0.90
    TEST_YEAR = 2025
    
    # Feature Engineering Params
    LAG_PERIODS = [1, 2, 3, 6, 12, 24, 48, 72, 168]
    ROLLING_WINDOWS = [6, 12, 24, 48, 168]
    
    # Model Hyperparameters
    RANDOM_FOREST_PARAMS = {
        'n_estimators': 200,
        'max_depth': 15,
        'min_samples_split': 5,
        'min_samples_leaf': 2,
        'random_state': 42,
        'n_jobs': -1,
        'verbose': 0
    }
    
    XGBOOST_PARAMS = {
        'n_estimators': 200,
        'learning_rate': 0.05,
        'max_depth': 7,
        'subsample': 0.8,
        'colsample_bytree': 0.8,
        'n_jobs': -1,
        'random_state': 42,
        'objective': 'reg:squarederror'
    }

    LSTM_PARAMS = {
        'units': 64,
        'dropout': 0.2,
        'batch_size': 32,
        'epochs': 30,         # Increased slightly
        'patience': 5
    }

# =============================================================================
# DATA LOADING & PREPROCESSING
# =============================================================================

def load_data(filepath: str) -> pd.DataFrame:
    print(f"\n📥 Loading data from: {filepath}")
    if not os.path.exists(filepath):
        # Fallback for CSV if Excel not found (common issue)
        csv_path = filepath.replace('.xlsx', '.csv')
        if os.path.exists(csv_path):
            print(f"   ⚠️ Excel not found, trying CSV: {csv_path}")
            df = pd.read_csv(csv_path)
        else:
            raise FileNotFoundError(f"File not found: {filepath}")
    else:
        df = pd.read_excel(filepath)
    
    required_cols = ['time', 'WSE']
    if not all(col in df.columns for col in required_cols):
        raise ValueError(f"Missing columns. Found: {df.columns}")
    
    df['time'] = pd.to_datetime(df['time'])
    df = df.sort_values('time').reset_index(drop=True)
    df = df.dropna(subset=['WSE'])
    
    print(f"   ✓ Loaded {len(df)} records ({df['time'].min()} to {df['time'].max()})")
    return df

def engineer_features(df: pd.DataFrame, config: Config) -> Tuple[pd.DataFrame, float]:
    print("\n🔧 Engineering features...")
    df = df.copy()
    
    # Temporal
    df['year'] = df['time'].dt.year
    df['month'] = df['time'].dt.month
    df['dayofyear'] = df['time'].dt.dayofyear
    df['hour'] = df['time'].dt.hour
    
    # Cyclical
    for col, max_val in [('month', 12), ('dayofyear', 365), ('hour', 24)]:
        df[f'{col}_sin'] = np.sin(2 * np.pi * df[col] / max_val)
        df[f'{col}_cos'] = np.cos(2 * np.pi * df[col] / max_val)
    
    # Lags
    for lag in config.LAG_PERIODS:
        df[f'wse_lag_{lag}'] = df['WSE'].shift(lag)
    
    # Rolling Stats
    for window in config.ROLLING_WINDOWS:
        roll = df['WSE'].shift(1).rolling(window=window, min_periods=1)
        df[f'roll_mean_{window}'] = roll.mean()
        df[f'roll_std_{window}'] = roll.std()
        df[f'roll_max_{window}'] = roll.max()
        df[f'roll_min_{window}'] = roll.min()
    
    # Differencing
    df['diff_1'] = df['WSE'].diff(1)
    df['diff_24'] = df['WSE'].diff(24)
    
    # Target Threshold
    flood_threshold = df['WSE'].quantile(config.FLOOD_PERCENTILE)
    
    # Clean NaN created by lags
    df = df.dropna()
    print(f"   ✓ Final shape: {df.shape}")
    
    return df, flood_threshold

def prepare_data(df: pd.DataFrame, config: Config):
    print(f"\n✂️  Splitting data (Test Year: {config.TEST_YEAR})...")
    
    # Select only numeric columns for features, excluding target and split keys and junk
    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    exclude_cols = ['WSE', 'year', 'is_flood', 'Unnamed: 0', 'code']
    feature_cols = [c for c in numeric_cols if c not in exclude_cols]
    
    print(f"   • Features selected: {feature_cols}")
    
    train_df = df[df['year'] < config.TEST_YEAR]
    test_df = df[df['year'] == config.TEST_YEAR]
    
    X_train = train_df[feature_cols]
    y_train = train_df['WSE']
    X_test = test_df[feature_cols]
    y_test = test_df['WSE']
    
    # Scaling (Important for LSTM)
    scaler_x = MinMaxScaler()
    X_train_scaled = scaler_x.fit_transform(X_train)
    X_test_scaled = scaler_x.transform(X_test)
    
    print(f"   Train: {len(X_train)} | Test: {len(X_test)}")
    return X_train_scaled, X_test_scaled, y_train, y_test, feature_cols, scaler_x, test_df

# =============================================================================
# MODEL TRAINING & EVALUATION
# =============================================================================

def train_and_evaluate(X_train, y_train, X_test, y_test, config: Config):
    print("\n🤖 Training Models...")
    print("="*60)
    
    results = {}
    
    # 1. Random Forest
    # ----------------
    print("\n🌲 Random Forest...")
    rf = RandomForestRegressor(**config.RANDOM_FOREST_PARAMS)
    rf.fit(X_train, y_train)
    pred_rf = rf.predict(X_test)
    results['Random Forest'] = {'model': rf, 'pred': pred_rf, 'type': 'sklearn'}
    
    # 2. XGBoost
    # ----------
    print("\n🚀 XGBoost...")
    xg = xgb.XGBRegressor(**config.XGBOOST_PARAMS)
    xg.fit(X_train, y_train)
    pred_xgb = xg.predict(X_test)
    results['XGBoost'] = {'model': xg, 'pred': pred_xgb, 'type': 'sklearn'}
    
    # 3. LSTM
    # -------
    print("\n🧠 LSTM (Neural Network)...")
    # Reshape for LSTM: [samples, time_steps, features]
    X_train_lstm = X_train.reshape((X_train.shape[0], 1, X_train.shape[1]))
    X_test_lstm = X_test.reshape((X_test.shape[0], 1, X_test.shape[1]))
    
    model = Sequential([
        LSTM(config.LSTM_PARAMS['units'], input_shape=(1, X_train.shape[1]), return_sequences=False),
        Dropout(config.LSTM_PARAMS['dropout']),
        Dense(32, activation='relu'),
        Dense(1)
    ])
    model.compile(optimizer='adam', loss='mse')
    
    early_stop = EarlyStopping(monitor='loss', patience=config.LSTM_PARAMS['patience'])
    history = model.fit(X_train_lstm, y_train, 
              epochs=config.LSTM_PARAMS['epochs'], 
              batch_size=config.LSTM_PARAMS['batch_size'], 
              callbacks=[early_stop], verbose=0)
    
    pred_lstm = model.predict(X_test_lstm).flatten()
    results['LSTM'] = {'model': model, 'pred': pred_lstm, 'type': 'keras'}
    
    # Compare Metrics
    # ---------------
    print("\n📊 Model Comparison:")
    print(f"{'Model':<15} {'RMSE':<10} {'MAE':<10} {'R2':<10}")
    print("-" * 45)
    
    best_model_name = None
    best_rmse = float('inf')
    
    for name, res in results.items():
        rmse = np.sqrt(mean_squared_error(y_test, res['pred']))
        mae = mean_absolute_error(y_test, res['pred'])
        r2 = r2_score(y_test, res['pred'])
        
        results[name]['metrics'] = {'rmse': rmse, 'mae': mae, 'r2': r2}
        print(f"{name:<15} {rmse:<10.3f} {mae:<10.3f} {r2:<10.3f}")
        
        if rmse < best_rmse:
            best_rmse = rmse
            best_model_name = name
            
        # Save individual model to output folder
        print(f"   💾 Saving {name} to output/...")
        model_save_path = os.path.join(config.OUTPUT_PATH, f"{name.replace(' ', '_').lower()}.pkl")
        
        individual_artifact = {
             'model_type': res['type'],
             'metrics': res['metrics'],
             'created_at': datetime.now().isoformat()
        }
        
        if res['type'] == 'keras':
             h5_individual = os.path.join(config.OUTPUT_PATH, f"{name.lower()}.h5")
             res['model'].save(h5_individual)
             individual_artifact['model_path'] = os.path.basename(h5_individual)
             individual_artifact['model_bin'] = None
        else:
             individual_artifact['model_bin'] = res['model']
             
        joblib.dump(individual_artifact, os.path.join(config.OUTPUT_PATH, f"{name.replace(' ', '_').lower()}.pkl"))

            
    print(f"\n🏆 Best Model: {best_model_name} (RMSE: {best_rmse:.3f})")
    
    # Return both results dictionary and the NAME of the best model
    return results, best_model_name


# =============================================================================
# VISUALIZATION & SAVING
# =============================================================================

def plot_all_results(test_df, y_test, results, output_path):
    print("\n📈 Generating comparison plots...")
    os.makedirs(output_path, exist_ok=True)
    
    # Take a sample window for clear visualization
    sample = 150
    time_sample = test_df['time'][-sample:]
    y_sample = y_test[-sample:]
    
    plt.figure(figsize=(15, 8))
    plt.plot(time_sample, y_sample, 'black', linewidth=2, label='Actual Water Level', alpha=0.7)
    
    colors = {'Random Forest': 'green', 'XGBoost': 'blue', 'LSTM': 'red'}
    
    for name, res in results.items():
        pred_sample = res['pred'][-sample:]
        rmse = res['metrics']['rmse']
        plt.plot(time_sample, pred_sample, label=f'{name} (RMSE={rmse:.2f})', 
                 color=colors.get(name, 'orange'), linestyle='--')
        
    plt.title("Model Comparison: 72h Water Level Prediction", fontsize=16)
    plt.xlabel("Date")
    plt.ylabel("Water Level (m)")
    plt.legend()
    plt.grid(True, alpha=0.3)
    
    save_file = os.path.join(output_path, "model_comparison.png")
    plt.savefig(save_file)
    print(f"   ✓ Saved plot to {save_file}")
    # plt.show() # Uncomment if running locally with UI

def save_best_model(results, best_name, scaler, feature_names, threshold, config):
    print(f"\n💾 Saving Best Model ({best_name})...")
    os.makedirs(config.MODEL_SAVE_DIR, exist_ok=True)
    
    best_data = results[best_name]
    model = best_data['model']
    
    # Base dict for joblib (excluding the heavy model object for Keras)
    artifact = {
        'model_type': best_data['type'],
        'scaler': scaler,
        'feature_names': feature_names,
        'flood_threshold': threshold,
        'created_at': datetime.now().isoformat()
    }
    
    base_file_name = "best_flood_model.pkl"
    file_path = os.path.join(config.MODEL_SAVE_DIR, base_file_name)
    
    if best_data['type'] == 'keras':
        # Save Keras structure separately
        h5_path = os.path.join(config.MODEL_SAVE_DIR, "best_flood_model.h5")
        model.save(h5_path)
        artifact['model_path'] = "best_flood_model.h5"  # Relative path
        artifact['model_bin'] = None
    else:
        # Save Scikit-Learn model directly
        artifact['model_bin'] = model
        artifact['model_path'] = None
        
    joblib.dump(artifact, file_path)
    print(f"   ✓ Saved artifacts to {file_path}")

# =============================================================================
# MAIN
# =============================================================================

def main():
    config = Config()
    
    # 1. Pipeline
    try:
        df = load_data(config.DATA_PATH)
    except FileNotFoundError as e:
        print(f"❌ Error: {e}")
        return

    df_feat, threshold = engineer_features(df, config)
    X_train, X_test, y_train, y_test, feats, scaler, test_df = prepare_data(df_feat, config)
    
    # 2. Train & Compare
    results, best_name = train_and_evaluate(X_train, y_train, X_test, y_test, config)
    
    # 3. Visualize
    plot_all_results(test_df, y_test, results, config.OUTPUT_PATH)
    
    # 4. Save
    save_best_model(results, best_name, scaler, feats, threshold, config)
    
    print("\n✅ Done! Check the 'output' folder for graphs.")

if __name__ == "__main__":
    main()