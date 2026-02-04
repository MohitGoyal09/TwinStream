import React, { useRef, useMemo, useCallback } from 'react';
import { GeoJsonDataSource } from 'resium';
import { Color, CallbackProperty } from 'cesium';

// Risk color helper
const getRiskColor = (groundHeight, waterLevel) => {
  if (waterLevel > groundHeight + 8) {
    return Color.RED;
  }
  if (waterLevel > groundHeight + 2) {
    return Color.ORANGE;
  }
  return Color.GREEN;
};

export const BuildingLayer = React.memo(({ data, waterLevelRef }) => {
  const dataSourceRef = useRef(null);

  const onLoad = useCallback((dataSource) => {
    dataSourceRef.current = dataSource;
    console.log('Processing buildings...');
    const entities = dataSource.entities.values;
    
    // Create a callback property that references the REF (stable)
    // This avoids re-creating the property on every render
    const colorProperty = new CallbackProperty(() => {
        // Assume ground height is 0 or derived from entity properties if available
        // For now, using 0 as per original logic
        return getRiskColor(0, waterLevelRef.current);
    }, false);

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity.polygon) {
        entity.polygon.extrudedHeight = 8;
        entity.polygon.material = colorProperty;
        entity.polygon.outline = false;
        entity.polygon.shadows = 0; // Disable shadows for performance
      }
    }
  }, [waterLevelRef]);

  if (!data) return null;

  return (
    <GeoJsonDataSource
      data={data}
      onLoad={onLoad}
      clampToGround={true}
    />
  );
});

export const RiverLayer = React.memo(({ data, waterLevelRef }) => {
  const onLoad = useCallback((dataSource) => {
    console.log('Processing river...');
    const entities = dataSource.entities.values;

    const heightProperty = new CallbackProperty(() => {
      return waterLevelRef.current - 5;
    }, false);

    const extrudedHeightProperty = new CallbackProperty(() => {
      return waterLevelRef.current;
    }, false);
    
    const material = Color.BLUE.withAlpha(0.6);

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity.polygon) {
        entity.polygon.height = heightProperty;
        entity.polygon.extrudedHeight = extrudedHeightProperty;
        entity.polygon.material = material;
        entity.polygon.outline = false;
      }
    }
  }, [waterLevelRef]);

  if (!data) return null;

  return (
    <GeoJsonDataSource
      data={data}
      onLoad={onLoad}
      clampToGround={false}
    />
  );
});

export const EncroachmentLayer = React.memo(({ data }) => {
  const onLoad = useCallback((dataSource) => {
    console.log('Processing encroachments...');
    const entities = dataSource.entities.values;
    
    const material = Color.RED.withAlpha(0.3);
    const outlineColor = Color.RED;

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (entity.polygon) {
        entity.polygon.extrudedHeight = 10;
        entity.polygon.material = material;
        entity.polygon.outline = true;
        entity.polygon.outlineColor = outlineColor;
        entity.polygon.outlineWidth = 2;
      }
    }
  }, []);

  if (!data) return null;

  return (
    <GeoJsonDataSource
      data={data}
      onLoad={onLoad}
      clampToGround={true}
    />
  );
});
