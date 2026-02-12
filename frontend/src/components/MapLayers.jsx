import React, { useEffect, useRef, useCallback } from 'react';
import { useCesium } from 'resium';
import * as Cesium from 'cesium';

// ═══════════════════════════════════════════════════════════════════════
// Performance-Optimized Constants
// ═══════════════════════════════════════════════════════════════════════
const BUILDING_HEIGHT_DEFAULT = 12;
const STATS_THROTTLE_MS = 500;   // Update sidebar stats every 500ms max

// ─── 6-Band Color Spectrum ──────────────────────────────────────────
// Pre-allocated Cesium Color objects — stable references for === checks
const BAND_COLORS = [
  Cesium.Color.fromCssColorString('#15803d').withAlpha(1.0), // 0: SAFE_HIGH  (>5m above water)
  Cesium.Color.fromCssColorString('#22c55e').withAlpha(1.0), // 1: SAFE_MID   (2-5m above)
  Cesium.Color.fromCssColorString('#84cc16').withAlpha(1.0), // 2: SAFE_LOW   (<2m above)
  Cesium.Color.fromCssColorString('#eab308').withAlpha(1.0), // 3: AT_RISK    (0-3m flooded)
  Cesium.Color.fromCssColorString('#f97316').withAlpha(1.0), // 4: FLOODED    (3m – building height)
  Cesium.Color.fromCssColorString('#ef4444').withAlpha(1.0), // 5: SUBMERGED  (above building)
];

// Band → stats bucket mapping  (0,1,2 → safe; 3 → atRisk; 4 → flooded; 5 → submerged)
const BAND_STATS = [0, 0, 0, 1, 2, 3]; // index into [safe, atRisk, flooded, submerged]

/** Classify a building into one of 6 color bands (inlined for speed) */
function getBand(waterAboveGround, buildingHeight) {
  if (waterAboveGround <= 0) {
    const dist = -waterAboveGround;
    if (dist >= 5) return 0;  // SAFE_HIGH
    if (dist >= 2) return 1;  // SAFE_MID
    return 2;                 // SAFE_LOW
  }
  if (waterAboveGround < 3) return 3;                  // AT_RISK
  if (waterAboveGround < buildingHeight) return 4;      // FLOODED
  return 5;                                             // SUBMERGED
}

// ─── GeoJSON Property Helpers ───────────────────────────────────────
function getPropValue(prop) {
  if (prop && typeof prop.getValue === 'function') {
    return prop.getValue(Cesium.JulianDate.now());
  }
  return prop;
}

function parseBuildingProperties(props) {
  const mean = getPropValue(props?._mean);
  const bHeight = getPropValue(props?.b_height);
  const top = getPropValue(props?.top_elev);
  const cat = getPropValue(props?.CATEGORY);
  const name = getPropValue(props?.NAME);

  const groundElevation = !isNaN(parseFloat(mean)) ? parseFloat(mean) : 75;
  const buildingHeight = !isNaN(parseFloat(bHeight)) ? parseFloat(bHeight) : BUILDING_HEIGHT_DEFAULT;
  const topElev = !isNaN(parseFloat(top)) ? parseFloat(top) : (groundElevation + buildingHeight);

  return { groundElevation, buildingHeight, topElev, category: cat ?? 'BUILDING', name: name ?? null };
}

/** Compute centroid of a polygon entity for point rendering */
function getCentroid(entity) {
  if (!entity.polygon || !entity.polygon.hierarchy) return null;
  const hierarchy = entity.polygon.hierarchy.getValue(Cesium.JulianDate.now());
  const positions = Array.isArray(hierarchy) ? hierarchy : hierarchy.positions;
  if (!positions || positions.length === 0) return null;
  
  return Cesium.BoundingSphere.fromPoints(positions).center;
}


