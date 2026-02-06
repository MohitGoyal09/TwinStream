import { RISK, STATUS_THRESHOLDS, RISK_COLORS, BUILDING_HEIGHTS, ELEVATION } from './constants';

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
 */
export function getGlobalStatus(waterLevel) {
  if (waterLevel > STATUS_THRESHOLDS.AT_RISK_MAX) return 'FLOODED';
  if (waterLevel > STATUS_THRESHOLDS.SAFE_MAX) return 'AT RISK';
  return 'SAFE';
}

/**
 * Get global status color.
 */
export function getGlobalStatusColor(waterLevel) {
  const status = getGlobalStatus(waterLevel);
  if (status === 'FLOODED') return RISK_COLORS.SUBMERGED;
  if (status === 'AT RISK') return RISK_COLORS.FLOODED;
  return RISK_COLORS.SAFE;
}

/**
 * Determine building height from category string.
 */
export function getBuildingHeight(category) {
  if (!category) return BUILDING_HEIGHTS.DEFAULT;
  const upper = category.toUpperCase();
  if (upper.includes('COMMERCIAL')) return BUILDING_HEIGHTS.COMMERCIAL;
  if (upper.includes('RESIDENTIAL')) return BUILDING_HEIGHTS.RESIDENTIAL;
  return BUILDING_HEIGHTS.DEFAULT;
}

/**
 * Generate a deterministic ground elevation for a building based on its ID.
 * Simulates terrain variation without actual terrain data.
 */
export function getGroundElevation(entityId) {
  const hash = entityId
    ? entityId.split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0)
    : 0;
  return ELEVATION.BASE + ((Math.abs(hash) % (ELEVATION.RANGE * 10)) / 10);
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
    const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
    onChange(start + (end - start) * eased);

    if (progress < 1) {
      rafId = requestAnimationFrame(tick);
    }
  };

  rafId = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(rafId);
}
