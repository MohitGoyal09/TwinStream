import React, { useEffect, useRef } from 'react';
import { useCesium } from 'resium';
import * as Cesium from 'cesium';

const FLOOD_EXTENT_MIN_LEVEL = 76;

export const FloodExtentLayer = React.memo(function FloodExtentLayer({ data, waterLevelRef }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);
  const updateRef = useRef({ lastLevel: null });

  useEffect(() => {
    if (!viewer || !data || viewer.isDestroyed()) return;

    let cancelled = false;

    const load = async () => {
      if (dataSourceRef.current && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {}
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
        console.log('[FloodExtentLayer] Loaded', entities.length, 'flood polygons');

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          entity.polygon.height = FLOOD_EXTENT_MIN_LEVEL;
          entity.polygon.extrudedHeight = FLOOD_EXTENT_MIN_LEVEL;
          entity.polygon.outline = true;
          entity.polygon.outlineColor = Cesium.Color.fromCssColorString('#1d4ed8').withAlpha(0.5);
          entity.polygon.outlineWidth = 1;
        }

        updateRef.current.lastLevel = waterLevelRef.current;
      } catch (err) {
        if (!cancelled) console.error('[FloodExtentLayer] Failed:', err);
      }
    };

    load();

    const intervalId = setInterval(() => {
      if (!dataSourceRef.current || viewer.isDestroyed()) return;

      const currentLevel = waterLevelRef.current;
      const lastLevel = updateRef.current.lastLevel;

      if (currentLevel !== lastLevel) {
        const entities = dataSourceRef.current.entities.values;
        const isVisible = currentLevel >= FLOOD_EXTENT_MIN_LEVEL;

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          if (isVisible) {
            const depth = currentLevel - FLOOD_EXTENT_MIN_LEVEL;
            const alpha = Math.min(0.45 + depth * 0.02, 0.6);
            entity.polygon.extrudedHeight = currentLevel;
            entity.polygon.material = Cesium.Color.fromCssColorString('#2563eb').withAlpha(alpha);
          } else {
            entity.polygon.extrudedHeight = FLOOD_EXTENT_MIN_LEVEL;
            entity.polygon.material = Cesium.Color.TRANSPARENT;
          }
        }

        updateRef.current.lastLevel = currentLevel;
      }
    }, 100);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      if (dataSourceRef.current && viewer && !viewer.isDestroyed()) {
        try {
          viewer.dataSources.remove(dataSourceRef.current, true);
        } catch (_) {}
        dataSourceRef.current = null;
      }
    };
  }, [viewer, data, waterLevelRef]);

  return null;
});

FloodExtentLayer.displayName = 'FloodExtentLayer';
