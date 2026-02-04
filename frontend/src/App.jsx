import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  Viewer,
} from 'resium';
import { 
  Ion, 
  IonResource, 
  Cartesian3, 
  Math as CesiumMath,
  ArcGisMapServerImageryProvider,
  CesiumTerrainProvider,
  EllipsoidTerrainProvider,
  IonImageryProvider
} from 'cesium';
import axios from 'axios';
import 'cesium/Build/Cesium/Widgets/widgets.css';
import './index.css';

// Components & Hooks
import { useGeoJSONData } from './hooks/useGeoJSONData';
import { BuildingLayer, RiverLayer, EncroachmentLayer } from './components/MapLayers';

// Load Cesium Ion token from environment variable
const CESIUM_ION_TOKEN = import.meta.env.VITE_CESIUM_ION_TOKEN;

// Debug: Log token presence
console.log('[DEBUG] CESIUM_ION_TOKEN present:', !!CESIUM_ION_TOKEN);
if (CESIUM_ION_TOKEN) {
  console.log('[DEBUG] Token first 10 chars:', CESIUM_ION_TOKEN.substring(0, 10) + '...');
  Ion.defaultAccessToken = CESIUM_ION_TOKEN;
} else {
  console.warn('[DEBUG] No Cesium Ion token - using ArcGIS imagery fallback');
}

// Varanasi coordinates for camera positioning
const VARANASI_LONGITUDE = 83.0103;
const VARANASI_LATITUDE = 25.3176;
const VARANASI_HEIGHT = 5000; // 5km altitude to ensure Earth is visible

