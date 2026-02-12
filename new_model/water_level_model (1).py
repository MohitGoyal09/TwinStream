"""
Varanasi Water Level Prediction Model
Trains LSTM, Random Forest, and XGBoost models, compares them,
and identifies the best-performing model.
"""

import sys
import io
# Fix Windows encoding issues (cp1252 cannot handle Unicode symbols)
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')

import pandas as pd
import numpy as np
import matplotlib.pyplot as plt
import seaborn as sns
from sklearn.model_selection import train_test_split
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import MinMaxScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import os
import joblib
import warnings
warnings.filterwarnings('ignore')

# Try importing TensorFlow for LSTM
try:
    import tensorflow as tf
    tf.get_logger().setLevel('ERROR')
    from tensorflow import keras
    from tensorflow.keras.models import Sequential
    from tensorflow.keras.layers import LSTM, Dense, Dropout
    from tensorflow.keras.callbacks import EarlyStopping, ReduceLROnPlateau
    TENSORFLOW_AVAILABLE = True
except ImportError:
    TENSORFLOW_AVAILABLE = False
    print("⚠️  TensorFlow not installed. LSTM model will not be available.")
    print("   Install with: pip install tensorflow")

# Try importing XGBoost
try:
    import xgboost as xgb
    XGBOOST_AVAILABLE = True
except ImportError:
    XGBOOST_AVAILABLE = False
    print("⚠️  XGBoost not installed. XGBoost model will not be available.")
    print("   Install with: pip install xgboost")

# Set style
sns.set_style("whitegrid")
plt.rcParams['figure.figsize'] = (14, 6)
plt.rcParams['font.size'] = 11


