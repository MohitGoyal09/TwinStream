import React, { useEffect, useRef } from 'react';
import { useCesium } from 'resium';
import * as Cesium from 'cesium';

const FLOOD_EXTENT_MIN_LEVEL = 76;
const UPDATE_INTERVAL_MS = 200;

// Pre-allocate flood colors at different alpha levels to avoid GC pressure
// Alpha range: 0.45 → 0.60 in steps of ~0.03 per meter of depth
const FLOOD_COLORS = [];
for (let alpha = 0; alpha <= 100; alpha++) {
  const a = Math.min(0.45 + (alpha * 0.02), 0.6);
  FLOOD_COLORS.push(Cesium.Color.fromCssColorString('#2563eb').withAlpha(a));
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

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;
          entity.polygon.height = FLOOD_EXTENT_MIN_LEVEL;
          entity.polygon.extrudedHeight = FLOOD_EXTENT_MIN_LEVEL;
          entity.polygon.outline = false;  // Save GPU
          entity.polygon.shadows = Cesium.ShadowMode.DISABLED;
        }

        lastLevelRef.current = waterLevelRef.current;
      } catch (err) {
        if (!cancelled) console.error('[FloodExtentLayer] Failed:', err);
      }
    };

    load();

    // Polling interval
    const intervalId = setInterval(() => {
      if (!dataSourceRef.current || viewer.isDestroyed()) return;

      const lvl = waterLevelRef.current;
      if (lvl === lastLevelRef.current) return;

      const entities = dataSourceRef.current.entities.values;
      const isVisible = lvl >= FLOOD_EXTENT_MIN_LEVEL;

      for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        if (!entity.polygon) continue;

        if (isVisible) {
          const depth = lvl - FLOOD_EXTENT_MIN_LEVEL;
          // Use pre-allocated color (clamp index to array bounds)
          const colorIdx = Math.min(Math.max(Math.floor(depth), 0), FLOOD_COLORS.length - 1);
          entity.polygon.extrudedHeight = lvl;
          entity.polygon.material = FLOOD_COLORS[colorIdx];
        } else {
          entity.polygon.extrudedHeight = FLOOD_EXTENT_MIN_LEVEL;
          entity.polygon.material = Cesium.Color.TRANSPARENT;
        }
      }

      lastLevelRef.current = lvl;
      viewer.scene.requestRender();
    }, UPDATE_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try { viewer.dataSources.remove(dataSourceRef.current, true); } catch (_) {}
      }
      dataSourceRef.current = null;
    };
  }, [viewer, data, waterLevelRef]);

  return null;
});

FloodExtentLayer.displayName = 'FloodExtentLayer';
