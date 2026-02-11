import React, { useEffect, useRef, useCallback, useMemo } from 'react';
import { useCesium } from 'resium';
import * as Cesium from 'cesium';

const BUILDING_HEIGHT_DEFAULT = 12;
const STATS_INTERVAL_MS = 1000;

const COLOR_SAFE = Cesium.Color.fromCssColorString('#22c55e').withAlpha(0.8);
const COLOR_AT_RISK = Cesium.Color.fromCssColorString('#eab308').withAlpha(0.8);
const COLOR_FLOODED = Cesium.Color.fromCssColorString('#f97316').withAlpha(0.8);
const COLOR_SUBMERGED = Cesium.Color.fromCssColorString('#ef4444').withAlpha(0.8);

function classifyRisk(waterAboveGround, buildingHeight) {
  if (waterAboveGround <= 0) return 'SAFE';
  if (waterAboveGround < 3) return 'AT_RISK';
  if (waterAboveGround < buildingHeight) return 'FLOODED';
  return 'SUBMERGED';
}

function colorForRisk(risk) {
  switch (risk) {
    case 'SAFE': return COLOR_SAFE;
    case 'AT_RISK': return COLOR_AT_RISK;
    case 'FLOODED': return COLOR_FLOODED;
    case 'SUBMERGED': return COLOR_SUBMERGED;
    default: return COLOR_SAFE;
  }
}

function parseBuildingProperties(props) {
  return {
    groundElevation: props?._mean ?? 75,
    buildingHeight: props?.b_height ?? BUILDING_HEIGHT_DEFAULT,
    topElev: props?.top_elev ?? (props?._mean ?? 75) + (props?.b_height ?? BUILDING_HEIGHT_DEFAULT),
    category: props?.CATEGORY ?? 'BUILDING',
    name: props?.NAME ?? null,
  };
}