class HydrologicalModel:
    """Main class for water level prediction"""
    
    def __init__(self):
        """Initialize the model"""
        self.rainfall_data = None
        self.cross_section_data = None
        self.discharge_data = None
        self.water_level_data = None
        self.combined_data = None
        
        # Hydrological parameters
        self.runoff_coefficient = 0.55  # Typical for semi-urban catchment
        self.catchment_area_km2 = 3500  # Approximate for Varanasi region (km²)

        # Scalers for LSTM
        self.scaler_X = MinMaxScaler()
        self.scaler_y = MinMaxScaler()
        
    def load_rainfall_data(self, filepath='data/varanasi_rainfall_sample.csv'):
        """Load rainfall data"""
        print(f"Loading rainfall data from {filepath}...")
        self.rainfall_data = pd.read_csv(filepath)
        self.rainfall_data['Date'] = pd.to_datetime(self.rainfall_data['Date'])
        print(f"✓ Loaded {len(self.rainfall_data)} rainfall records")
        return self.rainfall_data
    
    def load_cross_section_data(self, filepath='data/ganga_cross_section.csv'):
        """Load river cross-section data"""
        print(f"Loading cross-section data from {filepath}...")
        self.cross_section_data = pd.read_csv(filepath)
        print(f"✓ Loaded {len(self.cross_section_data)} cross-section records")
        return self.cross_section_data
    
    def calculate_runoff(self, rainfall_mm):
        """Calculate runoff from rainfall (mm)"""
        return rainfall_mm * self.runoff_coefficient
    
    def calculate_discharge(self, runoff_mm, days_in_month=30):
        """Calculate river discharge from runoff (m³/s)"""
        runoff_m = runoff_mm / 1000
        volume_m3 = runoff_m * (self.catchment_area_km2 * 1e6)
        seconds_in_period = days_in_month * 24 * 3600
        discharge_m3_per_s = volume_m3 / seconds_in_period
        base_flow = 800  # m³/s (typical minimum discharge)
        return discharge_m3_per_s + base_flow
    
    def calculate_water_level(self, discharge_m3_per_s):
        """Calculate water level from discharge using Manning's equation"""
        if self.cross_section_data is None:
            raise ValueError("Cross-section data not loaded!")
        
        best_level = None
        min_error = float('inf')
        
        for _, row in self.cross_section_data.iterrows():
            A = row['area_m2']
            R = row['hydraulic_radius_m']
            S = row['slope']
            n = row['manning_n']
            Q_calculated = (A * (R ** (2/3)) * (S ** 0.5)) / n
            error = abs(Q_calculated - discharge_m3_per_s)
            if error < min_error:
                min_error = error
                best_level = row['water_level_m']
        
        return best_level
    
    def generate_discharge_and_water_levels(self):
        """Generate discharge and water level data from rainfall"""
        if self.rainfall_data is None:
            raise ValueError("Rainfall data not loaded!")
        
        print("\nGenerating discharge and water level data...")
        df = self.rainfall_data.copy()
        
        df['Runoff_mm'] = df['Rainfall'].apply(self.calculate_runoff)
        df['Discharge_m3s'] = df['Runoff_mm'].apply(lambda x: self.calculate_discharge(x))
        
        print("Calculating water levels (this may take a moment)...")
        df['WaterLevel_m'] = df['Discharge_m3s'].apply(self.calculate_water_level)
        
        # Add realistic noise (±5%)
        np.random.seed(42)
        noise = np.random.normal(0, 0.05, len(df))
        df['WaterLevel_m'] = df['WaterLevel_m'] * (1 + noise)
        df['WaterLevel_m'] = df['WaterLevel_m'].clip(lower=0.5)
        
        self.combined_data = df
        
        print(f"✓ Generated discharge and water level data")
        print(f"  Discharge range: {df['Discharge_m3s'].min():.1f} - {df['Discharge_m3s'].max():.1f} m³/s")
        print(f"  Water level range: {df['WaterLevel_m'].min():.2f} - {df['WaterLevel_m'].max():.2f} m")
        
        output_file = 'data/complete_hydrological_data.csv'
        df.to_csv(output_file, index=False)
        print(f"✓ Saved complete data to: {output_file}")
        
        return df
    
    def prepare_ml_features(self):
        """Prepare features for ML models"""
        if self.combined_data is None:
            raise ValueError("Combined data not available! Run generate_discharge_and_water_levels() first")
        
        df = self.combined_data.copy()
        
        # Feature engineering
        df['Year'] = df['Date'].dt.year
        df['Month'] = df['Date'].dt.month
        df['Season'] = df['Month'].apply(lambda x: 1 if x in [6, 7, 8, 9] else 0)
        
        # Rolling features
        df['Rainfall_7d'] = df['Rainfall'].rolling(window=3, min_periods=1).mean()
        df['Rainfall_30d'] = df['Rainfall'].rolling(window=12, min_periods=1).mean()
        df['Rainfall_90d'] = df['Rainfall'].rolling(window=36, min_periods=1).mean()
        
        # Lag features
        df['Rainfall_lag1'] = df['Rainfall'].shift(1).fillna(0)
        df['Rainfall_lag2'] = df['Rainfall'].shift(2).fillna(0)
        df['Discharge_lag1'] = df['Discharge_m3s'].shift(1).fillna(df['Discharge_m3s'].mean())
        
        # Feature columns
        self.feature_cols = [
            'Rainfall', 'Rainfall_lag1', 'Rainfall_lag2',
            'Rainfall_7d', 'Rainfall_30d', 'Rainfall_90d',
            'Discharge_m3s', 'Discharge_lag1',
            'Month', 'Season'
        ]
        
        X = df[self.feature_cols].values
        y = df['WaterLevel_m'].values
        
        return X, y, df
    
    # =========================================================================
    # MODEL 1: RANDOM FOREST
    # =========================================================================
    def train_random_forest(self, X_train, y_train, X_test, y_test):
        """Train Random Forest model"""
        print("\n" + "=" * 60)
        print("🌲 TRAINING RANDOM FOREST MODEL")
        print("=" * 60)
        
        rf_model = RandomForestRegressor(
            n_estimators=200,
            max_depth=20,
            min_samples_split=5,
            min_samples_leaf=2,
            random_state=42,
            n_jobs=-1
        )
        
        print("Training Random Forest (200 trees)...")
        rf_model.fit(X_train, y_train)
        
        y_pred_train = rf_model.predict(X_train)
        y_pred_test = rf_model.predict(X_test)
        
        metrics = self._compute_metrics(y_train, y_pred_train, y_test, y_pred_test)
        self._print_metrics("Random Forest", metrics)
        
        # Feature importance
        importance_df = pd.DataFrame({
            'Feature': self.feature_cols,
            'Importance': rf_model.feature_importances_
        }).sort_values('Importance', ascending=False)
        
        print("\n  Top 5 Important Features:")
        for _, row in importance_df.head(5).iterrows():
            print(f"    {row['Feature']:<20} {row['Importance']:.4f}")
            
        # Save model
        model_path = 'models/random_forest_model.pkl'
        joblib.dump(rf_model, model_path)
        print(f"\n  ✓ Model saved to: {model_path}")
        
        return rf_model, y_pred_test, metrics
    
    # =========================================================================
    # MODEL 2: XGBOOST
    # =========================================================================
    def train_xgboost(self, X_train, y_train, X_test, y_test):
        """Train XGBoost model"""
        if not XGBOOST_AVAILABLE:
            print("\n⚠️  XGBoost not available. Skipping...")
            return None, None, None
        
        print("\n" + "=" * 60)
        print("🚀 TRAINING XGBOOST MODEL")
        print("=" * 60)
        
        xgb_model = xgb.XGBRegressor(
            n_estimators=200,
            max_depth=8,
            learning_rate=0.1,
            subsample=0.8,
            colsample_bytree=0.8,
            reg_alpha=0.1,
            reg_lambda=1.0,
            random_state=42,
            verbosity=0
        )
        
        print("Training XGBoost (200 rounds)...")
        xgb_model.fit(X_train, y_train)
        
        y_pred_train = xgb_model.predict(X_train)
        y_pred_test = xgb_model.predict(X_test)
        
        metrics = self._compute_metrics(y_train, y_pred_train, y_test, y_pred_test)
        self._print_metrics("XGBoost", metrics)
        
        # Save model
        model_path = 'models/xgboost_model.pkl'
        joblib.dump(xgb_model, model_path)
        print(f"  ✓ Model saved to: {model_path}")
        
        return xgb_model, y_pred_test, metrics
    
    # =========================================================================
    # MODEL 3: LSTM
    # =========================================================================
    def train_lstm(self, X_train, y_train, X_test, y_test):
        """Train LSTM model"""
        if not TENSORFLOW_AVAILABLE:
            print("\n⚠️  TensorFlow not available. Skipping LSTM...")
            return None, None, None, None
        
        print("\n" + "=" * 60)
        print("🧠 TRAINING LSTM MODEL")
        print("=" * 60)
        
        # Scale features (LSTM is sensitive to scale)
        X_train_scaled = self.scaler_X.fit_transform(X_train)
        X_test_scaled = self.scaler_X.transform(X_test)
        
        y_train_scaled = self.scaler_y.fit_transform(y_train.reshape(-1, 1)).flatten()
        y_test_scaled = self.scaler_y.transform(y_test.reshape(-1, 1)).flatten()
        
        # Save scalers for LSTM
        joblib.dump(self.scaler_X, 'models/lstm_scaler_X.pkl')
        joblib.dump(self.scaler_y, 'models/lstm_scaler_y.pkl')
        print(f"  ✓ Scalers saved to: models/lstm_scaler_X.pkl, models/lstm_scaler_y.pkl")
        
        # Reshape to 3D for LSTM: (samples, timesteps=1, features)
        # Using timesteps=1 since our features already include lag/rolling info
        n_features = X_train_scaled.shape[1]
        X_train_lstm = X_train_scaled.reshape(-1, 1, n_features)
        X_test_lstm = X_test_scaled.reshape(-1, 1, n_features)
        
        # Build LSTM model
        model = Sequential([
            LSTM(64, return_sequences=True, input_shape=(1, n_features)),
            Dropout(0.2),
            LSTM(32, return_sequences=False),
            Dropout(0.2),
            Dense(16, activation='relu'),
            Dense(1)
        ])
        
        model.compile(
            optimizer=keras.optimizers.Adam(learning_rate=0.001),
            loss='mse',
            metrics=['mae']
        )
        
        print(f"  Architecture: LSTM(64) → Dropout → LSTM(32) → Dropout → Dense(16) → Dense(1)")
        print(f"  Input shape: {X_train_lstm.shape}")
        print(f"Training LSTM (up to 150 epochs with early stopping)...")
        
        # Callbacks
        early_stop = EarlyStopping(
            monitor='val_loss', patience=15,
            restore_best_weights=True, verbose=0
        )
        reduce_lr = ReduceLROnPlateau(
            monitor='val_loss', factor=0.5,
            patience=7, min_lr=1e-6, verbose=0
        )
        
        # Train
        history = model.fit(
            X_train_lstm, y_train_scaled,
            epochs=150,
            batch_size=32,
            validation_split=0.2,
            callbacks=[early_stop, reduce_lr],
            verbose=0
        )
        
        actual_epochs = len(history.history['loss'])
        print(f"  ✓ Training completed in {actual_epochs} epochs")
        
        # Predictions (inverse transform to original scale)
        y_pred_train_scaled = model.predict(X_train_lstm, verbose=0).flatten()
        y_pred_test_scaled = model.predict(X_test_lstm, verbose=0).flatten()
        
        y_pred_train = self.scaler_y.inverse_transform(y_pred_train_scaled.reshape(-1, 1)).flatten()
        y_pred_test = self.scaler_y.inverse_transform(y_pred_test_scaled.reshape(-1, 1)).flatten()
        
        metrics = self._compute_metrics(y_train, y_pred_train, y_test, y_pred_test)
        self._print_metrics("LSTM", metrics)
        
        # Save model
        model_path = 'models/lstm_model.keras'
        model.save(model_path)
        print(f"  ✓ Model saved to: {model_path}")
        
        return model, y_pred_test, metrics, history
    
    # =========================================================================
    # HELPER: Compute & Print Metrics
    # =========================================================================
    def _compute_metrics(self, y_train, y_pred_train, y_test, y_pred_test):
        """Compute evaluation metrics"""
        return {
            'train_mae': mean_absolute_error(y_train, y_pred_train),
            'train_rmse': np.sqrt(mean_squared_error(y_train, y_pred_train)),
            'train_r2': r2_score(y_train, y_pred_train),
            'test_mae': mean_absolute_error(y_test, y_pred_test),
            'test_rmse': np.sqrt(mean_squared_error(y_test, y_pred_test)),
            'test_r2': r2_score(y_test, y_pred_test),
        }
    
    def _print_metrics(self, model_name, metrics):
        """Print formatted metrics"""
        print(f"\n  {'─' * 40}")
        print(f"  {model_name} Performance:")
        print(f"  {'─' * 40}")
        print(f"  Training  │ MAE: {metrics['train_mae']:.4f} m │ RMSE: {metrics['train_rmse']:.4f} m │ R²: {metrics['train_r2']:.4f}")
        print(f"  Test      │ MAE: {metrics['test_mae']:.4f} m │ RMSE: {metrics['test_rmse']:.4f} m │ R²: {metrics['test_r2']:.4f}")
        print(f"  {'─' * 40}")
    
    # =========================================================================
    # COMPARISON VISUALIZATION
    # =========================================================================
    def visualize_comparison(self, df, y_test, predictions, metrics_dict, test_indices, lstm_history=None):
        """
        Create comprehensive comparison visualizations.
        
        Args:
            df: Full DataFrame with dates
            y_test: Actual test values
            predictions: dict of {model_name: y_pred_test}
            metrics_dict: dict of {model_name: metrics}
            test_indices: indices of test set in df
            lstm_history: Keras training history (optional)
        """
        print("\n" + "=" * 60)
        print("📊 GENERATING COMPARISON VISUALIZATIONS")
        print("=" * 60)
        
        model_names = list(predictions.keys())
        colors = {'Random Forest': '#2ecc71', 'XGBoost': '#e74c3c', 'LSTM': '#3498db'}
        
        # =====================================================================
        # FIGURE 1: Main comparison (2x2 grid)
        # =====================================================================
        fig = plt.figure(figsize=(20, 16))
        fig.suptitle('Varanasi Water Level Prediction — Model Comparison',
                     fontsize=20, fontweight='bold', y=0.98)
        
        # --- Panel 1: Metrics Bar Chart ---
        ax1 = fig.add_subplot(2, 2, 1)
        metric_labels = ['MAE (m)', 'RMSE (m)', 'R² Score']
        x = np.arange(len(metric_labels))
        width = 0.25
        
        for i, name in enumerate(model_names):
            m = metrics_dict[name]
            vals = [m['test_mae'], m['test_rmse'], m['test_r2']]
            bars = ax1.bar(x + i * width, vals, width, label=name,
                          color=colors.get(name, '#95a5a6'), alpha=0.85,
                          edgecolor='white', linewidth=0.8)
            # Add value labels on bars
            for bar, val in zip(bars, vals):
                ax1.text(bar.get_x() + bar.get_width() / 2, bar.get_height() + 0.01,
                        f'{val:.3f}', ha='center', va='bottom', fontsize=9, fontweight='bold')
        
        ax1.set_xticks(x + width * (len(model_names) - 1) / 2)
        ax1.set_xticklabels(metric_labels, fontsize=12)
        ax1.set_title('Test Set Metrics Comparison', fontsize=14, fontweight='bold', pad=10)
        ax1.legend(fontsize=11, loc='upper right')
        ax1.grid(axis='y', alpha=0.3)
        ax1.set_ylim(0, max(max(metrics_dict[n]['test_mae'], metrics_dict[n]['test_rmse'], 
                               metrics_dict[n]['test_r2']) for n in model_names) * 1.3)
        
        # --- Panel 2: Time Series Overlay ---
        ax2 = fig.add_subplot(2, 2, 2)
        test_dates = df['Date'].iloc[test_indices].values
        
        ax2.plot(test_dates, y_test, 'k-', linewidth=2.5, alpha=0.8, label='Actual', zorder=5)
        for name in model_names:
            ax2.plot(test_dates, predictions[name], '--', linewidth=1.8,
                    color=colors.get(name, '#95a5a6'), alpha=0.8, label=name)
        
        ax2.set_xlabel('Date', fontsize=12)
        ax2.set_ylabel('Water Level (m)', fontsize=12)
        ax2.set_title('Predictions vs Actual (Test Set)', fontsize=14, fontweight='bold', pad=10)
        ax2.legend(fontsize=10, loc='best')
        ax2.grid(True, alpha=0.3)
        plt.setp(ax2.xaxis.get_majorticklabels(), rotation=30, ha='right')
        
        # --- Panels 3-5: Scatter plots for each model ---
        for i, name in enumerate(model_names):
            ax = fig.add_subplot(2, 3, 4 + i)
            color = colors.get(name, '#95a5a6')
            
            ax.scatter(y_test, predictions[name], alpha=0.6, s=35,
                      color=color, edgecolors='white', linewidth=0.5)
            
            # Perfect prediction line
            min_val = min(y_test.min(), predictions[name].min())
            max_val = max(y_test.max(), predictions[name].max())
            ax.plot([min_val, max_val], [min_val, max_val], 'k--', lw=1.5, alpha=0.5,
                   label='Perfect Fit')
            
            # Metrics annotation
            m = metrics_dict[name]
            textstr = f"R² = {m['test_r2']:.4f}\nMAE = {m['test_mae']:.3f} m\nRMSE = {m['test_rmse']:.3f} m"
            props = dict(boxstyle='round,pad=0.4', facecolor=color, alpha=0.15, edgecolor=color)
            ax.text(0.05, 0.95, textstr, transform=ax.transAxes, fontsize=9,
                   verticalalignment='top', bbox=props)
            
            ax.set_xlabel('Actual (m)', fontsize=11)
            ax.set_ylabel('Predicted (m)', fontsize=11)
            ax.set_title(f'{name}', fontsize=13, fontweight='bold', color=color, pad=8)
            ax.grid(True, alpha=0.3)
            ax.legend(fontsize=9)
        
        plt.tight_layout(rect=[0, 0, 1, 0.95])
        comparison_path = 'visualizations/model_comparison.png'
        plt.savefig(comparison_path, dpi=200, bbox_inches='tight',
                   facecolor='white', edgecolor='none')
        print(f"✓ Saved: {comparison_path}")
        plt.close()
        
        # =====================================================================
        # FIGURE 2: LSTM Training History (if available)
        # =====================================================================
        if lstm_history is not None:
            fig2, axes = plt.subplots(1, 2, figsize=(14, 5))
            fig2.suptitle('LSTM Training History', fontsize=16, fontweight='bold')
            
            # Loss curve
            axes[0].plot(lstm_history.history['loss'], label='Training Loss',
                        color='#3498db', linewidth=2)
            axes[0].plot(lstm_history.history['val_loss'], label='Validation Loss',
                        color='#e74c3c', linewidth=2, linestyle='--')
            axes[0].set_xlabel('Epoch', fontsize=12)
            axes[0].set_ylabel('Loss (MSE)', fontsize=12)
            axes[0].set_title('Loss Curve', fontsize=13, fontweight='bold')
            axes[0].legend(fontsize=11)
            axes[0].grid(True, alpha=0.3)
            
            # MAE curve
            axes[1].plot(lstm_history.history['mae'], label='Training MAE',
                        color='#2ecc71', linewidth=2)
            axes[1].plot(lstm_history.history['val_mae'], label='Validation MAE',
                        color='#e67e22', linewidth=2, linestyle='--')
            axes[1].set_xlabel('Epoch', fontsize=12)
            axes[1].set_ylabel('MAE', fontsize=12)
            axes[1].set_title('MAE Curve', fontsize=13, fontweight='bold')
            axes[1].legend(fontsize=11)
            axes[1].grid(True, alpha=0.3)
            
            plt.tight_layout()
            lstm_hist_path = 'visualizations/lstm_training_history.png'
            plt.savefig(lstm_hist_path, dpi=200, bbox_inches='tight',
                       facecolor='white', edgecolor='none')
            print(f"✓ Saved: {lstm_hist_path}")
            plt.close()
        
        # =====================================================================
        # FIGURE 3: Rainfall → Discharge → Water Level relationship
        # =====================================================================
        fig3, axes = plt.subplots(2, 1, figsize=(16, 10))
        fig3.suptitle('Hydrological Data Overview', fontsize=16, fontweight='bold')
        
        axes[0].plot(df['Date'], df['Rainfall'], alpha=0.6, linewidth=0.8,
                    color='#3498db', label='Rainfall')
        axes[0].set_ylabel('Rainfall (mm)', color='#3498db', fontsize=12)
        axes[0].tick_params(axis='y', labelcolor='#3498db')
        
        ax2_twin = axes[0].twinx()
        ax2_twin.plot(df['Date'], df['WaterLevel_m'], color='#e74c3c',
                     linewidth=1.2, label='Water Level')
        ax2_twin.set_ylabel('Water Level (m)', color='#e74c3c', fontsize=12)
        ax2_twin.tick_params(axis='y', labelcolor='#e74c3c')
        
        axes[0].set_title('Rainfall and Water Level Time Series', fontsize=14, fontweight='bold')
        axes[0].legend(loc='upper left', fontsize=10)
        ax2_twin.legend(loc='upper right', fontsize=10)
        axes[0].grid(True, alpha=0.3)
        
        scatter = axes[1].scatter(df['Discharge_m3s'], df['WaterLevel_m'],
                                  alpha=0.4, s=15, c=df['Month'], cmap='RdYlBu_r')
        axes[1].set_xlabel('Discharge (m³/s)', fontsize=12)
        axes[1].set_ylabel('Water Level (m)', fontsize=12)
        axes[1].set_title('Discharge vs Water Level (colored by month)', fontsize=14, fontweight='bold')
        axes[1].grid(True, alpha=0.3)
        plt.colorbar(scatter, ax=axes[1], label='Month')
        
        plt.tight_layout()
        hydro_path = 'visualizations/rainfall_discharge_waterlevel.png'
        plt.savefig(hydro_path, dpi=200, bbox_inches='tight',
                   facecolor='white', edgecolor='none')
        print(f"✓ Saved: {hydro_path}")
        plt.close()
    
    # =========================================================================
    # BEST MODEL SELECTION
    # =========================================================================
    def select_best_model(self, metrics_dict):
        """Select and announce the best model based on test R²"""
        print("\n" + "=" * 60)
        print("🏆 MODEL COMPARISON SUMMARY")
        print("=" * 60)
        
        # Summary table
        print(f"\n  {'Model':<18} {'MAE (m)':>10} {'RMSE (m)':>10} {'R²':>10}")
        print(f"  {'─' * 50}")
        
        best_name = None
        best_r2 = -float('inf')
        
        for name, m in metrics_dict.items():
            marker = ""
            if m['test_r2'] > best_r2:
                best_r2 = m['test_r2']
                best_name = name
            print(f"  {name:<18} {m['test_mae']:>10.4f} {m['test_rmse']:>10.4f} {m['test_r2']:>10.4f}")
        
        print(f"  {'─' * 50}")
        
        # Announce winner
        best_metrics = metrics_dict[best_name]
        print(f"\n  🥇 BEST MODEL: {best_name}")
        print(f"     R² Score:  {best_metrics['test_r2']:.4f}")
        print(f"     MAE:       {best_metrics['test_mae']:.4f} m")
        print(f"     RMSE:      {best_metrics['test_rmse']:.4f} m")
        
        # Provide reasoning
        print(f"\n  Recommendation:")
        if best_name == 'Random Forest':
            print(f"  → Random Forest achieved the best accuracy. It's also fast,")
            print(f"    interpretable, and requires minimal tuning. Recommended")
            print(f"    for production deployment.")
        elif best_name == 'XGBoost':
            print(f"  → XGBoost achieved the best accuracy with its gradient")
            print(f"    boosting approach. It handles feature interactions well")
            print(f"    and is efficient for production use.")
        elif best_name == 'LSTM':
            print(f"  → LSTM achieved the best accuracy, leveraging temporal")
            print(f"    patterns in the data. Consider using it if you have")
            print(f"    GPU resources for deployment.")
        
        return best_name


