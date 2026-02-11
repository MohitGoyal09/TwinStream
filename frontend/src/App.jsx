import { useState, useEffect, useCallback, useRef } from 'react';
import { Viewer } from 'resium';
import { VARANASI, WATER_LEVEL, GEOJSON_FILES } from './utils/constants';
import { useGeoJSONData } from './hooks/useGeoJSONData';
import usePrediction from './hooks/usePrediction';
import { BuildingLayer, RiverLayer } from './components/MapLayers';
import { FloodExtentLayer } from './components/FloodExtentLayer';
import { Sidebar } from './components/Sidebar';
import './App.css';
import './index.css';
import * as Cesium from 'cesium';

// Set Cesium Ion access token for terrain and imagery
const CESIUM_TOKEN = import.meta.env.VITE_CESIUM_ION_TOKEN || '';
console.log('[App] Cesium Ion token available:', CESIUM_TOKEN ? 'Yes (first 20 chars: ' + CESIUM_TOKEN.substring(0, 20) + '...)' : 'No - terrain will not load!');
Cesium.Ion.defaultAccessToken = CESIUM_TOKEN;

function App() {
  const viewerRef = useRef(null);
  const initRef = useRef(false);
  const waterLevelRef = useRef(WATER_LEVEL.DEFAULT);

  const [waterLevel, setWaterLevel] = useState(WATER_LEVEL.DEFAULT);
  const [viewerReady, setViewerReady] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [buildingStats, setBuildingStats] = useState({
    safe: 0, atRisk: 0, flooded: 0, submerged: 0,
  });
  // Keep ref in sync with state
  useEffect(() => { waterLevelRef.current = waterLevel; }, [waterLevel]);

  // Load GeoJSON data (auto-detects UTM and transforms to WGS84)
  const { data: buildingsData } = useGeoJSONData(GEOJSON_FILES.BUILDINGS, 'Buildings');
  const { data: riverData } = useGeoJSONData(GEOJSON_FILES.RIVER, 'River');
  const { data: floodExtentData } = useGeoJSONData(GEOJSON_FILES.FLOOD_EXTENT, 'FloodExtent');

  // Prediction hook
  const {
    predict,
    result: predictionResult,
    error: predictionError,
    isLoading,
    clearError: clearPredictionError,
  } = usePrediction(setWaterLevel, waterLevelRef);

  // Timeout fallback — ensure loading overlay disappears after 8s max (run once)
  useEffect(() => {
    const t = setTimeout(() => {
      setMapLoaded(prev => prev ? prev : true);
    }, 8000);
    return () => clearTimeout(t);
  }, []);

  // Initialize viewer once ready
  useEffect(() => {
    if (!viewerReady) return;
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed?.()) return;
    if (initRef.current) return;
    initRef.current = true;

    // Globe settings
    viewer.scene.globe.show = true;
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#1a1a2e');
    viewer.scene.globe.depthTestAgainstTerrain = true;
    viewer.scene.globe.enableLighting = true;
    viewer.scene.verticalExaggeration = 2.0; // Amplify terrain elevation for visibility
    viewer.clock.shouldAnimate = false;
    viewer.shadows = false;

    // Apply 3D terrain from Cesium Ion (loads tiles asynchronously)
    if (CESIUM_TOKEN) {
      try {
        const terrain = Cesium.Terrain.fromWorldTerrain({
          requestWaterMask: true,
          requestVertexNormals: true,
        });
        viewer.scene.setTerrain(terrain);
        console.log('[App] Cesium World Terrain set — tiles will stream in');
      } catch (err) {
        console.error('[App] Failed to set terrain:', err);
      }
    } else {
      console.warn('[App] No Cesium Ion token — terrain disabled');
    }

    // Use Bing Maps Aerial imagery from Cesium Ion (green terrain + satellite)
    viewer.imageryLayers.removeAll();
    try {
      const aerialLayer = Cesium.ImageryLayer.fromWorldImagery({
        style: Cesium.IonWorldImageryStyle.AERIAL_WITH_LABELS,
      });
      viewer.imageryLayers.add(aerialLayer);
      console.log('[App] Bing Maps Aerial imagery loaded via Cesium Ion');
    } catch (err) {
      console.warn('[App] Ion imagery failed, falling back to OSM:', err.message);
      try {
        const osm = new Cesium.OpenStreetMapImageryProvider({
          url: 'https://a.tile.openstreetmap.org/',
        });
        viewer.imageryLayers.addImageryProvider(osm);
      } catch (_) { /* keep base color */ }
    }

    // Fly to Varanasi river basin (centered on new data)
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        82.93,    // Center longitude of new data
        25.18,    // Center latitude of new data
        12000,    // Increased height for better coverage (was 8000)
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(-35),
        roll: 0,
      },
      duration: 3,
    });

    setMapLoaded(true);
  }, [viewerReady]);

  // Viewer ref callback — fires when Resium mounts the CesiumJS Viewer
  const handleViewerRef = useCallback((element) => {
    if (!element) return;
    const cesiumViewer = element.cesiumElement || element;
    if (
      cesiumViewer?.scene?.globe &&
      cesiumViewer?.dataSources &&
      cesiumViewer?.imageryLayers
    ) {
      viewerRef.current = cesiumViewer;
      if (!viewerReady) setViewerReady(true);
    }
  }, [viewerReady]);

  return (
    <div style={containerStyle}>
      {/* Loading Overlay */}
      {!mapLoaded && (
        <div style={loadingOverlayStyle}>
          <div className="loading-spinner" />
          <p style={{ color: '#22d3ee', fontSize: '16px', fontWeight: 600, marginTop: '16px' }}>
            Loading 3D Map...
          </p>
          <p style={{ color: 'rgba(255,255,255,0.6)', fontSize: '12px', marginTop: '8px' }}>
            Initializing viewer and loading terrain data...
          </p>
        </div>
      )}

      {/* Error Toast */}
      {predictionError && (
        <div className="error-toast" style={errorToastStyle}>
          <span style={{ fontSize: '14px', flex: 1 }}>{predictionError}</span>
          <button onClick={clearPredictionError} style={errorCloseStyle}>
            &times;
          </button>
        </div>
      )}

      {/* CesiumJS 3D Viewer */}
      <Viewer
        ref={handleViewerRef}
        baseLayerPicker={false}
        geocoder={false}
        homeButton={false}
        sceneModePicker={false}
        navigationHelpButton={false}
        animation={false}
        timeline={false}
        fullscreenButton={false}
        vrButton={false}
        infoBox={true}
        selectionIndicator={false}
        style={{ width: '100%', height: '100%' }}
      >
        {buildingsData && (
          <BuildingLayer
            data={buildingsData}
            waterLevelRef={waterLevelRef}
            onStatsUpdate={setBuildingStats}
          />
        )}
        {riverData && (
          <RiverLayer data={riverData} waterLevelRef={waterLevelRef} />
        )}
        {floodExtentData && (
          <FloodExtentLayer data={floodExtentData} waterLevelRef={waterLevelRef} />
        )}
      </Viewer>

      {/* Sidebar Controls */}
      <Sidebar
        waterLevel={waterLevel}
        setWaterLevel={setWaterLevel}
        onPredict={predict}
        predictionResult={predictionResult}
        isLoading={isLoading}
        error={predictionError}
        setError={clearPredictionError}
        buildingStats={buildingStats}
      />
    </div>
  );
}

// Static style objects (no re-creation per render)
const containerStyle = {
  position: 'relative',
  width: '100vw',
  height: '100vh',
  overflow: 'hidden',
  backgroundColor: '#000',
};

const loadingOverlayStyle = {
  position: 'fixed',
  top: 0, left: 0, right: 0, bottom: 0,
  backgroundColor: 'rgba(0, 0, 0, 0.8)',
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 9999,
  pointerEvents: 'none',
};

const errorToastStyle = {
  position: 'fixed',
  top: '20px',
  right: '20px',
  backgroundColor: 'rgba(220, 38, 38, 0.95)',
  color: '#fff',
  padding: '16px 20px',
  borderRadius: '8px',
  display: 'flex',
  alignItems: 'center',
  gap: '12px',
  zIndex: 9999,
  maxWidth: '400px',
  boxShadow: '0 10px 25px rgba(0, 0, 0, 0.3)',
};

const errorCloseStyle = {
  background: 'none',
  border: 'none',
  color: '#fff',
  fontSize: '24px',
  cursor: 'pointer',
  opacity: 0.8,
};

export default App;
