import React, { useEffect, useRef, useCallback } from 'react';
import { useCesium } from 'resium';
import * as Cesium from 'cesium';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const ELEVATION_BASE = 115;
const BUILDING_HEIGHT_COMMERCIAL = 20;
const BUILDING_HEIGHT_RESIDENTIAL = 9;
const BUILDING_HEIGHT_DEFAULT = 12;
const STATS_INTERVAL_MS = 500;

// Pre-computed Cesium colors (avoid re-creating on every callback tick)
const COLOR_SAFE = Cesium.Color.fromCssColorString('#22c55e').withAlpha(0.8);
const COLOR_AT_RISK = Cesium.Color.fromCssColorString('#eab308').withAlpha(0.8);
const COLOR_FLOODED = Cesium.Color.fromCssColorString('#f97316').withAlpha(0.8);
const COLOR_SUBMERGED = Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.8);
const COLOR_RIVER = Cesium.Color.fromCssColorString('#3b82f6').withAlpha(0.6);
const COLOR_ENCROACHMENT_FILL = Cesium.Color.fromCssColorString('#dc2626').withAlpha(0.3);
const COLOR_ENCROACHMENT_OUTLINE = Cesium.Color.fromCssColorString('#facc15');

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Deterministic hash from an entity ID string.
 * Returns a signed 32-bit integer.
 */
function hashEntityId(entityId) {
  if (!entityId) return 0;
  return entityId.split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0);
}

/**
 * Derive a ground elevation from an entity ID.
 * Produces values in the range [115, 118) meters.
 */
function groundElevationFromId(entityId) {
  const hash = hashEntityId(entityId);
  return ELEVATION_BASE + (Math.abs(hash) % 30) / 10;
}

/**
 * Choose a building height based on the CATEGORY property.
 */
function buildingHeightFromCategory(category) {
  if (!category) return BUILDING_HEIGHT_DEFAULT;
  const upper = String(category).toUpperCase();
  if (upper.includes('COMMERCIAL')) return BUILDING_HEIGHT_COMMERCIAL;
  if (upper.includes('RESIDENTIAL')) return BUILDING_HEIGHT_RESIDENTIAL;
  return BUILDING_HEIGHT_DEFAULT;
}

/**
 * Return the risk classification string.
 */
function classifyRisk(waterAboveGround, buildingHeight) {
  if (waterAboveGround <= 0) return 'SAFE';
  if (waterAboveGround < 3) return 'AT_RISK';
  if (waterAboveGround < buildingHeight) return 'FLOODED';
  return 'SUBMERGED';
}

/**
 * Map a risk classification to a pre-computed Cesium.Color.
 */
function colorForRisk(risk) {
  switch (risk) {
    case 'SAFE': return COLOR_SAFE;
    case 'AT_RISK': return COLOR_AT_RISK;
    case 'FLOODED': return COLOR_FLOODED;
    case 'SUBMERGED': return COLOR_SUBMERGED;
    default: return COLOR_SAFE;
  }
}

/**
 * Map a risk classification to a human-readable label.
 */
function labelForRisk(risk) {
  switch (risk) {
    case 'SAFE': return 'SAFE';
    case 'AT_RISK': return 'AT RISK';
    case 'FLOODED': return 'FLOODED';
    case 'SUBMERGED': return 'SUBMERGED';
    default: return 'SAFE';
  }
}

/**
 * Map a risk classification to a CSS color string for the popup.
 */
function cssColorForRisk(risk) {
  switch (risk) {
    case 'SAFE': return '#22c55e';
    case 'AT_RISK': return '#eab308';
    case 'FLOODED': return '#f97316';
    case 'SUBMERGED': return '#ef4444';
    default: return '#22c55e';
  }
}

// ---------------------------------------------------------------------------
// BuildingLayer
// ---------------------------------------------------------------------------

