import { RISK, STATUS_THRESHOLDS, RISK_COLORS, BUILDING_HEIGHTS, ELEVATION, HYDROLOGY } from './constants';

/**
 * Calculate risk level for a building based on water level and ground elevation.
 * Returns: 'SAFE' | 'AT_RISK' | 'FLOODED' | 'SUBMERGED'
 */
export function getBuildingRisk(waterLevel, groundElevation, buildingHeight) {
  const waterAboveGround = waterLevel - groundElevation;

  if (waterAboveGround <= RISK.AT_RISK_THRESHOLD) return 'SAFE';
  if (waterAboveGround < RISK.FLOODED_THRESHOLD) return 'AT_RISK';
  if (waterAboveGround < buildingHeight) return 'FLOODED';
  return 'SUBMERGED';
}

/**
 * Get CSS color string for a risk level.
 */
export function getRiskColor(riskLevel) {
  return RISK_COLORS[riskLevel] || RISK_COLORS.SAFE;
}

/**
 * Get global risk status based on absolute water level.
 * Aligned with CWC danger level for Varanasi (71.26m).
 */
export function getGlobalStatus(waterLevel) {
  if (waterLevel > STATUS_THRESHOLDS.AT_RISK_MAX) return 'FLOODED';
  if (waterLevel > STATUS_THRESHOLDS.ELEVATED_MAX) return 'AT RISK';
  if (waterLevel > STATUS_THRESHOLDS.SAFE_MAX) return 'ELEVATED';
  return 'SAFE';
}

/**
 * Get global status color.
 */
export function getGlobalStatusColor(waterLevel) {
  const status = getGlobalStatus(waterLevel);
  if (status === 'FLOODED') return RISK_COLORS.SUBMERGED;
  if (status === 'AT RISK') return RISK_COLORS.FLOODED;
  if (status === 'ELEVATED') return RISK_COLORS.AT_RISK;
  return RISK_COLORS.SAFE;
}

/**
 * Determine building height from category string (fallback when b_height unavailable).
 */
export function getBuildingHeight(category) {
  if (!category) return BUILDING_HEIGHTS.DEFAULT;
  const upper = category.toUpperCase();
  if (upper.includes('COMMERCIAL')) return BUILDING_HEIGHTS.COMMERCIAL;
  if (upper.includes('RESIDENTIAL')) return BUILDING_HEIGHTS.RESIDENTIAL;
  return BUILDING_HEIGHTS.DEFAULT;
}

/**
 * Fallback ground elevation from entity ID (legacy).
 */
export function getGroundElevation(entityId) {
  const hash = entityId
    ? entityId.split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)
    : 0;
  return ELEVATION.BASE + ((Math.abs(hash) % (ELEVATION.RANGE * 10)) / 10);
}

/**
 * Convert absolute water level to height above riverbed.
 */
export function getWaterDepth(waterLevel) {
  return Math.max(0, waterLevel - HYDROLOGY.RIVER_BED);
}

/**
 * Check if water level has crossed CWC danger level.
 */
export function isAboveDangerLevel(waterLevel) {
  return waterLevel > HYDROLOGY.DANGER_LEVEL;
}

/**
 * Animate a value from start to end over duration ms with ease-out cubic.
 * Calls onChange on each frame, returns a cancel function.
 */
export function animateValue(start, end, duration, onChange) {
  const startTime = Date.now();
  let rafId;

  const tick = () => {
    const elapsed = Date.now() - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    onChange(start + (end - start) * eased);

    if (progress < 1) {
      rafId = requestAnimationFrame(tick);
    }
  };

  rafId = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafId);
}
