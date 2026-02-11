import { useState, useCallback } from 'react';
import { SCENARIOS, STATUS_THRESHOLDS } from '../utils/constants';
import { getGlobalStatus, getGlobalStatusColor } from '../utils/riskHelpers';

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const styles = {
  sidebar: {
    position: 'fixed',
    left: 0,
    top: 0,
    height: '100%',
    width: '340px',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    borderRight: '1px solid rgba(255, 255, 255, 0.1)',
    overflowY: 'auto',
    zIndex: 50,
    padding: '24px',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  },

  // Header
  title: {
    color: '#22d3ee',
    fontSize: '28px',
    fontWeight: 'bold',
    margin: 0,
    lineHeight: 1.2,
  },
  subtitle: {
    color: '#ffffff',
    fontSize: '14px',
    margin: '4px 0 0 0',
    fontWeight: 400,
  },
  location: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: '12px',
    margin: '8px 0 0 0',
    paddingBottom: '16px',
    borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
  },

  // Section titles
  sectionTitle: {
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.5px',
    marginBottom: '12px',
    marginTop: '24px',
    opacity: 0.9,
  },

  // Scenario grid
  scenarioGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '8px',
    marginBottom: '24px',
  },
  scenarioBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    border: '1px solid',
    borderRadius: '8px',
    padding: '10px',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all 0.2s ease',
  },
  scenarioLabel: {
    fontSize: '13px',
    fontWeight: 600,
    marginBottom: '2px',
  },
  scenarioDesc: {
    fontSize: '10px',
    opacity: 0.7,
    margin: 0,
  },

  // Rainfall input grid
  rainfallGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: '8px',
    marginBottom: '8px',
  },
  rainfallInputWrapper: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
  },
  rainfallLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: '10px',
    marginBottom: '4px',
    textAlign: 'center',
  },
  rainfallField: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    border: '1px solid rgba(255, 255, 255, 0.2)',
    borderRadius: '4px',
    padding: '8px 4px',
    color: '#ffffff',
    fontSize: '12px',
    textAlign: 'center',
    outline: 'none',
    boxSizing: 'border-box',
  },

  // Predict button
  predictBtn: {
    width: '100%',
    background: 'linear-gradient(90deg, #06b6d4, #0891b2)',
    color: '#ffffff',
    fontWeight: 'bold',
    padding: '14px 16px',
    borderRadius: '8px',
    border: 'none',
    cursor: 'pointer',
    fontSize: '14px',
    textTransform: 'uppercase',
    letterSpacing: '1px',
    marginTop: '16px',
    marginBottom: '24px',
    transition: 'all 0.3s ease',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
  },
  predictBtnDisabled: {
    opacity: 0.6,
    cursor: 'not-allowed',
  },

  // Spinner
  spinner: {
    display: 'inline-block',
    width: '16px',
    height: '16px',
    border: '2px solid rgba(255, 255, 255, 0.3)',
    borderTopColor: '#ffffff',
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  },

  // Slider
  sliderContainer: {
    marginBottom: '24px',
  },
  sliderLabel: {
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 600,
    marginBottom: '12px',
  },
  slider: {
    width: '100%',
    height: '6px',
    borderRadius: '3px',
    appearance: 'none',
    WebkitAppearance: 'none',
    cursor: 'pointer',
    background: 'linear-gradient(90deg, #22c55e, #f97316, #ef4444)',
    outline: 'none',
  },
  sliderLabels: {
    display: 'flex',
    justifyContent: 'space-between',
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: '10px',
    marginTop: '8px',
  },

  // Stats card
  statsCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: '8px',
    padding: '16px',
    marginBottom: '24px',
    border: '1px solid rgba(255, 255, 255, 0.08)',
  },
  statRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '6px 0',
  },
  statLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
  },
  statDot: {
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    flexShrink: 0,
  },
  statLabel: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: '13px',
  },
  statValue: {
    color: '#ffffff',
    fontSize: '13px',
    fontWeight: 600,
  },
  statDivider: {
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
    marginTop: '8px',
    paddingTop: '8px',
  },
  statTotal: {
    display: 'flex',
    justifyContent: 'space-between',
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: '12px',
  },

  // Status badge
  statusBadge: {
    textAlign: 'center',
    padding: '14px 16px',
    borderRadius: '8px',
    fontWeight: 'bold',
    fontSize: '16px',
    textTransform: 'uppercase',
    letterSpacing: '1.5px',
    border: '2px solid',
  },
  predictionDetails: {
    marginTop: '12px',
    paddingTop: '12px',
    borderTop: '1px solid rgba(255, 255, 255, 0.1)',
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: '12px',
    lineHeight: 1.8,
  },

  // Legend
  legendItem: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    marginBottom: '10px',
  },
  legendSwatch: {
    width: '24px',
    height: '24px',
    borderRadius: '4px',
    flexShrink: 0,
  },
  legendText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: '12px',
  },

  // Config card
  configCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: '8px',
    padding: '16px',
    border: '1px solid rgba(255, 255, 255, 0.1)',
    marginBottom: '24px',
  },
  configItem: {
    fontSize: '12px',
    padding: '8px 12px',
    borderRadius: '4px',
    marginBottom: '8px',
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    color: '#4ade80',
    border: '1px solid rgba(34, 197, 94, 0.3)',
  },
  configNote: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: '10px',
    margin: '8px 0 0 0',
  },
};