export const BuildingLayer = React.memo(function BuildingLayer({ data, waterLevelRef, onStatsUpdate }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);
  const statsIntervalRef = useRef(null);
  const buildingMetaRef = useRef([]); // { groundElevation, buildingHeight }

  // Stable callback that reads buildingMetaRef and waterLevelRef to compute stats.
  const computeStats = useCallback(() => {
    const meta = buildingMetaRef.current;
    if (!meta || meta.length === 0) return;

    const waterLevel = waterLevelRef.current;
    let safe = 0;
    let atRisk = 0;
    let flooded = 0;
    let submerged = 0;

    for (let i = 0; i < meta.length; i++) {
      const { groundElevation, buildingHeight } = meta[i];
      const waterAboveGround = waterLevel - groundElevation;
      const risk = classifyRisk(waterAboveGround, buildingHeight);
      switch (risk) {
        case 'SAFE': safe++; break;
        case 'AT_RISK': atRisk++; break;
        case 'FLOODED': flooded++; break;
        case 'SUBMERGED': submerged++; break;
        default: break;
      }
    }

    if (typeof onStatsUpdate === 'function') {
      onStatsUpdate({ safe, atRisk, flooded, submerged });
    }
  }, [waterLevelRef, onStatsUpdate]);

  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;

    let cancelled = false;

    const load = async () => {
      // Remove any previously loaded data source from a prior render.
      if (dataSourceRef.current && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {
          // Ignore removal errors on stale references.
        }
        dataSourceRef.current = null;
      }

      try {
        console.log('[BuildingLayer] Loading GeoJSON data...', data?.features?.length, 'features');
        const dataSource = await Cesium.GeoJsonDataSource.load(data, {
          clampToGround: false,
        });

        if (cancelled || viewer.isDestroyed()) {
          // Component unmounted or viewer destroyed while we were loading.
          return;
        }

        await viewer.dataSources.add(dataSource);
        dataSourceRef.current = dataSource;
        console.log('[BuildingLayer] DataSource added to viewer');

        const entities = dataSource.entities.values;
        console.log('[BuildingLayer] Processing', entities.length, 'entities');
        const metaList = [];

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          // Read category property
          const category = entity.properties?.CATEGORY?.getValue?.() || null;
          const buildingHeight = buildingHeightFromCategory(category);
          const groundElevation = groundElevationFromId(entity.id);

          metaList.push({ groundElevation, buildingHeight });

          // ---- Polygon geometry ----
          // Fix: Position buildings at their calculated ground elevation (~115m) match water level
          entity.polygon.height = groundElevation;
          entity.polygon.extrudedHeight = groundElevation + buildingHeight;
          entity.polygon.outline = true;
          entity.polygon.outlineColor = Cesium.Color.BLACK;
          entity.polygon.outlineWidth = 1;
          entity.polygon.shadows = Cesium.ShadowMode.DISABLED;

          // ---- Dynamic material color (reads waterLevelRef each frame) ----
          // Capture per-entity values to avoid closure over loop variables.
          const ge = groundElevation;
          const bh = buildingHeight;

          entity.polygon.material = new Cesium.ColorMaterialProperty(
            new Cesium.CallbackProperty(() => {
              const waterAboveGround = waterLevelRef.current - ge;
              return colorForRisk(classifyRisk(waterAboveGround, bh));
            }, false)
          );

          // ---- Dynamic HTML description popup ----
          const categoryLabel = category || 'BUILDING';

          entity.description = new Cesium.CallbackProperty(() => {
            const currentWaterLevel = waterLevelRef.current;
            const waterAboveGround = currentWaterLevel - ge;
            const risk = classifyRisk(waterAboveGround, bh);
            const riskLabel = labelForRisk(risk);
            const riskColor = cssColorForRisk(risk);

            return `
              <div style="padding:10px;font-family:sans-serif;">
                <h3 style="margin:0 0 8px 0;">${categoryLabel}</h3>
                <p style="margin:4px 0;"><strong>Height:</strong> ${bh}m</p>
                <p style="margin:4px 0;"><strong>Ground Elevation:</strong> ${ge.toFixed(1)}m</p>
                <p style="margin:4px 0;"><strong>Risk Level:</strong> <span style="color:${riskColor};font-weight:bold;">${riskLabel}</span></p>
                <p style="margin:4px 0;"><strong>Water Above Ground:</strong> ${waterAboveGround.toFixed(1)}m</p>
                <p style="margin:4px 0;"><strong>Water Level:</strong> ${currentWaterLevel.toFixed(1)}m</p>
              </div>
            `;
          }, false);
        }

        buildingMetaRef.current = metaList;
        console.log('[BuildingLayer] Styling complete for', metaList.length, 'buildings');

        // Compute initial stats.
        computeStats();

        // Set up recurring stats recomputation so the UI stays in sync as the
        // water-level slider moves (waterLevelRef changes between renders).
        if (statsIntervalRef.current) {
          clearInterval(statsIntervalRef.current);
        }
        statsIntervalRef.current = setInterval(computeStats, STATS_INTERVAL_MS);
      } catch (err) {
        if (!cancelled) {
          console.error('[BuildingLayer] Failed to load GeoJSON:', err);
        }
      }
    };

    load();

    return () => {
      cancelled = true;

      if (statsIntervalRef.current) {
        clearInterval(statsIntervalRef.current);
        statsIntervalRef.current = null;
      }

      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {
          // Viewer may already be torn down.
        }
        dataSourceRef.current = null;
      }

      buildingMetaRef.current = [];
    };
  }, [viewer, data, waterLevelRef, computeStats]);

  return null;
});

