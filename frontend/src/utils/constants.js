// Varanasi coordinates (matches new building data near river basin)
export const VARANASI = {
  LONGITUDE: 82.93,
  LATITUDE: 25.18,
  CAMERA_HEIGHT: 8000,
  CAMERA_PITCH: -35,
};

// Water level thresholds (meters) — real DEM elevations ~75-85m
export const WATER_LEVEL = {
  MIN: 70,
  MAX: 100,
  DEFAULT: 82,
  STEP: 0.1,
};

// Risk thresholds relative to ground elevation
export const RISK = {
  AT_RISK_THRESHOLD: 0,   // water at ground level
  FLOODED_THRESHOLD: 3,    // water 3m above ground
};

// Global status thresholds (absolute water level)
export const STATUS_THRESHOLDS = {
  SAFE_MAX: 80,
  AT_RISK_MAX: 88,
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
export const SCENARIOS = {
  NORMAL: { label: 'Normal', rainfall: [5, 8, 3, 12, 6, 4, 7], description: 'Typical monsoon week' },
  HEAVY: { label: 'Heavy Rain', rainfall: [40, 55, 70, 65, 80, 45, 60], description: 'Heavy sustained rainfall' },
  CLOUDBURST: { label: 'Cloudburst', rainfall: [10, 15, 120, 180, 200, 90, 50], description: 'Extreme cloudburst event' },
  DRY: { label: 'Dry Season', rainfall: [0, 0, 1, 0, 2, 0, 0], description: 'Minimal rainfall' },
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