// ═══════════════════════════════════════════════════════════════════════
// BuildingLayer — Optimized for 45k+ entities
// ═══════════════════════════════════════════════════════════════════════
//
// Key optimizations:
// 1. Band-based tracking: only writes to Cesium entity when risk band changes
// 2. RAF for instant detection, band tracking for minimal Cesium writes
// 3. No outlines (saves ~45k extra GPU draw calls)
// 4. Explicit scene.requestRender() instead of continuous rendering
// 5. Stats throttled to 500ms
// 6. Point mode toggle for low-end devices
// ═══════════════════════════════════════════════════════════════════════
export const BuildingLayer = React.memo(function BuildingLayer({ 
  data, 
  waterLevelRef, 
  onStatsUpdate, 
  usePoints = true 
}) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);
  const metaRef = useRef([]);       // [{groundElev, bHeight, entity, lastBand}]
  const lastLevelRef = useRef(null);
  const lastStatsTime = useRef(0);
  const rafRef = useRef(null);

  // Fresh callback ref
  const onStatsRef = useRef(onStatsUpdate);
  useEffect(() => { onStatsRef.current = onStatsUpdate; }, [onStatsUpdate]);

  // ─── Core update function ─────────────────────────────────────────
  const updateAll = useCallback((lvl, forceStats = false) => {
    const metas = metaRef.current;
    if (!metas.length) return;

    const now = Date.now();
    const doStats = forceStats || (now - lastStatsTime.current > STATS_THROTTLE_MS);

    let changed = 0;
    const counts = [0, 0, 0, 0]; // [safe, atRisk, flooded, submerged]

    for (let i = 0, len = metas.length; i < len; i++) {
      const m = metas[i];
      const wag = lvl - m.groundElev;
      const band = getBand(wag, m.bHeight);

      // Only touch Cesium when band changed (avoids 97%+ of writes)
      if (band !== m.lastBand) {
        m.lastBand = band;
        const color = BAND_COLORS[band];
        
        // Update both graphics (only one is visible, but state must be consistent)
        if (m.entity.polygon) m.entity.polygon.material = color;
        if (m.entity.point) m.entity.point.color = color;
        
        changed++;
      }

      if (doStats) {
        counts[BAND_STATS[band]]++;
      }
    }

    if (doStats && onStatsRef.current) {
      onStatsRef.current({
        safe: counts[0],
        atRisk: counts[1],
        flooded: counts[2],
        submerged: counts[3],
      });
      lastStatsTime.current = now;
    }

    // Always request render when water level changed (even if no bands crossed)
    if (viewer && !viewer.isDestroyed()) {
      viewer.scene.requestRender();
    }
  }, [viewer]);

  // ─── 1. Load GeoJSON ──────────────────────────────────────────────
  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;
    let cancelled = false;

    const load = async () => {
      // Cleanup
      if (dataSourceRef.current) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
        dataSourceRef.current = null;
      }

      try {
        console.log('[BuildingLayer] Loading', data?.features?.length, 'features…');
        const t0 = performance.now();

        const ds = await Cesium.GeoJsonDataSource.load(data, { clampToGround: false });
        if (cancelled || viewer.isDestroyed()) return;

        await viewer.dataSources.add(ds);
        dataSourceRef.current = ds;
        ds.clustering.enabled = false;  // Must see individual polygons

        const entities = ds.entities.values;
        const metas = new Array(entities.length); // Pre-allocate
        let metaCount = 0;
        const initLevel = waterLevelRef.current;

        for (let i = 0, len = entities.length; i < len; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          const props = parseBuildingProperties(entity.properties || {});
          const wag = initLevel - props.groundElevation;
          const band = getBand(wag, props.buildingHeight);

          // Store compact meta (avoid allocating extra objects)
          metas[metaCount++] = {
            groundElev: props.groundElevation,
            bHeight: props.buildingHeight,
            entity,
            lastBand: band,
          };

          // Set geometry + initial color (NO outline = huge GPU savings)
          entity.polygon.height = props.groundElevation;
          entity.polygon.extrudedHeight = props.topElev;
          entity.polygon.outline = false;          // ← KEY: disables 45k extra draw calls
          entity.polygon.shadows = Cesium.ShadowMode.DISABLED;
          entity.polygon.material = BAND_COLORS[band];
          entity.polygon.show = !usePoints; // Initial state

          // Create Point Graphic for centroid rendering
          const center = getCentroid(entity);
          if (center) {
            entity.position = center;
            entity.point = new Cesium.PointGraphics({
              color: BAND_COLORS[band],
              pixelSize: 10,  // Big enough to see clearly
              outlineColor: Cesium.Color.BLACK.withAlpha(0.6),
              outlineWidth: 1,
              show: usePoints,
              heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
              disableDepthTestDistance: Number.POSITIVE_INFINITY,
            });
          }
        }

        // Trim to actual count
        metas.length = metaCount;
        metaRef.current = metas;
        lastLevelRef.current = initLevel;

        // Initial stats
        updateAll(initLevel, true);

        console.log(`[BuildingLayer] Loaded ${metaCount} buildings in ${(performance.now() - t0).toFixed(0)}ms`);
      } catch (err) {
        if (!cancelled) console.error('[BuildingLayer] Failed:', err);
      }
    };

    load();

    return () => {
      cancelled = true;
      // NOTE: Do NOT cancel rafRef here — it's managed by the RAF effect (below)
      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
      }
      dataSourceRef.current = null;
      metaRef.current = [];
    };
  }, [viewer, data, updateAll]);

  // ─── 2. RAF loop — instant detection, band-tracked writes ──────────
  // The RAF tick is O(1) when nothing changed. When waterLevel changes,
  // updateAll loops 45k buildings but only writes to the ~3-5% that
  // actually cross a band boundary — keeping Cesium updates minimal.
  useEffect(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const tick = () => {
      const lvl = waterLevelRef.current;
      if (lvl !== lastLevelRef.current) {
        updateAll(lvl);
        lastLevelRef.current = lvl;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); rafRef.current = null; };
  }, [updateAll, waterLevelRef]);

  // ─── 3. Toggle Render Mode ─────────────────────────────────────────
  useEffect(() => {
    if (!dataSourceRef.current) return;
    const entities = dataSourceRef.current.entities.values;
    
    console.log(`[BuildingLayer] Switching to ${usePoints ? 'POINT' : 'POLYGON'} mode`);
    
    for (let i = 0; i < entities.length; i++) {
        const e = entities[i];
        if (e.polygon) e.polygon.show = !usePoints;
        if (e.point) e.point.show = usePoints;
    }
    viewer.scene.requestRender();
  }, [usePoints, viewer]);

  return null;
});
BuildingLayer.displayName = 'BuildingLayer';