// ---------------------------------------------------------------------------
// Scenario button color mapping
// ---------------------------------------------------------------------------
const SCENARIO_COLORS = {
  NORMAL: { border: '#22c55e', color: '#22c55e', bg: 'rgba(34, 197, 94, 0.1)' },
  HEAVY: { border: '#f97316', color: '#f97316', bg: 'rgba(249, 115, 22, 0.1)' },
  CLOUDBURST: { border: '#ef4444', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.1)' },
  DRY: { border: '#3b82f6', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.1)' },
};

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export function Sidebar({
  waterLevel,
  setWaterLevel,
  onPredict,
  predictionResult,
  isLoading,
  error,
  setError,
  buildingStats,
}) {
  const [rainfall, setRainfall] = useState(Array(7).fill(0));

  // ---- Rainfall input handler ----
  const handleRainfallChange = useCallback((index, value) => {
    setRainfall((prev) => {
      const next = [...prev];
      const num = parseFloat(value);
      if (isNaN(num) || num < 0) {
        next[index] = 0;
      } else {
        next[index] = Math.min(num, 500);
      }
      return next;
    });
  }, []);

  // ---- Scenario click handler ----
  const handleScenario = useCallback(
    (scenarioKey) => {
      const scenario = SCENARIOS[scenarioKey];
      if (!scenario) return;
      setRainfall(scenario.rainfall);
      onPredict(scenario.rainfall);
    },
    [onPredict],
  );

  // ---- Predict click handler ----
  const handlePredict = useCallback(() => {
    onPredict(rainfall);
  }, [onPredict, rainfall]);

  // ---- Slider change handler ----
  const handleSliderChange = useCallback(
    (e) => {
      setWaterLevel(parseFloat(e.target.value));
    },
    [setWaterLevel],
  );

  // ---- Derived values ----
  const globalStatus = getGlobalStatus(waterLevel);
  const globalColor = getGlobalStatusColor(waterLevel);

  const total =
    (buildingStats?.safe ?? 0) +
    (buildingStats?.atRisk ?? 0) +
    (buildingStats?.flooded ?? 0) +
    (buildingStats?.submerged ?? 0);

  const atRiskTotal =
    (buildingStats?.atRisk ?? 0) +
    (buildingStats?.flooded ?? 0) +
    (buildingStats?.submerged ?? 0);

  const atRiskPct = total > 0 ? ((atRiskTotal / total) * 100).toFixed(1) : '0.0';

  // -----------------------------------------------------------------------
  // Render
  // -----------------------------------------------------------------------
  return (
    <div style={styles.sidebar} className="sidebar">
      {/* ---- 1. Header ---- */}
      <h1 style={styles.title}>TwinStream</h1>
      <p style={styles.subtitle}>Flood Prediction System</p>
      <p style={styles.location}>
        Varanasi, India &bull; 83.0103&deg;E, 25.3176&deg;N
      </p>

      {/* ---- 2. Scenario Preset Buttons ---- */}
      <div style={styles.sectionTitle}>Quick Scenarios</div>
      <div style={styles.scenarioGrid}>
        {Object.entries(SCENARIOS).map(([key, scenario]) => {
          const colors = SCENARIO_COLORS[key] || SCENARIO_COLORS.NORMAL;
          return (
            <button
              key={key}
              style={{
                ...styles.scenarioBtn,
                borderColor: colors.border,
                backgroundColor: colors.bg,
              }}
              onClick={() => handleScenario(key)}
              disabled={isLoading}
            >
              <div style={{ ...styles.scenarioLabel, color: colors.color }}>
                {scenario.label}
              </div>
              <p style={{ ...styles.scenarioDesc, color: 'rgba(255,255,255,0.6)' }}>
                {scenario.description}
              </p>
            </button>
          );
        })}
      </div>

      {/* ---- 3. Rainfall Input ---- */}
      <div style={styles.sectionTitle}>Last 7 Days Rainfall (mm)</div>
      <div style={styles.rainfallGrid}>
        {rainfall.map((value, index) => (
          <div key={index} style={styles.rainfallInputWrapper}>
            <label style={styles.rainfallLabel}>Day {index + 1}</label>
            <input
              type="number"
              value={value}
              onChange={(e) => handleRainfallChange(index, e.target.value)}
              min="0"
              max="500"
              step="1"
              style={styles.rainfallField}
            />
          </div>
        ))}
      </div>

      {/* ---- 4. Predict Button ---- */}
      <button
        style={{
          ...styles.predictBtn,
          ...(isLoading ? styles.predictBtnDisabled : {}),
        }}
        onClick={handlePredict}
        disabled={isLoading}
      >
        {isLoading && <span style={styles.spinner} />}
        {isLoading ? 'Predicting...' : 'Predict Flood Level'}
      </button>

      {/* ---- 5. Water Level Slider ---- */}
      <div style={styles.sliderContainer}>
        <div style={styles.sliderLabel}>
          Water Level: {waterLevel.toFixed(1)}m
        </div>
        <input
          type="range"
          min="110"
          max="130"
          step="0.1"
          value={waterLevel}
          onChange={handleSliderChange}
          className="slider-smooth"
          style={styles.slider}
        />
        <div style={styles.sliderLabels}>
          <span>110m (Low)</span>
          <span>130m (Flood)</span>
        </div>
      </div>

      {/* ---- 6. Building Impact Stats ---- */}
      <div style={styles.sectionTitle}>Building Impact</div>
      
      {/* Prominent Risk Counter */}
      <div style={{ ...styles.statsCard, marginBottom: '12px', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '8px' }}>
           <span style={{ color: 'rgba(255,255,255,0.7)', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '1px' }}>Total Buildings at Risk</span>
           <span style={{ fontSize: '28px', fontWeight: 'bold', color: '#fca5a5', margin: '4px 0' }}>{atRiskTotal}</span>
           <span style={{ fontSize: '11px', color: 'rgba(255,255,255,0.5)' }}>{atRiskPct}% of total</span>
        </div>
      </div>

      <div style={styles.statsCard}>
        {/* Safe */}
        <div style={styles.statRow}>
          <div style={styles.statLeft}>
            <span style={{ ...styles.statDot, backgroundColor: '#22c55e' }} />
            <span style={styles.statLabel}>Safe</span>
          </div>
          <span style={styles.statValue}>
            {buildingStats?.safe ?? 0} buildings
          </span>
        </div>

        {/* At Risk */}
        <div style={styles.statRow}>
          <div style={styles.statLeft}>
            <span style={{ ...styles.statDot, backgroundColor: '#eab308' }} />
            <span style={styles.statLabel}>At Risk</span>
          </div>
          <span style={styles.statValue}>
            {buildingStats?.atRisk ?? 0} buildings
          </span>
        </div>

        {/* Flooded */}
        <div style={styles.statRow}>
          <div style={styles.statLeft}>
            <span style={{ ...styles.statDot, backgroundColor: '#f97316' }} />
            <span style={styles.statLabel}>Flooded</span>
          </div>
          <span style={styles.statValue}>
            {buildingStats?.flooded ?? 0} buildings
          </span>
        </div>

        {/* Submerged */}
        <div style={styles.statRow}>
          <div style={styles.statLeft}>
            <span style={{ ...styles.statDot, backgroundColor: '#ef4444' }} />
            <span style={styles.statLabel}>Submerged</span>
          </div>
          <span style={styles.statValue}>
            {buildingStats?.submerged ?? 0} buildings
          </span>
        </div>

        {/* Total */}
        <div style={styles.statDivider}>
          <div style={styles.statTotal}>
            <span>Total: {total} buildings</span>
            <span>{atRiskPct}% at risk</span>
          </div>
        </div>
      </div>

      {/* ---- 7. Current Status Badge ---- */}
      <div style={styles.sectionTitle}>Current Status</div>
      <div style={styles.statsCard}>
        <div
          className={`${globalStatus === 'FLOODED' ? 'pulse' : ''} smooth-color`}
          style={{
            ...styles.statusBadge,
            transition: 'all 0.5s ease',
            color: globalColor,
            borderColor: globalColor,
            backgroundColor:
              globalStatus === 'FLOODED'
                ? 'rgba(239, 68, 68, 0.15)'
                : globalStatus === 'AT RISK'
                  ? 'rgba(249, 115, 22, 0.15)'
                  : 'rgba(34, 197, 94, 0.15)',
          }}
        >
          {globalStatus}
        </div>

        {predictionResult && (
          <div style={styles.predictionDetails}>
            <p style={{ margin: '0 0 4px 0' }}>
              <strong>Predicted Level:</strong>{' '}
              {predictionResult.predicted_level?.toFixed(2)}m
            </p>
            {predictionResult.risk_status && (
              <p style={{ margin: '0 0 4px 0' }}>
                <strong>Risk Status:</strong> {predictionResult.risk_status}
              </p>
            )}
            {predictionResult.confidence != null && (
              <p style={{ margin: 0 }}>
                <strong>Confidence:</strong>{' '}
                {(predictionResult.confidence * 100).toFixed(1)}%
              </p>
            )}
          </div>
        )}
      </div>

      {/* ---- 8. Risk Legend ---- */}
      <div style={styles.sectionTitle}>Risk Legend</div>
      <div style={styles.statsCard}>
        <div style={styles.legendItem}>
          <div
            style={{
              ...styles.legendSwatch,
              backgroundColor: 'rgba(34, 197, 94, 0.3)',
              border: '2px solid #22c55e',
            }}
          />
          <span style={styles.legendText}>Safe</span>
        </div>
        <div style={styles.legendItem}>
          <div
            style={{
              ...styles.legendSwatch,
              backgroundColor: 'rgba(234, 179, 8, 0.3)',
              border: '2px solid #eab308',
            }}
          />
          <span style={styles.legendText}>At Risk (0-3m above ground)</span>
        </div>
        <div style={styles.legendItem}>
          <div
            style={{
              ...styles.legendSwatch,
              backgroundColor: 'rgba(249, 115, 22, 0.3)',
              border: '2px solid #f97316',
            }}
          />
          <span style={styles.legendText}>Flooded (3m+ above ground)</span>
        </div>
        <div style={styles.legendItem}>
          <div
            style={{
              ...styles.legendSwatch,
              backgroundColor: 'rgba(239, 68, 68, 0.3)',
              border: '2px solid #ef4444',
            }}
          />
          <span style={styles.legendText}>Submerged (above building)</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: 0 }}>
          <div
            style={{
              ...styles.legendSwatch,
              backgroundColor: 'transparent',
              border: '2px solid #eab308',
            }}
          />
          <span style={styles.legendText}>Encroachment Zone</span>
        </div>
      </div>

      {/* ---- 9. Elevation Zones Info ---- */}
      <div style={styles.sectionTitle}>Elevation Zones</div>
      <div style={{ ...styles.statsCard, fontSize: '11px' }}>
        <div style={{ ...styles.legendItem, marginBottom: '6px' }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#60a5fa', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>0-100m from river:</strong> 112m (Flood Zone)</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: '6px' }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#fbbf24', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>100-300m from river:</strong> 115m (Risk Zone)</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: '6px' }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#a3e635', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>300-600m from river:</strong> 117m (Elevated)</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: 0 }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#4ade80', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>&gt;600m from river:</strong> 119m (City Center)</span>
        </div>
      </div>

      {/* ---- 10. Config Info ---- */}
      <div style={styles.configCard}>
        <div style={styles.configItem}>Using OpenStreetMap Imagery</div>
        <div style={styles.configItem}>Realistic elevation based on river proximity</div>
        <div style={styles.configItem}>UTM to WGS84 Transform</div>
        <p style={styles.configNote}>No Cesium Ion token required</p>
      </div>
    </div>
  );
}
