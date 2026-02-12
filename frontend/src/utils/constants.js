// =============================================================================
// Varanasi Flood Prediction — Constants
// =============================================================================
// The new XGBoost model predicts water level in meters above riverbed (~58m).
// Output is converted to absolute elevation (58 + predicted).
// Typical range: 59m (dry) → 78m+ (severe flood).
// CWC danger level at Varanasi: 71.26m
// =============================================================================

// Varanasi coordinates (matches building data near river basin)
export const VARANASI = {
  LONGITUDE: 82.93,
  LATITUDE: 25.18,
  CAMERA_HEIGHT: 8000,
  CAMERA_PITCH: -35,
};

// Water level thresholds (absolute meters above sea level)
export const WATER_LEVEL = {
  MIN: 58,       // riverbed elevation
  MAX: 100,       // max flood level (increased for extreme simulation)
  DEFAULT: 61.5, // normal river level (~3.5m above bed)
  STEP: 0.1,
};

// Risk thresholds relative to ground elevation (for per-building risk)
export const RISK = {
  AT_RISK_THRESHOLD: 0,    // water at ground level
  FLOODED_THRESHOLD: 3,     // water 3m above ground
};

// Global status thresholds (absolute water level in meters)
// Based on CWC danger level for Varanasi: 71.26m
export const STATUS_THRESHOLDS = {
  SAFE_MAX: 66,        // below 66m → SAFE
  ELEVATED_MAX: 71.26, // below danger level → ELEVATED
  AT_RISK_MAX: 74,     // above danger level → AT RISK, above 74m → FLOODED
};

// Building heights by category (meters) — fallback when b_height missing
export const BUILDING_HEIGHTS = {
  COMMERCIAL: 20,
  RESIDENTIAL: 9,
  DEFAULT: 12,
};

// Base elevation range (legacy fallback)
export const ELEVATION = {
  BASE: 75,
  RANGE: 5,
};

// Risk colors (CSS)
export const RISK_COLORS = {
  SAFE: '#22c55e',
  AT_RISK: '#eab308',
  FLOODED: '#f97316',
  SUBMERGED: '#ef4444',
  RIVER: '#3b82f6',
  FLOOD_EXTENT: '#2563eb',
};

// Scenario presets: 7-day rainfall arrays (mm)
// Calibrated for ranges:
// Dry: ~56-59m | Normal: ~58-66m | Heavy: ~66-70.2m | Extreme: ~71.3-73.9m
export const SCENARIOS = {
  NORMAL: {
    label: 'Normal',
    rainfall: [5, 10, 8, 12, 6, 8, 7], // Avg ~8 -> ~61.9m
    description: 'Typical monsoon week (~62m)',
  },
  HEAVY: {
    label: 'Heavy Rain',
    rainfall: [40, 50, 60, 45, 55, 60, 50], // Avg ~51 -> ~67.1m
    description: 'Heavy sustained rainfall (~67m)',
  },
  CLOUDBURST: {
    label: 'Cloudburst',
    rainfall: [110, 130, 150, 180, 200, 160, 120], // Avg ~150 -> ~73.2m
    description: 'Extreme event (~73m)',
  },
  DRY: {
    label: 'Dry Season',
    rainfall: [0, 0, 0, 0, 1, 0, 0], // Avg ~0.1 -> ~58.6m
    description: 'Minimal rainfall (~58m)',
  },
};

// GeoJSON file paths
export const GEOJSON_FILES = {
  BUILDINGS: '/buildings_final.geojson',
  RIVER: '/river.geojson',
  FLOOD_EXTENT: '/flood_90.geojson',
};

// API
export const API_URL = 'http://localhost:5000';
export const PREDICT_TIMEOUT = 10000;

// Hydrological reference values
// Hydrological reference values
export const HYDROLOGY = {
  RIVER_BED: 58.0,             // riverbed elevation (m)
  WARNING_LEVEL: 70.262,       // Warning level (m)
  DANGER_LEVEL: 71.262,        // CWC Danger level (m)
  BANK_FULL: 71.262,
};
