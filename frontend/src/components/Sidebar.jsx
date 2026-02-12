import { useState, useCallback, useRef } from 'react';
import { SCENARIOS, STATUS_THRESHOLDS, WATER_LEVEL, HYDROLOGY } from '../utils/constants';
import { getGlobalStatus, getGlobalStatusColor, getWaterDepth, isAboveDangerLevel } from '../utils/riskHelpers';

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
  modelBadge: {
    display: 'inline-block',
    backgroundColor: 'rgba(34, 211, 238, 0.15)',
    border: '1px solid rgba(34, 211, 238, 0.4)',
    color: '#22d3ee',
    fontSize: '10px',
    fontWeight: 600,
    padding: '2px 8px',
    borderRadius: '10px',
    marginTop: '6px',
    letterSpacing: '0.5px',
    textTransform: 'uppercase',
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
    background: 'linear-gradient(90deg, #22c55e, #eab308, #f97316, #ef4444)',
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

  // Danger level indicator
  dangerIndicator: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '8px 12px',
    borderRadius: '6px',
    fontSize: '11px',
    fontWeight: 600,
    marginTop: '8px',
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

// Status background colors
const STATUS_BG = {
  'FLOODED': 'rgba(239, 68, 68, 0.15)',
  'AT RISK': 'rgba(249, 115, 22, 0.15)',
  'ELEVATED': 'rgba(234, 179, 8, 0.15)',
  'SAFE': 'rgba(34, 197, 94, 0.15)',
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
  hydrologyParams,
  setHydrologyParams,
}) {
  const [rainfall, setRainfall] = useState(Array(7).fill(0));
  const [notification, setNotification] = useState(null);
  const notificationTimeoutRef = useRef(null);
  const prevWaterLevelRef = useRef(waterLevel);

  // ---- Notification Logic ----
  const showNotification = useCallback((msg, type = 'info') => {
    if (notificationTimeoutRef.current) clearTimeout(notificationTimeoutRef.current);
    setNotification({ msg, type });
    notificationTimeoutRef.current = setTimeout(() => setNotification(null), 3000);
  }, []);

  // Monitor water level crossings
  // useEffect is fine here as waterLevel updates frequently during drag
  // We use a ref to prevent re-renders unless crossing occurs
  if (prevWaterLevelRef.current !== waterLevel) {
    const prev = prevWaterLevelRef.current;
    const curr = waterLevel;

    // Check Warning Level Crossing (up)
    if (prev < HYDROLOGY.WARNING_LEVEL && curr >= HYDROLOGY.WARNING_LEVEL) {
      showNotification(`⚠️ Warning Level Reached (${HYDROLOGY.WARNING_LEVEL}m)`, 'warning');
    }
    // Check Danger Level Crossing (up)
    else if (prev < HYDROLOGY.DANGER_LEVEL && curr >= HYDROLOGY.DANGER_LEVEL) {
      showNotification(`🚨 DANGER LEVEL CROSSING (${HYDROLOGY.DANGER_LEVEL}m)!`, 'danger');
    }

    prevWaterLevelRef.current = curr;
  }

  // Calculate percentages for markers
  const range = WATER_LEVEL.MAX - WATER_LEVEL.MIN;
  const warningPct = ((HYDROLOGY.WARNING_LEVEL - WATER_LEVEL.MIN) / range) * 100;
  const dangerPct = ((HYDROLOGY.DANGER_LEVEL - WATER_LEVEL.MIN) / range) * 100;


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
  const waterDepth = getWaterDepth(waterLevel);
  const aboveDanger = isAboveDangerLevel(waterLevel);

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
      {/* Notifications Overlay */}
      {notification && (
        <div style={{
          position: 'absolute',
          top: '20px',
          left: '50%',
          transform: 'translateX(-50%)',
          backgroundColor: notification.type === 'danger' ? '#ef4444' : '#eab308',
          color: '#000',
          padding: '8px 16px',
          borderRadius: '20px',
          fontWeight: 'bold',
          fontSize: '12px',
          zIndex: 100,
          boxShadow: '0 4px 12px rgba(0,0,0,0.3)',
          whiteSpace: 'nowrap',
          animation: 'popIn 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)'
        }}>
          {notification.msg}
        </div>
      )}

      {/* ---- 1. Header ---- */}
      <h1 style={styles.title}>TwinStream</h1>
      <p style={styles.subtitle}>Flood Prediction System</p>
      <span style={styles.modelBadge}>XGBoost Model • Live</span>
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

      {/* ---- 3. Simulation Config (New) ---- */}
      <div style={styles.sectionTitle}>Model Parameters</div>
      <div style={styles.configCard}>
        {/* Runoff Coeff */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <label style={{ fontSize: '11px', color: 'rgba(255,255,255,0.8)' }}>Runoff Coefficient (C)</label>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#22d3ee' }}>{hydrologyParams?.runoffCoeff ?? 0.8}</span>
          </div>
          <input
            type="range"
            min="0.1" max="1.0" step="0.05"
            value={hydrologyParams?.runoffCoeff ?? 0.8}
            onChange={(e) => setHydrologyParams(p => ({ ...p, runoffCoeff: parseFloat(e.target.value) }))}
            style={{ ...styles.slider, background: 'linear-gradient(90deg, #0891b2, #22d3ee)' }}
          />
          <div style={{ fontSize: '9px', color: 'rgba(255,255,255,0.4)', marginTop: '2px' }}>0.65 Agric. — 0.80 Urban</div>
        </div>

        {/* Manning's n */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <label style={{ fontSize: '11px', color: 'rgba(255,255,255,0.8)' }}>Manning's Roughness (n)</label>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#22d3ee' }}>{hydrologyParams?.manningN ?? 0.035}</span>
          </div>
          <input
            type="range"
            min="0.01" max="0.1" step="0.005"
            value={hydrologyParams?.manningN ?? 0.035}
            onChange={(e) => setHydrologyParams(p => ({ ...p, manningN: parseFloat(e.target.value) }))}
            style={{ ...styles.slider, background: 'linear-gradient(90deg, #0891b2, #22d3ee)' }}
          />
        </div>

        {/* Area */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <label style={{ fontSize: '11px', color: 'rgba(255,255,255,0.8)' }}>Active Catchment Area</label>
            <span style={{ fontSize: '11px', fontWeight: 'bold', color: '#22d3ee' }}>{hydrologyParams?.areaPct ?? 100}%</span>
          </div>
          <input
            type="range"
            min="10" max="100" step="5"
            value={hydrologyParams?.areaPct ?? 100}
            onChange={(e) => setHydrologyParams(p => ({ ...p, areaPct: parseFloat(e.target.value) }))}
            style={{ ...styles.slider, background: 'linear-gradient(90deg, #0891b2, #22d3ee)' }}
          />
        </div>

        {/* Render Mode Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', marginTop: '12px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '12px' }}>
          <input
            type="checkbox"
            id="pointMode"
            checked={hydrologyParams?.usePointRendering ?? false}
            onChange={(e) => setHydrologyParams(p => ({ ...p, usePointRendering: e.target.checked }))}
            style={{ marginRight: '8px' }}
          />
          <label htmlFor="pointMode" style={{ fontSize: '11px', color: 'rgba(255,255,255,0.8)', cursor: 'pointer' }}>
            Use Point Rendering (Optimization)
          </label>
        </div>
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
          Water Level: {waterLevel.toFixed(2)}m
          <span style={{ fontWeight: 'normal', opacity: 0.7, marginLeft: '8px' }}>
            ({waterDepth.toFixed(2)}m depth)
          </span>
        </div>

        {/* Slider Track with Markers */}
        <div style={{ position: 'relative', width: '100%', height: '24px', display: 'flex', alignItems: 'center' }}>
          {/* Warning Marker */}
          <div style={{
            position: 'absolute',
            left: `${warningPct}%`,
            top: '-2px',
            bottom: '-2px',
            width: '2px',
            backgroundColor: '#eab308',
            zIndex: 15,
            pointerEvents: 'none',
          }} title={`Warning Level: ${HYDROLOGY.WARNING_LEVEL}m`} />
          <div style={{
            position: 'absolute',
            left: `${warningPct}%`,
            top: '-18px',
            transform: 'translateX(-50%)',
            color: '#eab308',
            fontSize: '9px',
            fontWeight: 'bold',
            whiteSpace: 'nowrap',
            zIndex: 15,
          }}>Warn</div>

          {/* Danger Marker */}
          <div style={{
            position: 'absolute',
            left: `${dangerPct}%`,
            top: '-2px',
            bottom: '-2px',
            width: '2px',
            backgroundColor: '#ef4444',
            zIndex: 15,
            pointerEvents: 'none',
          }} title={`Danger Level: ${HYDROLOGY.DANGER_LEVEL}m`} />
          <div style={{
            position: 'absolute',
            left: `${dangerPct}%`,
            top: '-18px',
            transform: 'translateX(-50%)',
            color: '#ef4444',
            fontSize: '9px',
            fontWeight: 'bold',
            whiteSpace: 'nowrap',
            zIndex: 15,
          }}>Danger</div>

          <input
            type="range"
            min={WATER_LEVEL.MIN}
            max={WATER_LEVEL.MAX}
            step={0.001} // High precision for exact levels
            value={waterLevel}
            onChange={handleSliderChange}
            className="slider-smooth"
            style={{ ...styles.slider, position: 'relative', zIndex: 10 }}
          />
          {/* Re-render track background manually if needed. Or keep simple vertical lines extending out */}
        </div>

        <div style={styles.sliderLabels}>
          <span>{WATER_LEVEL.MIN}m (Bed)</span>
          <span style={{ color: '#ef4444' }}>
            {HYDROLOGY.DANGER_LEVEL}m (Critical)
          </span>
          <span>{WATER_LEVEL.MAX}m (Max)</span>
        </div>

        {/* Danger level warning */}
        {aboveDanger && (
          <div
            style={{
              ...styles.dangerIndicator,
              backgroundColor: 'rgba(239, 68, 68, 0.15)',
              color: '#fca5a5',
              border: '1px solid rgba(239, 68, 68, 0.3)',
            }}
          >
            🚨 <strong>CRITICAL:</strong> Above Danger Level ({HYDROLOGY.DANGER_LEVEL}m)
          </div>
        )}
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
            backgroundColor: STATUS_BG[globalStatus] || STATUS_BG.SAFE,
          }}
        >
          {globalStatus}
        </div>

        {predictionResult && (
          <div style={styles.predictionDetails}>
            <p style={{ margin: '0 0 4px 0' }}>
              <strong>Predicted Level:</strong>{' '}
              {predictionResult.predicted_level?.toFixed(2)}m
              {predictionResult.raw_water_level != null && (
                <span style={{ opacity: 0.6, marginLeft: '6px' }}>
                  ({predictionResult.raw_water_level?.toFixed(2)}m above bed)
                </span>
              )}
            </p>
            {predictionResult.risk_status && (
              <p style={{ margin: '0 0 4px 0' }}>
                <strong>Risk Status:</strong> {predictionResult.risk_status}
              </p>
            )}
            {predictionResult.confidence != null && (
              <p style={{ margin: 0 }}>
                <strong>Confidence:</strong>{' '}
                {predictionResult.confidence > 0
                  ? `${(predictionResult.confidence * 100).toFixed(1)}%`
                  : 'N/A (simulated fallback)'}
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
              backgroundColor: 'rgba(21, 128, 61, 0.4)',
              border: '2px solid #15803d',
            }}
          />
          <span style={styles.legendText}>Safe (High Ground &gt;5m)</span>
        </div>
        <div style={styles.legendItem}>
          <div
            style={{
              ...styles.legendSwatch,
              backgroundColor: 'rgba(132, 204, 22, 0.4)',
              border: '2px solid #84cc16',
            }}
          />
          <span style={styles.legendText}>Safe (Low Ground &lt;5m)</span>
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

      {/* ---- 9. Reference Levels ---- */}
      <div style={styles.sectionTitle}>Reference Levels</div>
      <div style={{ ...styles.statsCard, fontSize: '11px' }}>
        <div style={{ ...styles.legendItem, marginBottom: '6px' }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#60a5fa', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>Riverbed:</strong> {HYDROLOGY.RIVER_BED}m</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: '6px' }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#22c55e', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>Normal Level:</strong> ~{WATER_LEVEL.DEFAULT}m</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: '6px' }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#eab308', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>CWC Danger:</strong> {HYDROLOGY.DANGER_LEVEL}m</span>
        </div>
        <div style={{ ...styles.legendItem, marginBottom: 0 }}>
          <div style={{ ...styles.legendSwatch, backgroundColor: '#ef4444', width: '16px', height: '16px' }} />
          <span style={styles.legendText}><strong>Max Flood:</strong> {WATER_LEVEL.MAX}m</span>
        </div>
      </div>

      {/* ---- 10. Config Info ---- */}
      <div style={styles.configCard}>
        <div style={styles.configItem}>XGBoost ML Model (Rainfall → Water Level)</div>
        <div style={styles.configItem}>Trained on Varanasi IMD Rainfall Data</div>
        <div style={styles.configItem}>Realistic elevation based on river proximity</div>
        <p style={styles.configNote}>Model features: Rainfall, Lag, Rolling Avg, Discharge, Season</p>
      </div>
    </div>
  );
}