def main():
    """Main execution"""
    print("=" * 60)
    print("  VARANASI WATER LEVEL PREDICTION MODEL")
    print("  Training: LSTM | Random Forest | XGBoost")
    print("=" * 60)
    
    # Ensure output directories exist
    os.makedirs('visualizations', exist_ok=True)
    os.makedirs('models', exist_ok=True)
    os.makedirs('data', exist_ok=True)
    
    # Initialize model
    model = HydrologicalModel()
    
    # Load data
    model.load_rainfall_data()
    model.load_cross_section_data()
    
    # Generate discharge and water levels
    df = model.generate_discharge_and_water_levels()
    
    # Prepare features
    print("\n" + "=" * 60)
    print("📋 PREPARING ML FEATURES")
    print("=" * 60)
    X, y, df_features = model.prepare_ml_features()
    
    print(f"  Feature matrix shape: {X.shape}")
    print(f"  Labels shape:         {y.shape}")
    print(f"  Features: {model.feature_cols}")
    
    # Time-based train/test split (80/20)
    split_idx = int(len(X) * 0.8)
    X_train, X_test = X[:split_idx], X[split_idx:]
    y_train, y_test = y[:split_idx], y[split_idx:]
    test_indices = list(range(split_idx, len(X)))
    
    print(f"\n  Training set:  {len(X_train)} samples")
    print(f"  Test set:      {len(X_test)} samples")
    print(f"  Split date:    {df_features['Date'].iloc[split_idx].strftime('%Y-%m-%d')}")
    
    # =========================================================================
    # TRAIN ALL 3 MODELS
    # =========================================================================
    predictions = {}
    metrics_dict = {}
    lstm_history = None
    
    # 1. Random Forest
    rf_model, y_pred_rf, rf_metrics = model.train_random_forest(X_train, y_train, X_test, y_test)
    predictions['Random Forest'] = y_pred_rf
    metrics_dict['Random Forest'] = rf_metrics
    
    # 2. XGBoost
    xgb_model, y_pred_xgb, xgb_metrics = model.train_xgboost(X_train, y_train, X_test, y_test)
    if y_pred_xgb is not None:
        predictions['XGBoost'] = y_pred_xgb
        metrics_dict['XGBoost'] = xgb_metrics
    
    # 3. LSTM
    lstm_result = model.train_lstm(X_train, y_train, X_test, y_test)
    if lstm_result[0] is not None:
        lstm_model, y_pred_lstm, lstm_metrics, lstm_history = lstm_result
        predictions['LSTM'] = y_pred_lstm
        metrics_dict['LSTM'] = lstm_metrics
    
    # =========================================================================
    # VISUALIZE & COMPARE
    # =========================================================================
    model.visualize_comparison(
        df_features, y_test, predictions, metrics_dict,
        test_indices, lstm_history
    )
    
    # Select best model
    best_model = model.select_best_model(metrics_dict)
    
    # Final summary
    print("\n" + "=" * 60)
    print("✅ ALL MODELS TRAINED SUCCESSFULLY!")
    print("=" * 60)
    print("\n  Generated files:")
    print("    📄 data/complete_hydrological_data.csv")
    print("    📊 visualizations/model_comparison.png")
    print("    📊 visualizations/rainfall_discharge_waterlevel.png")
    if lstm_history:
        print("    📊 visualizations/lstm_training_history.png")
    print("    💾 models/random_forest_model.pkl")
    if XGBOOST_AVAILABLE:
        print("    💾 models/xgboost_model.pkl")
    if lstm_history:
        print("    💾 models/lstm_model.keras")
        print("    💾 models/lstm_scaler_X.pkl")
        print("    💾 models/lstm_scaler_y.pkl")
    print("\n" + "=" * 60)


if __name__ == "__main__":
    main()
