#!/usr/bin/env python3
"""
Flood Prediction Model for Varanasi (Ganga Basin)
=================================================
Complete training and prediction pipeline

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
from typing import Tuple, Dict, List, Optional

from sklearn.ensemble import RandomForestRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.metrics import mean_squared_error, mean_absolute_error, r2_score

warnings.filterwarnings('ignore')
np.random.seed(42)
sns.set_style("whitegrid")

# =============================================================================
# CONFIGURATION
# =============================================================================

class Config:
    DATA_PATH = "data/data_Varanasi.xlsx"
    MODEL_SAVE_PATH = "models/flood_prediction_model.pkl"
    OUTPUT_PATH = "output/"
    FLOOD_PERCENTILE = 0.90
    TEST_YEAR = 2025
    LAG_PERIODS = [1, 2, 3, 6, 12, 24, 48, 72, 168]
    ROLLING_WINDOWS = [6, 12, 24, 48, 168]
    
    RANDOM_FOREST_PARAMS = {
        'n_estimators': 200,
        'max_depth': 15,
        'min_samples_split': 5,
        'min_samples_leaf': 2,
        'random_state': 42,
        'n_jobs': -1,
        'verbose': 0
    }
    
    MLP_PARAMS = {
        'hidden_layer_sizes': (128, 64, 32),
        'activation': 'relu',
        'solver': 'adam',
        'alpha': 0.001,
        'batch_size': 256,
        'learning_rate': 'adaptive',
        'max_iter': 500,
        'early_stopping': True,
        'validation_fraction': 0.1,
        'n_iter_no_change': 20,
        'random_state': 42
    }

# =============================================================================
# DATA LOADING
# =============================================================================

def load_data(filepath: str) -> pd.DataFrame:
    print(f"\n📥 Loading data from: {filepath}")
    
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"File not found: {filepath}\nPlease place data_Varanasi.xlsx in the data/ folder")
    
    df = pd.read_excel(filepath)
    print(f"   ✓ Loaded {len(df)} records")
    print(f"   ✓ Columns: {list(df.columns)}")
    
    required_cols = ['time', 'WSE']
    missing_cols = [col for col in required_cols if col not in df.columns]
    if missing_cols:
        raise ValueError(f"Missing required columns: {missing_cols}")
    
    df['time'] = pd.to_datetime(df['time'])
    df = df.sort_values('time').reset_index(drop=True)
    
    if df.isnull().sum().sum() > 0:
        print(f"   ⚠️  Found {df.isnull().sum().sum()} missing values, removing...")
        df = df.dropna()
    
    print(f"   ✓ Date range: {df['time'].min()} to {df['time'].max()}")
    print(f"   ✓ WSE range: {df['WSE'].min():.2f} to {df['WSE'].max():.2f} m")
    
    return df

# =============================================================================
# FEATURE ENGINEERING
# =============================================================================

def engineer_features(df: pd.DataFrame, config: Config) -> Tuple[pd.DataFrame, float]:
    print("\n🔧 Engineering features...")
    df = df.copy()
    
    # Temporal features
    print("   • Creating temporal features...")
    df['year'] = df['time'].dt.year
    df['month'] = df['time'].dt.month
    df['day'] = df['time'].dt.day
    df['dayofyear'] = df['time'].dt.dayofyear
    df['hour'] = df['time'].dt.hour
    df['weekofyear'] = df['time'].dt.isocalendar().week
    
    # Cyclical encoding
    df['month_sin'] = np.sin(2 * np.pi * df['month'] / 12)
    df['month_cos'] = np.cos(2 * np.pi * df['month'] / 12)
    df['dayofyear_sin'] = np.sin(2 * np.pi * df['dayofyear'] / 365)
    df['dayofyear_cos'] = np.cos(2 * np.pi * df['dayofyear'] / 365)
    df['hour_sin'] = np.sin(2 * np.pi * df['hour'] / 24)
    df['hour_cos'] = np.cos(2 * np.pi * df['hour'] / 24)
    
    # Lag features
    print(f"   • Creating {len(config.LAG_PERIODS)} lag features...")
    for lag in config.LAG_PERIODS:
        df[f'wse_lag_{lag}'] = df['WSE'].shift(lag)
    
    # Rolling statistics
    print(f"   • Creating rolling statistics ({len(config.ROLLING_WINDOWS)} windows)...")
    for window in config.ROLLING_WINDOWS:
        df[f'wse_roll_mean_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).mean()
        df[f'wse_roll_std_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).std()
        df[f'wse_roll_min_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).min()
        df[f'wse_roll_max_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).max()
        df[f'wse_roll_range_{window}'] = df[f'wse_roll_max_{window}'] - df[f'wse_roll_min_{window}']
    
    # Rate of change
    print("   • Creating rate of change features...")
    df['wse_diff_1'] = df['WSE'].diff(1)
    df['wse_diff_6'] = df['WSE'].diff(6)
    df['wse_diff_24'] = df['WSE'].diff(24)
    df['wse_pct_change_1'] = df['WSE'].pct_change(1)
    df['wse_acceleration'] = df['wse_diff_1'].diff(1)
    
    # Flood threshold
    flood_threshold = df['WSE'].quantile(config.FLOOD_PERCENTILE)
    df['is_flood'] = (df['WSE'] > flood_threshold).astype(int)
    df['days_since_flood'] = df.groupby((df['is_flood'] == 1).cumsum()).cumcount()
    
    # Seasonal indicators
    df['is_monsoon'] = df['month'].isin([7, 8, 9]).astype(int)
    df['is_pre_monsoon'] = df['month'].isin([5, 6]).astype(int)
    df['is_post_monsoon'] = df['month'].isin([10, 11]).astype(int)
    
    # Trend
    df['wse_trend_24'] = df['WSE'].shift(1).rolling(24, min_periods=1).apply(
        lambda x: np.polyfit(range(len(x)), x, 1)[0] if len(x) > 1 else 0, raw=True)
    
    initial_rows = len(df)
    df = df.dropna()
    final_rows = len(df)
    
    print(f"   ✓ Features created: {df.shape[1]} columns")
    print(f"   ✓ Rows after cleaning: {final_rows} (removed {initial_rows - final_rows} rows with NaN)")
    print(f"   🌊 Flood threshold (90th percentile): {flood_threshold:.2f} m")
    print(f"   ⚠️  Flood events in data: {df['is_flood'].sum()} ({df['is_flood'].mean()*100:.1f}%)")
    
    return df, flood_threshold

def get_feature_names(df: pd.DataFrame) -> List[str]:
    exclude_cols = ['Unnamed: 0', 'code', 'time', 'name', 'WSE', 'is_flood', 'year']
    return [col for col in df.columns if col not in exclude_cols]

# =============================================================================
# TRAIN/TEST SPLIT
# =============================================================================

def prepare_train_test_data(df: pd.DataFrame, feature_names: List[str], 
                           test_year: int) -> Tuple:
    print(f"\n✂️  Splitting data (Train: <= {test_year-1}, Test: {test_year})...")
    
    train_data = df[df['year'] <= test_year - 1].copy()
    test_data = df[df['year'] == test_year].copy()
    
    X_train = train_data[feature_names]
    y_train = train_data['WSE']
    X_test = test_data[feature_names]
    y_test = test_data['WSE']
    
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)
    
    print(f"   Training: {len(X_train)} records ({X_train.index[0].year if hasattr(X_train.index[0], 'year') else 'N/A'}-{X_train.index[-1].year if hasattr(X_train.index[-1], 'year') else 'N/A'})")
    print(f"   Testing:  {len(X_test)} records ({test_year})")
    
    return X_train_scaled, X_test_scaled, y_train, y_test, scaler, train_data, test_data

# =============================================================================
# MODEL TRAINING
# =============================================================================

def train_models(X_train, y_train, X_test, y_test, config: Config) -> Dict:
    print("\n🤖 Training models...")
    print("=" * 60)
    
    models = {
        'Random Forest': RandomForestRegressor(**config.RANDOM_FOREST_PARAMS),
        'MLP Neural Network': MLPRegressor(**config.MLP_PARAMS)
    }
    
    results = {}
    
    for name, model in models.items():
        print(f"\n🌲 Training {name}...")
        
        import time
        start_time = time.time()
        model.fit(X_train, y_train)
        train_time = time.time() - start_time
        
        y_pred = model.predict(X_test)
        
        rmse = np.sqrt(mean_squared_error(y_test, y_pred))
        mae = mean_absolute_error(y_test, y_pred)
        r2 = r2_score(y_test, y_pred)
        
        baseline_rmse = np.sqrt(mean_squared_error(y_test, X_test[:, 0]))
        
        results[name] = {
            'model': model,
            'predictions': y_pred,
            'rmse': rmse,
            'mae': mae,
            'r2': r2,
            'train_time': train_time,
            'vs_baseline': baseline_rmse / rmse
        }
        
        print(f"   RMSE: {rmse:.4f} m")
        print(f"   MAE:  {mae:.4f} m")
        print(f"   R²:   {r2:.4f}")
        print(f"   Time: {train_time:.2f}s")
        print(f"   vs Baseline: {results[name]['vs_baseline']:.1f}x better")
    
    return results

def select_best_model(results: Dict) -> Tuple[str, object]:
    best_name = min(results.keys(), key=lambda x: results[x]['rmse'])
    print(f"\n🏆 BEST MODEL: {best_name}")
    print(f"   RMSE: {results[best_name]['rmse']:.4f} m")
    return best_name, results[best_name]['model']

# =============================================================================
# VISUALIZATION
# =============================================================================

def plot_results(test_data, y_test, predictions, model_name, feature_names, 
                 model, output_path):
    print("\n📊 Creating visualizations...")
    
    os.makedirs(output_path, exist_ok=True)
    
    fig, axes = plt.subplots(2, 2, figsize=(16, 12))
    
    # Plot 1: Actual vs Predicted
    ax1 = axes[0, 0]
    ax1.scatter(y_test, predictions, alpha=0.5, s=20, edgecolors='none')
    ax1.plot([y_test.min(), y_test.max()], [y_test.min(), y_test.max()], 
             'r--', lw=2, label='Perfect Prediction')
    ax1.set_xlabel('Actual WSE (m)', fontsize=12)
    ax1.set_ylabel('Predicted WSE (m)', fontsize=12)
    ax1.set_title(f'Actual vs Predicted ({model_name})', fontsize=14, fontweight='bold')
    ax1.legend()
    ax1.grid(True, alpha=0.3)
    
    rmse = np.sqrt(mean_squared_error(y_test, predictions))
    r2 = r2_score(y_test, predictions)
    ax1.text(0.05, 0.95, f'RMSE: {rmse:.4f} m\nR²: {r2:.4f}', 
             transform=ax1.transAxes, verticalalignment='top',
             bbox=dict(boxstyle='round', facecolor='wheat', alpha=0.5))
    
    # Plot 2: Time Series
    ax2 = axes[0, 1]
    sample_size = min(500, len(y_test))
    y_test_sample = y_test.iloc[-sample_size:]
    pred_sample = predictions[-sample_size:]
    time_sample = test_data['time'].iloc[-sample_size:]
    
    ax2.plot(time_sample, y_test_sample, label='Actual', linewidth=2, alpha=0.8)
    ax2.plot(time_sample, pred_sample, label='Predicted', linewidth=2, alpha=0.8)
    ax2.set_xlabel('Date', fontsize=12)
    ax2.set_ylabel('WSE (m)', fontsize=12)
    ax2.set_title(f'Time Series Prediction (Last {sample_size} points)', 
                  fontsize=14, fontweight='bold')
    ax2.legend()
    ax2.grid(True, alpha=0.3)
    ax2.tick_params(axis='x', rotation=45)
    
    # Plot 3: Residuals
    ax3 = axes[1, 0]
    residuals = y_test - predictions
    ax3.hist(residuals, bins=50, edgecolor='black', alpha=0.7, color='steelblue')
    ax3.axvline(x=0, color='red', linestyle='--', linewidth=2)
    ax3.set_xlabel('Residual (m)', fontsize=12)
    ax3.set_ylabel('Frequency', fontsize=12)
    ax3.set_title(f'Residuals Distribution\nMean: {residuals.mean():.4f}, Std: {residuals.std():.4f}', 
                  fontsize=14, fontweight='bold')
    ax3.grid(True, alpha=0.3)
    
    # Plot 4: Feature Importance
    ax4 = axes[1, 1]
    if hasattr(model, 'feature_importances_'):
        importance = model.feature_importances_
        indices = np.argsort(importance)[-10:]
        
        ax4.barh(range(10), importance[indices], color='forestgreen', edgecolor='black')
        ax4.set_yticks(range(10))
        ax4.set_yticklabels([feature_names[i] for i in indices])
        ax4.set_xlabel('Importance', fontsize=12)
        ax4.set_title('Top 10 Feature Importances', fontsize=14, fontweight='bold')
        ax4.grid(True, alpha=0.3, axis='x')
    else:
        ax4.text(0.5, 0.5, 'Feature importance\nnot available\nfor this model',
                ha='center', va='center', transform=ax4.transAxes, fontsize=12)
    
    plt.tight_layout()
    
    save_path = os.path.join(output_path, 'flood_prediction_results.png')
    plt.savefig(save_path, dpi=150, bbox_inches='tight')
    print(f"   ✓ Saved to: {save_path}")
    
    plt.show()

# =============================================================================
# MODEL SAVING & LOADING
# =============================================================================

def save_model(model, scaler, feature_names, flood_threshold, filepath):
    print(f"\n💾 Saving model to: {filepath}")
    
    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    
    joblib.dump({
        'model': model,
        'scaler': scaler,
        'feature_names': feature_names,
        'flood_threshold': flood_threshold,
        'created_at': datetime.now().isoformat()
    }, filepath)
    
    print("   ✓ Model saved successfully")

def load_model(filepath):
    print(f"📂 Loading model from: {filepath}")
    
    if not os.path.exists(filepath):
        raise FileNotFoundError(f"Model file not found: {filepath}")
    
    artifacts = joblib.load(filepath)
    
    print(f"   ✓ Model loaded (created: {artifacts.get('created_at', 'unknown')})")
    print(f"   ✓ Flood threshold: {artifacts['flood_threshold']:.2f} m")
    
    return artifacts

# =============================================================================
# PREDICTION FUNCTION
# =============================================================================

def predict_flood(historical_data: pd.DataFrame, model_artifacts: Dict, 
                  config: Config) -> Tuple[np.ndarray, np.ndarray, pd.DatetimeIndex]:
    print("\n🔮 Making predictions...")
    
    model = model_artifacts['model']
    scaler = model_artifacts['scaler']
    feature_names = model_artifacts['feature_names']
    flood_threshold = model_artifacts['flood_threshold']
    
    df = historical_data.copy()
    df['time'] = pd.to_datetime(df['time'])
    df = df.sort_values('time')
    
    # Temporal features
    df['year'] = df['time'].dt.year
    df['month'] = df['time'].dt.month
    df['day'] = df['time'].dt.day
    df['dayofyear'] = df['time'].dt.dayofyear
    df['hour'] = df['time'].dt.hour
    df['weekofyear'] = df['time'].dt.isocalendar().week
    
    # Cyclical
    df['month_sin'] = np.sin(2 * np.pi * df['month'] / 12)
    df['month_cos'] = np.cos(2 * np.pi * df['month'] / 12)
    df['dayofyear_sin'] = np.sin(2 * np.pi * df['dayofyear'] / 365)
    df['dayofyear_cos'] = np.cos(2 * np.pi * df['dayofyear'] / 365)
    df['hour_sin'] = np.sin(2 * np.pi * df['hour'] / 24)
    df['hour_cos'] = np.cos(2 * np.pi * df['hour'] / 24)
    
    # Lag features
    for lag in config.LAG_PERIODS:
        df[f'wse_lag_{lag}'] = df['WSE'].shift(lag)
    
    # Rolling
    for window in config.ROLLING_WINDOWS:
        df[f'wse_roll_mean_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).mean()
        df[f'wse_roll_std_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).std()
        df[f'wse_roll_min_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).min()
        df[f'wse_roll_max_{window}'] = df['WSE'].shift(1).rolling(window=window, min_periods=1).max()
        df[f'wse_roll_range_{window}'] = df[f'wse_roll_max_{window}'] - df[f'wse_roll_min_{window}']
    
    # Rate of change
    df['wse_diff_1'] = df['WSE'].diff(1)
    df['wse_diff_6'] = df['WSE'].diff(6)
    df['wse_diff_24'] = df['WSE'].diff(24)
    df['wse_pct_change_1'] = df['WSE'].pct_change(1)
    df['wse_acceleration'] = df['wse_diff_1'].diff(1)
    
    # Flood tracking
    df['is_flood'] = (df['WSE'] > flood_threshold).astype(int)
    df['days_since_flood'] = df.groupby((df['is_flood'] == 1).cumsum()).cumcount()
    
    # Seasonal
    df['is_monsoon'] = df['month'].isin([7, 8, 9]).astype(int)
    df['is_pre_monsoon'] = df['month'].isin([5, 6]).astype(int)
    df['is_post_monsoon'] = df['month'].isin([10, 11]).astype(int)
    
    # Trend
    df['wse_trend_24'] = df['WSE'].shift(1).rolling(24, min_periods=1).apply(
        lambda x: np.polyfit(range(len(x)), x, 1)[0] if len(x) > 1 else 0, raw=True)
    
    df_clean = df.dropna()
    X = df_clean[feature_names]
    X_scaled = scaler.transform(X)
    
    predictions = model.predict(X_scaled)
    is_flood = predictions > flood_threshold
    
    print(f"   ✓ Generated {len(predictions)} predictions")
    print(f"   ✓ Predicted flood events: {is_flood.sum()}")
    print(f"   ✓ Prediction range: {predictions.min():.2f} - {predictions.max():.2f} m")
    
    return predictions, is_flood, df_clean['time']

# =============================================================================
# MAIN PIPELINE
# =============================================================================

def main():
    print("=" * 80)
    print("FLOOD PREDICTION MODEL - VARANASI (GANGA BASIN)")
    print("=" * 80)
    
    config = Config()
    
    os.makedirs("models", exist_ok=True)
    os.makedirs("output", exist_ok=True)
    
    try:
        # 1. Load data
        df = load_data(config.DATA_PATH)
        
        # 2. Engineer features
        df_features, flood_threshold = engineer_features(df, config)
        feature_names = get_feature_names(df_features)
        
        # 3. Train/test split
        X_train, X_test, y_train, y_test, scaler, train_data, test_data = prepare_train_test_data(
            df_features, feature_names, config.TEST_YEAR
        )
        
        # 4. Train models
        results = train_models(X_train, y_train, X_test, y_test, config)
        
        # 5. Select best model
        best_name, best_model = select_best_model(results)
        best_predictions = results[best_name]['predictions']
        
        # 6. Visualize
        plot_results(test_data, y_test, best_predictions, best_name, 
                    feature_names, best_model, config.OUTPUT_PATH)
        
        # 7. Save model
        save_model(best_model, scaler, feature_names, flood_threshold, 
                  config.MODEL_SAVE_PATH)
        
        # 8. Demonstrate prediction
        print("\n🧪 Testing prediction on sample data...")
        model_artifacts = load_model(config.MODEL_SAVE_PATH)
        
        sample_data = test_data[['time', 'WSE']].tail(200).copy()
        predictions, is_flood, timestamps = predict_flood(
            sample_data, model_artifacts, config
        )
        
        # Summary
        print("\n" + "=" * 80)
        print("PIPELINE COMPLETE!")
        print("=" * 80)
        print(f"""
📊 SUMMARY:
   • Best Model: {best_name}
   • RMSE: {results[best_name]['rmse']:.4f} m
   • R² Score: {results[best_name]['r2']:.4f}
   • Training Time: {results[best_name]['train_time']:.2f} seconds
   • Model saved to: {config.MODEL_SAVE_PATH}

🚀 NEXT STEPS:
   1. Copy data_Varanasi.xlsx to data/ folder
   2. Run: python flood_prediction.py
   3. For new predictions:
      
      from flood_prediction import load_model, predict_flood, Config
      
      artifacts = load_model('models/flood_prediction_model.pkl')
      predictions, is_flood, times = predict_flood(new_data, artifacts, Config())
        """)
        
    except Exception as e:
        print(f"\n❌ ERROR: {e}")
        raise

if __name__ == "__main__":
    main()