function App() {
  const viewerRef = useRef(null);
  const [waterLevel, setWaterLevel] = useState(115);
  const [rainfall, setRainfall] = useState(Array(7).fill(0));
  const [predictionResult, setPredictionResult] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [mapLoading, setMapLoading] = useState(true); // For initial map load (Terrain/Imagery)
  
  // Data loading states for specific layers
  const [dataLoading, setDataLoading] = useState({
    buildings: true,
    river: true,
    encroachments: true
  });
  
  const [terrainLoaded, setTerrainLoaded] = useState(false);
  const [error, setError] = useState(null);
  const [rainfallError, setRainfallError] = useState(null);
  
  const waterLevelRef = useRef(waterLevel);
  const terrainProviderRef = useRef(null);

  // Keep refs in sync with state for CallbackProperty
  useEffect(() => {
    waterLevelRef.current = waterLevel;
  }, [waterLevel]);

  // Timeout to ensure map loading completes even if terrain fails
  useEffect(() => {
    if (mapLoading) {
      const timer = setTimeout(() => {
        console.log('[DEBUG] Map load timeout - forcing loading to complete');
        setMapLoading(false);
        setTerrainLoaded(true); // Force terrain loaded on timeout
      }, 15000); // 15 second timeout
      
      return () => clearTimeout(timer);
    }
  }, [mapLoading]);

  // Set mapLoading false when terrain is loaded
  useEffect(() => {
    if (terrainLoaded && mapLoading) {
      setMapLoading(false);
    }
  }, [terrainLoaded, mapLoading]);

  // Load terrain provider asynchronously with proper handling
  useEffect(() => {
    let mounted = true;
    
    const loadTerrain = async () => {
      console.log('[DEBUG] Starting terrain provider initialization...');
      
      if (!CESIUM_ION_TOKEN) {
        console.log('[DEBUG] No Ion token - using ellipsoid terrain');
        if (mounted) {
          terrainProviderRef.current = new EllipsoidTerrainProvider();
          setTerrainLoaded(true);
        }
        return;
      }
      
      try {
        console.log('[DEBUG] Creating Ion terrain provider...');
        const provider = await CesiumTerrainProvider.fromIonAssetId(4417636, {
          accessToken: CESIUM_ION_TOKEN,
          requestVertexNormals: false,
        });
        
        if (mounted) {
          console.log('[DEBUG] Ion terrain provider created successfully');
          terrainProviderRef.current = provider;
          setTerrainLoaded(true);
        }
      } catch (err) {
        console.warn('[DEBUG] Ion terrain failed, falling back to ellipsoid:', err.message);
        if (mounted) {
          terrainProviderRef.current = new EllipsoidTerrainProvider();
          setTerrainLoaded(true);
        }
      }
    };
    
    loadTerrain();
    
    return () => {
      mounted = false;
    };
  }, []);

  // Stable imagery provider
  const imageryProvider = useMemo(() => {
    console.log('[DEBUG] Creating ArcGIS World Imagery provider...');
    // Always use ArcGIS to ensure map renders even if Token/Bing fails
    return new ArcGisMapServerImageryProvider({
      url: 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'
    });
  }, []);

  // Load GeoJSON Data for layers
  const { data: buildingsData, error: buildingsError } = useGeoJSONData('/buildings_all.geojson', 'buildings', setDataLoading);
  const { data: riverData, error: riverError } = useGeoJSONData('/river.geojson', 'river', setDataLoading);
  const { data: encroachmentData, error: encroachmentError } = useGeoJSONData('/encroachments.geojson', 'encroachments', setDataLoading);

  // Aggregate errors
  useEffect(() => {
    if (buildingsError) setError(prev => buildingsError);
    if (riverError) setError(prev => riverError);
    if (encroachmentError) setError(prev => encroachmentError);
  }, [buildingsError, riverError, encroachmentError]);


  // Handle rainfall input change with validation
  const handleRainfallChange = (index, value) => {
    const newRainfall = [...rainfall];
    const numValue = parseFloat(value);
    if (isNaN(numValue) || numValue < 0) {
      newRainfall[index] = 0;
    } else {
      newRainfall[index] = Math.min(numValue, 500); // Cap at 500mm
    }
    setRainfall(newRainfall);
    setRainfallError(null);
  };

  // Validate rainfall input
  const validateRainfall = useCallback(() => {
    if (rainfall.length !== 7) {
      setRainfallError('Rainfall array must have exactly 7 values');
      return false;
    }
    for (let i = 0; i < rainfall.length; i++) {
      if (typeof rainfall[i] !== 'number' || isNaN(rainfall[i])) {
        setRainfallError(`Day ${i + 1} has an invalid value`);
        return false;
      }
      if (rainfall[i] < 0 || rainfall[i] > 500) {
        setRainfallError(`Day ${i + 1} must be between 0 and 500 mm`);
        return false;
      }
    }
    return true;
  }, [rainfall]);

  // Handle prediction API call
  const handlePredict = async () => {
    setError(null);
    
    // Validate input first
    if (!validateRainfall()) {
      return;
    }

    setIsLoading(true);
    const startLevel = waterLevelRef.current;
    
    try {
      const response = await axios.post('http://localhost:5000/predict', {
        rainfall: rainfall,
      }, {
        timeout: 10000, // 10 second timeout
      });
      
      const predictedLevel = response.data.predicted_level;
      setPredictionResult(response.data);
      
      // Animate water level transition
      const duration = 1500;
      const startTime = Date.now();
      
      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        const newLevel = startLevel + (predictedLevel - startLevel) * easeProgress;
        setWaterLevel(newLevel);

        if (progress < 1) {
          requestAnimationFrame(animate);
        }
      };
      animate();
      
    } catch (error) {
      console.error('Prediction failed:', error);
      let errorMessage = 'Failed to connect to prediction API. Using simulated prediction.';
      
      if (error.response) {
        errorMessage = `API Error: ${error.response.status} - ${error.response.data?.error || 'Unknown error'}`;
      } else if (error.request) {
        errorMessage = 'Cannot reach the prediction server. Make sure the backend is running on port 5000.';
      }
      
      setError(errorMessage);
      
      // Fallback to simulated prediction for demo
      const simulatedLevel = 112 + Math.random() * 10;
      setPredictionResult({
        predicted_level: simulatedLevel,
        risk_status: simulatedLevel > 118 ? 'FLOODED' : simulatedLevel > 112 ? 'AT RISK' : 'SAFE',
      });
      
      // Animate to simulated level
      const duration = 1500;
      const startTime = Date.now();
      
      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeProgress = 1 - Math.pow(1 - progress, 3);
        const newLevel = startLevel + (simulatedLevel - startLevel) * easeProgress;
        setWaterLevel(newLevel);

        if (progress < 1) {
          requestAnimationFrame(animate);
        }
      };
      animate();
      
    } finally {
      setIsLoading(false);
    }
  };

  // Get current risk status based on water level
  const getRiskStatus = () => {
    if (waterLevel > 118) return 'FLOODED';
    if (waterLevel > 112) return 'AT RISK';
    return 'SAFE';
  };

  // Check if all map data is loaded
  const isDataLoaded = !dataLoading.buildings && !dataLoading.river && !dataLoading.encroachments;

  // Force camera to Varanasi and ensure Earth is visible
  useEffect(() => {
    if (viewerRef.current && viewerRef.current.camera) {
      console.log('[DEBUG] Forcing camera to Varanasi...');
      
      const viewer = viewerRef.current;
      
      // Ensure globe is visible
      if (viewer.scene && viewer.scene.globe) {
        viewer.scene.globe.show = true;
        viewer.scene.globe.enableLighting = false; // Disable lighting to prevent skyAtmosphere errors
      }
      
      // Disable skybox if it exists
      if (viewer.scene && viewer.scene.skyBox) {
        viewer.scene.skyBox.show = false;
      }
      
      // Fly to Varanasi
      viewer.camera.flyTo({
        destination: Cartesian3.fromDegrees(VARANASI_LONGITUDE, VARANASI_LATITUDE, VARANASI_HEIGHT),
        orientation: {
          heading: CesiumMath.toRadians(0),
          pitch: CesiumMath.toRadians(-30),
          roll: 0,
        },
        duration: 0,
        complete: () => {
          console.log('[DEBUG] Camera forced to Varanasi:', 
            viewer.camera.positionCartographic.longitude * (180/Math.PI), 
            viewer.camera.positionCartographic.latitude * (180/Math.PI));
        }
      });
    }
  }, [mapLoading]);

  return (
    <div className="w-screen h-screen relative overflow-hidden">
      {/* Loading Overlay */}
      {(!isDataLoaded || mapLoading) && (
        <div className="fixed inset-0 bg-black/95 flex flex-col items-center justify-center z-50">
          <div className="w-16 h-16 border-4 border-cyan-400/30 border-t-cyan-400 rounded-full animate-spin mb-5"></div>
          <p className="text-cyan-400 text-lg font-semibold">Loading 3D Map...</p>
          {dataLoading.buildings && <span className="text-white/60 text-sm mt-3">Loading buildings...</span>}
          {dataLoading.river && <span className="text-white/60 text-sm mt-1">Loading river data...</span>}
          {dataLoading.encroachments && <span className="text-white/60 text-sm mt-1">Loading encroachments...</span>}
          {mapLoading && <span className="text-white/60 text-sm mt-1">Initializing terrain...</span>}
        </div>
      )}

      {/* Error Toast */}
      {error && (
        <div className="fixed top-5 right-5 bg-red-600/95 text-white px-5 py-4 rounded-lg flex items-center gap-3 z-50 max-w-md shadow-lg animate-slide-in">
          <span className="text-xl">⚠️</span>
          <span className="text-sm">{error}</span>
          <button onClick={() => setError(null)} className="ml-auto text-2xl opacity-80 hover:opacity-100 transition">×</button>
        </div>
      )}

      {/* 3D Viewer - Only render terrain after it's loaded to prevent crashes */}
      <Viewer
        ref={viewerRef}
        terrainProvider={terrainLoaded ? terrainProviderRef.current : undefined}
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
        selectionIndicator={true}
        className="w-full h-full"
        imageryProvider={imageryProvider}
        skyBox={false} // Disable skybox to prevent stars
        skyAtmosphere={false} // Disable atmosphere to prevent setDynamicLighting errors
        onTerrainProviderReady={() => {
          console.log('[DEBUG] Terrain provider ready event fired');
          setTerrainLoaded(true);
        }}
        onViewerInitialized={(viewer) => {
          console.log('[DEBUG] Viewer initialized');
          // Force disable any space rendering
          if (viewer.scene && viewer.scene.skyBox) {
            viewer.scene.skyBox.show = false;
          }
          viewer.scene.globe.show = true;
          
          // Safely disable skyAtmosphere dynamic lighting to prevent errors
          // The setDynamicLighting method doesn't exist in all CesiumJS versions
          try {
            if (viewer.scene.skyAtmosphere) {
              // Try to disable dynamic lighting if the property exists
              if ('dynamicLightingEnabled' in viewer.scene.skyAtmosphere) {
                viewer.scene.skyAtmosphere.dynamicLightingEnabled = false;
              }
              // Some versions use hueShift or other properties
              if ('hueShift' in viewer.scene.skyAtmosphere) {
                viewer.scene.skyAtmosphere.hueShift = 0;
              }
            }
          } catch (e) {
            console.log('[DEBUG] SkyAtmosphere configuration skipped:', e.message);
          }
        }}
        defaultViewFrom={{
          destination: Cartesian3.fromDegrees(VARANASI_LONGITUDE, VARANASI_LATITUDE, VARANASI_HEIGHT),
          orientation: {
            heading: CesiumMath.toRadians(0),
            pitch: CesiumMath.toRadians(-30),
            roll: 0,
          },
        }}
      >
        {/* Render Layers if map is ready to avoid race conditions */}
        {riverData && <RiverLayer data={riverData} waterLevelRef={waterLevelRef} />}
        {buildingsData && <BuildingLayer data={buildingsData} waterLevelRef={waterLevelRef} />}
        {encroachmentData && <EncroachmentLayer data={encroachmentData} />}

      </Viewer>

      {/* Sidebar UI Overlay */}
      <div className="fixed left-0 top-0 h-full w-80 bg-black/70 backdrop-blur-md p-6 z-50 overflow-y-auto border-r border-white/10">
        <h1 className="text-cyan-400 text-3xl font-bold mb-1">TwinStream</h1>
        <h2 className="text-white text-base font-medium mb-4">Flood Prediction System</h2>
        <p className="text-white/60 text-xs mb-6 pb-4 border-b border-white/10">
          Varanasi, India • {VARANASI_LONGITUDE}°E, {VARANASI_LATITUDE}°N
        </p>

        {/* Rainfall Input Section */}
        <div className="mb-6">
          <h3 className="text-white text-xs font-semibold uppercase tracking-wide mb-3 opacity-90">Last 7 Days Rainfall (mm)</h3>
          
          {/* Validation Error */}
          {rainfallError && (
            <div className="bg-red-500/20 border border-red-500/50 text-red-400 px-3 py-2.5 rounded-md text-xs mb-3 flex items-center gap-2">
              <span>⚠️</span> {rainfallError}
            </div>
          )}
          
          <div className="grid grid-cols-4 gap-2">
            {rainfall.map((value, index) => (
              <div key={index} className="flex flex-col gap-1">
                <label className="text-white/70 text-[10px] text-center">Day {index + 1}</label>
                <input
                  type="number"
                  value={value}
                  onChange={(e) => handleRainfallChange(index, e.target.value)}
                  min="0"
                  max="500"
                  step="1"
                  className={`w-full bg-white/10 border ${rainfallError ? 'border-red-500 bg-red-500/10' : 'border-white/20'} rounded px-2 py-2 text-white text-center text-xs transition focus:outline-none focus:border-cyan-400 focus:bg-cyan-400/10`}
                />
              </div>
            ))}
          </div>
          <p className="text-white/50 text-[10px] mt-2">Enter rainfall in millimeters (0-500mm per day)</p>
        </div>

        {/* Predict Button */}
        <div className="mb-6">
          <button
            className={`w-full bg-gradient-to-r from-cyan-500 to-cyan-600 hover:from-cyan-400 hover:to-cyan-500 text-white font-bold py-3.5 px-4 rounded-lg transition-all duration-300 uppercase tracking-wider text-sm ${isLoading ? 'opacity-60 cursor-not-allowed' : 'hover:shadow-lg hover:shadow-cyan-500/30 hover:-translate-y-0.5'}`}
            onClick={handlePredict}
            disabled={isLoading}
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                Predicting...
              </span>
            ) : (
              'Predict'
            )}
          </button>
        </div>

        {/* Water Level Slider */}
        <div className="mb-6">
          <h3 className="text-white text-xs font-semibold uppercase tracking-wide mb-3 opacity-90">Water Level: {waterLevel.toFixed(1)}m</h3>
          <input
            type="range"
            min="110"
            max="130"
            step="0.1"
            value={waterLevel}
            onChange={(e) => setWaterLevel(parseFloat(e.target.value))}
            className="w-full h-1.5 rounded-lg appearance-none cursor-pointer"
            style={{
              background: 'linear-gradient(90deg, #22c55e, #f97316, #ef4444)'
            }}
          />
          <div className="flex justify-between text-white/60 text-[10px] mt-2">
            <span>110m (Low)</span>
            <span>130m (Flood)</span>
          </div>
        </div>

        {/* Current Status */}
        <div className="bg-white/5 rounded-lg p-4 mb-6">
          <h3 className="text-white text-xs font-semibold uppercase tracking-wide mb-3 opacity-90">Current Status</h3>
          <div className={`text-center py-3 px-4 rounded-lg font-bold text-lg uppercase tracking-wide transition-all duration-300 ${
            getRiskStatus() === 'FLOODED' 
              ? 'bg-red-500/20 text-red-500 border-2 border-red-500 animate-pulse' 
              : getRiskStatus() === 'AT RISK'
              ? 'bg-orange-500/20 text-orange-500 border-2 border-orange-500'
              : 'bg-green-500/20 text-green-500 border-2 border-green-500'
          }`}>
            {getRiskStatus()}
          </div>
          {predictionResult && (
            <div className="mt-3 pt-3 border-t border-white/10 text-white/80 text-xs">
              <p><strong>Predicted Level:</strong> {predictionResult.predicted_level?.toFixed(2)}m</p>
              {predictionResult.risk_status && (
                <p><strong>Risk Status:</strong> {predictionResult.risk_status}</p>
              )}
              {predictionResult.confidence && (
                <p><strong>Confidence:</strong> {(predictionResult.confidence * 100).toFixed(1)}%</p>
              )}
            </div>
          )}
        </div>

        {/* Legend */}
        <div className="mb-6">
          <h3 className="text-white text-xs font-semibold uppercase tracking-wide mb-3 opacity-90">Risk Legend</h3>
          <div className="bg-white/5 rounded-lg p-4">
            <div className="flex items-center gap-3 mb-2.5">
              <span className="w-6 h-6 rounded border-2 border-green-500 bg-green-500/30"></span>
              <span className="text-white/80 text-xs">Safe (≤112m)</span>
            </div>
            <div className="flex items-center gap-3 mb-2.5">
              <span className="w-6 h-6 rounded border-2 border-orange-500 bg-orange-500/30"></span>
              <span className="text-white/80 text-xs">At Risk (112-118m)</span>
            </div>
            <div className="flex items-center gap-3 mb-2.5">
              <span className="w-6 h-6 rounded border-2 border-red-500 bg-red-500/30"></span>
              <span className="text-white/80 text-xs">Flooded (&gt;118m)</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="w-6 h-6 rounded border-2 border-red-500 border-dashed bg-red-500/20"></span>
              <span className="text-white/80 text-xs">Encroachment Zone</span>
            </div>
          </div>
        </div>

        {/* Token Status */}
        <div className="bg-white/5 rounded-lg p-4 border border-white/10">
          <h3 className="text-white text-xs font-semibold uppercase tracking-wide mb-3 opacity-90">Configuration</h3>
          <div className={`text-xs py-2 px-3 rounded-md mb-2 ${
            CESIUM_ION_TOKEN 
              ? 'bg-green-500/15 text-green-400 border border-green-500/30' 
              : 'bg-orange-500/15 text-orange-400 border border-orange-500/30'
          }`}>
            {CESIUM_ION_TOKEN 
              ? '✓ Cesium Ion Token Configured' 
              : '⚠️ Add Cesium Ion Token for terrain'}
          </div>
          <p className="text-white/50 text-[10px]">
             Get your free token at: <a href="https://ion.cesium.com/" target="_blank" rel="noopener noreferrer" className="text-cyan-400 hover:underline">ion.cesium.com</a>
          </p>
        </div>
      </div>
    </div>
  );
}

export default App;