// ═══════════════════════════════════════════════════════════════════════
// RiverLayer — Blue water surface with depth-based color
// ═══════════════════════════════════════════════════════════════════════
const RIVER_BED = 55; // River bottom (below actual bed for visual depth)

// Pre-allocated river colors by depth (0-42m range)
const RIVER_DEPTH_COLORS = [];
for (let d = 0; d <= 42; d++) {
  // Shallow: lighter blue, transparent | Deep: darker blue, opaque
  const alpha = Math.min(0.5 + d * 0.012, 0.85);
  const r = Math.max(0, 0.23 - d * 0.004);
  const g = Math.max(0.2, 0.51 - d * 0.005);
  const b = Math.min(1.0, 0.85 + d * 0.003);
  RIVER_DEPTH_COLORS.push(new Cesium.Color(r, g, b, alpha));
}

const RIVER_OUTLINE_COLOR = Cesium.Color.fromCssColorString('#1d4ed8').withAlpha(0.8);

export const RiverLayer = React.memo(function RiverLayer({ data, waterLevelRef }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);
  const lastLevelRef = useRef(null);

  // Load (once)
  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;
    let cancelled = false;

    const load = async () => {
      if (dataSourceRef.current) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
        dataSourceRef.current = null;
      }

      try {
        const ds = await Cesium.GeoJsonDataSource.load(data, { clampToGround: false });
        if (cancelled || viewer.isDestroyed()) return;
        await viewer.dataSources.add(ds);
        dataSourceRef.current = ds;

        const wl = waterLevelRef.current;
        const depth = wl - RIVER_BED;
        const colorIdx = Math.min(Math.max(Math.floor(depth), 0), RIVER_DEPTH_COLORS.length - 1);
        
        const entities = ds.entities.values;
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;
          entity.polygon.height = RIVER_BED;
          entity.polygon.extrudedHeight = wl;
          entity.polygon.material = RIVER_DEPTH_COLORS[colorIdx];
          entity.polygon.outline = true;
          entity.polygon.outlineColor = RIVER_OUTLINE_COLOR;
          entity.polygon.outlineWidth = 2;
        }
        lastLevelRef.current = wl;
      } catch (err) {
        if (!cancelled) console.error('[RiverLayer] Failed:', err);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
      }
      dataSourceRef.current = null;
    };
  }, [viewer, data]);

  // RAF poll (river has very few entities — fast)
  useEffect(() => {
    let rafId;
    const tick = () => {
      const wl = waterLevelRef.current;
      if (wl !== lastLevelRef.current && dataSourceRef.current) {
        const depth = wl - RIVER_BED;
        const colorIdx = Math.min(Math.max(Math.floor(depth), 0), RIVER_DEPTH_COLORS.length - 1);
        
        const entities = dataSourceRef.current.entities.values;
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;
          entity.polygon.extrudedHeight = wl;
          entity.polygon.material = RIVER_DEPTH_COLORS[colorIdx];
        }
        lastLevelRef.current = wl;
        if (viewer && !viewer.isDestroyed()) viewer.scene.requestRender();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [viewer, waterLevelRef]);

  return null;
});
RiverLayer.displayName = 'RiverLayer';


// ═══════════════════════════════════════════════════════════════════════
// EncroachmentLayer — Static overlay (no updates needed)
// ═══════════════════════════════════════════════════════════════════════
export const EncroachmentLayer = React.memo(function EncroachmentLayer({ data }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);

  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;
    let cancelled = false;

    const load = async () => {
      if (dataSourceRef.current && !viewer.isDestroyed()) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
        dataSourceRef.current = null;
      }

      try {
        const ds = await Cesium.GeoJsonDataSource.load(data, { clampToGround: false });
        if (cancelled || viewer.isDestroyed()) return;
        await viewer.dataSources.add(ds);
        dataSourceRef.current = ds;

        const entities = ds.entities.values;
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;
          entity.polygon.height = 75;
          entity.polygon.extrudedHeight = 78;
          entity.polygon.material = Cesium.Color.fromCssColorString('#dc2626').withAlpha(0.3);
          entity.polygon.outline = false;
        }
      } catch (err) {
        if (!cancelled) console.error('[EncroachmentLayer] Failed:', err);
      }
    };

    load();

    return () => {
      cancelled = true;
      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
        dataSourceRef.current = null;
      }
    };
  }, [viewer, data]);

  return null;
});
EncroachmentLayer.displayName = 'EncroachmentLayer';