export const BuildingLayer = React.memo(function BuildingLayer({ data, waterLevelRef, onStatsUpdate }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);
  const statsIntervalRef = useRef(null);
  const buildingMetaRef = useRef([]);
  const lastWaterLevelRef = useRef(null);
  const labelsEnabledRef = useRef(false);

  const onStatsUpdateRef = useRef(onStatsUpdate);
  useEffect(() => {
    onStatsUpdateRef.current = onStatsUpdate;
  }, [onStatsUpdate]);

  const updateStats = useCallback((entities, waterLevel) => {
    let safe = 0, atRisk = 0, flooded = 0, submerged = 0;
    const metaList = buildingMetaRef.current;

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      const meta = metaList[i];
      if (!entity.polygon || !meta) continue;

      const waterAboveGround = waterLevel - meta.groundElevation;
      const risk = classifyRisk(waterAboveGround, meta.buildingHeight);

      switch (risk) {
        case 'SAFE': safe++; break;
        case 'AT_RISK': atRisk++; break;
        case 'FLOODED': flooded++; break;
        case 'SUBMERGED': submerged++; break;
      }

      entity.polygon.material = colorForRisk(risk);
    }

    if (typeof onStatsUpdateRef.current === 'function') {
      onStatsUpdateRef.current({ safe, atRisk, flooded, submerged });
    }
  }, []);

  const buildDescription = useCallback((meta, waterLevel) => {
    const ge = meta.groundElevation;
    const bh = meta.buildingHeight;
    const waterAboveGround = waterLevel - ge;
    const risk = classifyRisk(waterAboveGround, bh);
    const riskLabel = risk.replace('_', ' ');
    const floorsAffected = waterAboveGround > 0
      ? Math.min(Math.ceil(waterAboveGround / 3), Math.ceil(bh / 3))
      : 0;
    const totalFloors = Math.ceil(bh / 3);
    const submersionPercent = waterAboveGround > 0
      ? Math.min((waterAboveGround / bh) * 100, 100).toFixed(0)
      : 0;

    let statusIcon = '✅';
    let statusBg = '#dcfce7';
    if (risk === 'AT_RISK') { statusIcon = '⚠️'; statusBg = '#fef9c3'; }
    else if (risk === 'FLOODED') { statusIcon = '🔶'; statusBg = '#ffedd5'; }
    else if (risk === 'SUBMERGED') { statusIcon = '🔴'; statusBg = '#fee2e2'; }

    const buildingName = meta.name || meta.category;

    return `
      <div style="padding:12px;font-family:sans-serif;min-width:250px;">
        <h3 style="margin:0 0 10px 0;color:#1f2937;border-bottom:2px solid #e5e7eb;padding-bottom:8px;">
          ${buildingName}
        </h3>
        <div style="background:${statusBg};padding:8px;border-radius:6px;margin-bottom:10px;">
          <p style="margin:0;font-size:14px;">
            ${statusIcon} <strong>Risk:</strong>
            <span style="font-weight:bold;">${riskLabel}</span>
          </p>
        </div>
        <table style="width:100%;font-size:13px;border-collapse:collapse;">
          <tr><td style="padding:4px 0;color:#6b7280;">Ground:</td><td style="padding:4px 0;text-align:right;font-weight:500;">${ge.toFixed(2)}m</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Height:</td><td style="padding:4px 0;text-align:right;font-weight:500;">${bh.toFixed(1)}m</td></tr>
          <tr><td style="padding:4px 0;color:#6b7280;">Roof:</td><td style="padding:4px 0;text-align:right;font-weight:500;">${meta.topElev.toFixed(2)}m</td></tr>
          <tr style="border-top:1px solid #e5e7eb;"><td style="padding:4px 0;color:#2563eb;">Water:</td><td style="padding:4px 0;text-align:right;font-weight:500;color:#2563eb;">${waterLevel.toFixed(1)}m</td></tr>
          ${waterAboveGround > 0 ? `
          <tr><td style="padding:4px 0;color:#dc2626;">Depth:</td><td style="padding:4px 0;text-align:right;font-weight:500;color:#dc2626;">${waterAboveGround.toFixed(1)}m</td></tr>
          <tr><td style="padding:4px 0;color:#dc2626;">Submerged:</td><td style="padding:4px 0;text-align:right;font-weight:500;color:#dc2626;">${submersionPercent}%</td></tr>
          <tr><td style="padding:4px 0;color:#dc2626;">Floors:</td><td style="padding:4px 0;text-align:right;font-weight:500;color:#dc2626;">${floorsAffected}/${totalFloors}</td></tr>
          ` : `
          <tr><td style="padding:4px 0;color:#16a34a;">Status:</td><td style="padding:4px 0;text-align:right;font-weight:500;color:#16a34a;">Above Water</td></tr>
          `}
        </table>
      </div>
    `;
  }, []);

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
        console.log('[BuildingLayer] Loading GeoJSON...', data?.features?.length, 'features');

        const dataSource = await Cesium.GeoJsonDataSource.load(data, {
          clampToGround: false,
        });

        if (cancelled || viewer.isDestroyed()) return;

        await viewer.dataSources.add(dataSource);
        dataSourceRef.current = dataSource;

        const entities = dataSource.entities.values;
        const metaList = [];

        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;

          const rawProps = entity.properties?.getValue?.() || entity.properties || {};
          const props = parseBuildingProperties(rawProps);

          metaList.push({
            groundElevation: props.groundElevation,
            buildingHeight: props.buildingHeight,
            topElev: props.topElev,
            name: props.name,
            category: props.category,
          });

          entity.polygon.height = props.groundElevation;
          entity.polygon.extrudedHeight = props.topElev;
          entity.polygon.outline = true;
          entity.polygon.outlineColor = Cesium.Color.BLACK.withAlpha(0.3);
          entity.polygon.outlineWidth = 1;
          entity.polygon.shadows = Cesium.ShadowMode.DISABLED;

          const initialRisk = classifyRisk(waterLevelRef.current - props.groundElevation, props.buildingHeight);
          entity.polygon.material = colorForRisk(initialRisk);
          entity.description = buildDescription(metaList[i], waterLevelRef.current);
        }

        buildingMetaRef.current = metaList;
        console.log('[BuildingLayer] Complete:', metaList.length, 'buildings');

        updateStats(entities, waterLevelRef.current);
        lastWaterLevelRef.current = waterLevelRef.current;

        dataSource.clustering.enabled = true;
        dataSource.clustering.pixelRange = 15;
        dataSource.clustering.clusterEvent.addEventListener((clusteredEntities, cluster) => {
          cluster.label.text = `${clusteredEntities.length}`;
          cluster.label.font = '14px sans-serif';
          cluster.label.fillColor = Cesium.Color.WHITE;
          cluster.label.outlineColor = Cesium.Color.BLACK;
          cluster.label.outlineWidth = 2;
          cluster.label.style = Cesium.LabelStyle.FILL_AND_OUTLINE;
          cluster.label.verticalOrigin = Cesium.VerticalOrigin.CENTER;
          cluster.label.pixelOffset = new Cesium.Cartesian2(0, 0);
          cluster.billboard.color = Cesium.Color.fromCssColorString('#3b82f6').withAlpha(0.8);
          cluster.billboard.width = 40;
          cluster.billboard.height = 40;
        });

      } catch (err) {
        if (!cancelled) console.error('[BuildingLayer] Failed:', err);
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
        } catch (_) {}
        dataSourceRef.current = null;
      }
      buildingMetaRef.current = [];
    };
  }, [viewer, data, buildDescription, updateStats]);

  useEffect(() => {
    if (!viewer || !dataSourceRef.current) return;

    const intervalId = setInterval(() => {
      const currentLevel = waterLevelRef.current;
      if (currentLevel === lastWaterLevelRef.current) return;

      const dataSource = dataSourceRef.current;
      if (!dataSource?.entities) return;

      updateStats(dataSource.entities.values, currentLevel);

      const entities = dataSource.entities.values;
      for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        if (entity.description && buildingMetaRef.current[i]) {
          entity.description = buildDescription(buildingMetaRef.current[i], currentLevel);
        }
      }

      lastWaterLevelRef.current = currentLevel;
    }, STATS_INTERVAL_MS);

    statsIntervalRef.current = intervalId;

    return () => clearInterval(intervalId);
  }, [viewer, data, updateStats, buildDescription]);

  return null;
});

