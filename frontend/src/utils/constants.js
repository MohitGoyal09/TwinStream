// Varanasi coordinates (Updated to match building data location)
export const VARANASI = {
  LONGITUDE: 82.9943,
  LATITUDE: 25.3770,
  CAMERA_HEIGHT: 6000, // Higher to see terrain properly
  CAMERA_PITCH: -35,   // Less steep for better terrain view
};

// Water level thresholds (meters)
export const WATER_LEVEL = {
  MIN: 110,
  MAX: 130,
  DEFAULT: 115,
  STEP: 0.1,
};

// Risk thresholds relative to ground elevation
export const RISK = {
  AT_RISK_THRESHOLD: 0,   // water at ground level
  FLOODED_THRESHOLD: 3,    // water 3m above ground
  // SUBMERGED: water above building height
};

// Global status thresholds (absolute water level)
export const STATUS_THRESHOLDS = {
  SAFE_MAX: 112,
  AT_RISK_MAX: 118,
};

// Building heights by category (meters)
export const BUILDING_HEIGHTS = {
  COMMERCIAL: 20,
  RESIDENTIAL: 9,
  DEFAULT: 12,
};

// Base elevation range for simulated ground heights
export const ELEVATION = {
  BASE: 115,
  RANGE: 3, // variation in meters (115-118m)
};

// Risk colors (CSS)
export const RISK_COLORS = {
  SAFE: '#22c55e',
  AT_RISK: '#eab308',
  FLOODED: '#f97316',
  SUBMERGED: '#ef4444',
  RIVER: '#3b82f6',
  ENCROACHMENT: '#facc15',
  ENCROACHMENT_FILL: '#dc2626',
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
  BUILDINGS: '/buildings_all.geojson',
  RIVER: '/river.geojson',
  ENCROACHMENTS: '/encroachments.geojson',
};

// API
export const API_URL = 'http://localhost:5000';
export const PREDICT_TIMEOUT = 10000;
