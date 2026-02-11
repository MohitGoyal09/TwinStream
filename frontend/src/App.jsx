import { useState, useEffect, useCallback, useRef } from 'react';
import { Viewer } from 'resium';
import { VARANASI, WATER_LEVEL, GEOJSON_FILES } from './utils/constants';
import { useGeoJSONData } from './hooks/useGeoJSONData';
import usePrediction from './hooks/usePrediction';
import { BuildingLayer, RiverLayer, EncroachmentLayer } from './components/MapLayers';
import { Sidebar } from './components/Sidebar';
import './App.css';
import './index.css';
import * as Cesium from 'cesium';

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
  const { data: encroachmentData } = useGeoJSONData(GEOJSON_FILES.ENCROACHMENTS, 'Encroachments');

  // Prediction hook
  const {
    predict,
    result: predictionResult,
    error: predictionError,
    isLoading,
    clearError: clearPredictionError,
  } = usePrediction(setWaterLevel, waterLevelRef);

  // Timeout fallback — ensure loading overlay disappears after 5s
  useEffect(() => {
    const t = setTimeout(() => setMapLoaded(true), 5000);
    return () => clearTimeout(t);
  }, []);

  // Initialize viewer once ready
  useEffect(() => {
    if (!viewerReady || initRef.current) return;
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed?.()) return;

    initRef.current = true;

    // Scene settings
    viewer.scene.globe.show = true;
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#1a1a2e'); // Dark blue background
    if (viewer.scene.skyBox) viewer.scene.skyBox.show = false;
    if (viewer.scene.skyAtmosphere) viewer.scene.skyAtmosphere.show = false;
    viewer.clock.shouldAnimate = false;
    viewer.shadows = false;

    // Replace default imagery with OpenStreetMap
    viewer.imageryLayers.removeAll();
    try {
      // Try Cesium's built-in OSM provider first (more reliable)
      const provider = new Cesium.OpenStreetMapImageryProvider({
        url: 'https://a.tile.openstreetmap.org/',
      });
      const layer = viewer.imageryLayers.addImageryProvider(provider);
      layer.alpha = 1.0;
      layer.brightness = 1.2;
      console.log('[App] OpenStreetMap imagery loaded successfully');
    } catch (err) {
      console.warn('[App] OSM imagery failed:', err.message);
      // Fallback: Use Cesium's default Bing Maps (if available) or just keep the base color
    }

    // Fly camera to Varanasi
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        VARANASI.LONGITUDE, VARANASI.LATITUDE, VARANASI.CAMERA_HEIGHT,
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(VARANASI.CAMERA_PITCH),
        roll: 0,
      },
      duration: 2,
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
            Initializing viewer and loading data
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
        terrainProvider={undefined}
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
        skyBox={false}
        skyAtmosphere={false}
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
        {encroachmentData && (
          <EncroachmentLayer data={encroachmentData} />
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
