import React, { useEffect, useRef } from 'react';
import { useCesium } from 'resium';
import * as Cesium from 'cesium';

// ═══════════════════════════════════════════════════════════════════════
// FloodExtentLayer — Graduated Flooding
// ═══════════════════════════════════════════════════════════════════════
//
// The flood polygon's BOTTOM sits at the river bed (58m).
// As waterLevel rises, extrudedHeight rises too.
// Cesium's terrain naturally hides the polygon wherever
// ground elevation > waterLevel — so the flooding GRADUALLY
// spreads outward from the river as the slider moves.
//
// Visual result:
//   58m → invisible (zero thickness)
//   62m → only deepest river channel shows blue
//   68m → river + low-lying floodplain
//   76m → significant spread into urban areas
//   86m → most of the area flooded
//  100m → everything submerged
// ═══════════════════════════════════════════════════════════════════════

const RIVER_BED = 58.0;       // Bottom of flood polygon (river bed)
const FLOOD_VISIBLE_ABOVE = 1; // Min meters above bed before we show anything

// Pre-allocated color spectrum: deeper water → darker/more opaque blue
// Index 0 = shallowest (~1m), index 41 = deepest (~42m)
const FLOOD_COLORS = [];
for (let d = 0; d <= 42; d++) {
  // Alpha: starts at 0.25 for shallow, ramps to 0.65 for deep
  const alpha = Math.min(0.25 + d * 0.015, 0.65);
  // Hue shifts slightly: shallow = lighter blue, deep = deeper blue
  const r = Math.max(0, 0.15 - d * 0.003);
  const g = Math.max(0, 0.39 - d * 0.005);
  const b = Math.min(1.0, 0.82 + d * 0.004);
  FLOOD_COLORS.push(new Cesium.Color(r, g, b, alpha));
}

export const FloodExtentLayer = React.memo(function FloodExtentLayer({ data, waterLevelRef }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);
  const lastLevelRef = useRef(null);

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

        const entities = ds.entities.values;
        console.log('[FloodExtentLayer] Loaded', entities.length, 'flood polygons');

        const initLevel = waterLevelRef.current;
        const initDepth = initLevel - RIVER_BED;

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          // Bottom at river bed — terrain hides it where ground > water
          entity.polygon.height = RIVER_BED;
          entity.polygon.extrudedHeight = initLevel;
          entity.polygon.outline = false;
          entity.polygon.shadows = Cesium.ShadowMode.DISABLED;

          // Set initial color based on depth
          if (initDepth >= FLOOD_VISIBLE_ABOVE) {
            const colorIdx = Math.min(Math.max(Math.floor(initDepth), 0), FLOOD_COLORS.length - 1);
            entity.polygon.material = FLOOD_COLORS[colorIdx];
          } else {
            entity.polygon.material = Cesium.Color.TRANSPARENT;
          }
        }

        lastLevelRef.current = initLevel;
      } catch (err) {
        if (!cancelled) console.error('[FloodExtentLayer] Failed:', err);
      }
    };

    load();

    // RAF polling for instant slider response
    let rafId;
    const tick = () => {
      if (!dataSourceRef.current || viewer.isDestroyed()) {
        rafId = requestAnimationFrame(tick);
        return;
      }

      const lvl = waterLevelRef.current;
      if (lvl !== lastLevelRef.current) {
        const entities = dataSourceRef.current.entities.values;
        const depth = lvl - RIVER_BED;

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          // Always set extruded height to water level
          // Terrain naturally masks where ground > water level
          entity.polygon.extrudedHeight = lvl;

          if (depth >= FLOOD_VISIBLE_ABOVE) {
            const colorIdx = Math.min(Math.max(Math.floor(depth), 0), FLOOD_COLORS.length - 1);
            entity.polygon.material = FLOOD_COLORS[colorIdx];
          } else {
            entity.polygon.material = Cesium.Color.TRANSPARENT;
          }
        }

        lastLevelRef.current = lvl;
        viewer.scene.requestRender();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
      }
      dataSourceRef.current = null;
    };
  }, [viewer, data, waterLevelRef]);

  return null;
});

FloodExtentLayer.displayName = 'FloodExtentLayer';