BuildingLayer.displayName = 'BuildingLayer';

export const RiverLayer = React.memo(function RiverLayer({ data, waterLevelRef }) {
  const { viewer } = useCesium();
  const dataSourceRef = useRef(null);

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
        const dataSource = await Cesium.GeoJsonDataSource.load(data, { clampToGround: false });
        if (cancelled || viewer.isDestroyed()) return;
        await viewer.dataSources.add(dataSource);
        dataSourceRef.current = dataSource;

        const entities = dataSource.entities.values;
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;
          const wl = waterLevelRef.current;
          entity.polygon.height = Math.max(wl - 5, 70);
          entity.polygon.extrudedHeight = wl;
          entity.polygon.material = Cesium.Color.fromCssColorString('#3b82f6').withAlpha(0.7);
          entity.polygon.outline = true;
          entity.polygon.outlineColor = Cesium.Color.fromCssColorString('#1d4ed8').withAlpha(0.8);
          entity.polygon.outlineWidth = 2;
        }
      } catch (err) {
        if (!cancelled) console.error('[RiverLayer] Failed:', err);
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
  }, [viewer, data, waterLevelRef]);

  return null;
});

RiverLayer.displayName = 'RiverLayer';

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
        const dataSource = await Cesium.GeoJsonDataSource.load(data, { clampToGround: false });
        if (cancelled || viewer.isDestroyed()) return;
        await viewer.dataSources.add(dataSource);
        dataSourceRef.current = dataSource;

        const entities = dataSource.entities.values;
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (!entity.polygon) continue;
          entity.polygon.height = 75;
          entity.polygon.extrudedHeight = 78;
          entity.polygon.material = Cesium.Color.fromCssColorString('#dc2626').withAlpha(0.3);
          entity.polygon.outline = true;
          entity.polygon.outlineColor = Cesium.Color.fromCssColorString('#facc15');
          entity.polygon.outlineWidth = 2;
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