BuildingLayer.displayName = 'BuildingLayer';

// ---------------------------------------------------------------------------
// RiverLayer
// ---------------------------------------------------------------------------

export const RiverLayer = React.memo(function RiverLayer({ data, waterLevelRef }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);

  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;

    let cancelled = false;

    const load = async () => {
      // Clean up previous data source.
      if (dataSourceRef.current && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {
          // Ignore.
        }
        dataSourceRef.current = null;
      }

      try {
        const dataSource = await Cesium.GeoJsonDataSource.load(data, {
          clampToGround: false,
        });

        if (cancelled || viewer.isDestroyed()) return;

        await viewer.dataSources.add(dataSource);
        dataSourceRef.current = dataSource;

        const entities = dataSource.entities.values;

        // Shared callback properties so every river polygon shares the same
        // height references (they all move together).
        const heightProperty = new Cesium.CallbackProperty(() => {
          return waterLevelRef.current - 3;
        }, false);

        const extrudedHeightProperty = new Cesium.CallbackProperty(() => {
          return waterLevelRef.current;
        }, false);

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          entity.polygon.height = heightProperty;
          entity.polygon.extrudedHeight = extrudedHeightProperty;
          entity.polygon.material = COLOR_RIVER;
          entity.polygon.outline = false;
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[RiverLayer] Failed to load GeoJSON:', err);
        }
      }
    };

    load();

    return () => {
      cancelled = true;

      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {
          // Ignore.
        }
        dataSourceRef.current = null;
      }
    };
  }, [viewer, data, waterLevelRef]);

  return null;
});

RiverLayer.displayName = 'RiverLayer';

// ---------------------------------------------------------------------------
// EncroachmentLayer
// ---------------------------------------------------------------------------

export const EncroachmentLayer = React.memo(function EncroachmentLayer({ data }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);

  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;

    let cancelled = false;

    const load = async () => {
      // Clean up previous data source.
      if (dataSourceRef.current && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {
          // Ignore.
        }
        dataSourceRef.current = null;
      }

      try {
        const dataSource = await Cesium.GeoJsonDataSource.load(data, {
          clampToGround: false,
        });

        if (cancelled || viewer.isDestroyed()) return;

        await viewer.dataSources.add(dataSource);
        dataSourceRef.current = dataSource;

        const entities = dataSource.entities.values;

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          // Fix: Position encroachments at ground level (~115m)
          entity.polygon.height = ELEVATION_BASE;
          entity.polygon.extrudedHeight = ELEVATION_BASE + 3;
          entity.polygon.material = COLOR_ENCROACHMENT_FILL;
          entity.polygon.outline = true;
          entity.polygon.outlineColor = COLOR_ENCROACHMENT_OUTLINE;
          entity.polygon.outlineWidth = 2;
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[EncroachmentLayer] Failed to load GeoJSON:', err);
        }
      }
    };

    load();

    return () => {
      cancelled = true;

      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {
          // Ignore.
        }
        dataSourceRef.current = null;
      }
    };
  }, [viewer, data]);

  return null;
});

EncroachmentLayer.displayName = 'EncroachmentLayer';
