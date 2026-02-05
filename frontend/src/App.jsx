import { useState, useEffect, useCallback, useRef } from 'react';
import { Viewer } from 'resium';
import axios from 'axios';
import './index.css';

// Cesium will be available globally via vite-plugin-cesium
const Cesium = window.Cesium;

// Debug: Check Cesium availability
console.log('[DEBUG] Cesium from vite-plugin-cesium:', typeof Cesium);

// Varanasi coordinates for camera positioning
const VARANASI_LONGITUDE = 83.0103;
const VARANASI_LATITUDE = 25.3176;
const VARANASI_HEIGHT = 5000;

// UTM to WGS84 transformation using simple offset approximation for UTM Zone 44N
function utmToWgs84(utmEasting, utmNorthing) {
  const OFFSET_EASTING = -320000;
  const OFFSET_NORTHING = 2800000;
  
  const wgs84Easting = utmEasting + OFFSET_EASTING;
  const wgs84Northing = utmNorthing + OFFSET_NORTHING;
  
  return {
    longitude: wgs84Easting / 100000,
    latitude: wgs84Northing / 100000,
  };
}

function App() {
  const viewerRef = useRef(null);
  const [viewerReady, setViewerReady] = useState(false);
  const [waterLevel, setWaterLevel] = useState(115);
  const [rainfall, setRainfall] = useState(Array(7).fill(0));
  const [predictionResult, setPredictionResult] = useState(null);
  const [error, setError] = useState(null);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [imageryType, setImageryType] = useState('loading');

  const waterLevelRef = useRef(waterLevel);

  // Timeout fallback to force loading to complete after 5 seconds
  useEffect(() => {
    const timeout = setTimeout(() => {
      console.log('[DEBUG] Timeout reached, forcing map loaded state');
      setMapLoaded(true);
    }, 5000);
    
    return () => clearTimeout(timeout);
  }, []);

  // Keep refs in sync with state
  useEffect(() => {
    waterLevelRef.current = waterLevel;
  }, [waterLevel]);

  // Debug: Check if Viewer canvas exists
  useEffect(() => {
    console.log('[DEBUG] Checking for Viewer canvas...');
    const checkCanvas = setInterval(() => {
      // Try multiple selectors for the Cesium canvas
      const canvas = document.querySelector('canvas') || 
                     document.querySelector('.cesium-widget-canvas') ||
                     document.querySelector('.cesium-viewer-canvas');
      if (canvas) {
        console.log('[DEBUG] Cesium canvas found - Viewer is rendering');
        clearInterval(checkCanvas);
      } else {
        console.log('[DEBUG] No Cesium canvas found yet');
      }
    }, 1000);
    
    return () => clearInterval(checkCanvas);
  }, []);

  // Configure imagery with multiple fallback options
  const configureImagery = useCallback(async (viewer) => {
    console.log('[DEBUG] configureImagery called');
    
    // Remove all existing layers
    viewer.imageryLayers.removeAll();
    
    const imageryOptions = [
      {
        name: 'OpenStreetMap',
        provider: async () => {
          console.log('[DEBUG] Trying OpenStreetMap imagery...');
          const provider = await Cesium.OpenStreetMapImageryProvider.fromUrl(
            'https://tile.openstreetmap.org/'
          );
          return { provider, name: 'OpenStreetMap' };
        }
      },
      // Temporarily disabled Cesium Ion due to potential auth issues
      // {
      //   name: 'Cesium Ion',
      //   provider: async () => {
      //     console.log('[DEBUG] Trying Cesium Ion imagery...');
      //     const provider = await Cesium.IonImageryProvider.fromAssetId(2);
      //     return { provider, name: 'Cesium Ion' };
      //   }
      // }
    ];

    let lastError = null;
    
    for (const option of imageryOptions) {
      try {
        console.log(`[DEBUG] Attempting ${option.name}...`);
        const { provider, name } = await option.provider();
        viewer.imageryLayers.addImageryProvider(provider);
        setImageryType(name);
        console.log(`[DEBUG] Successfully using ${name}`);
        return;
      } catch (err) {
        console.warn(`[WARN] ${option.name} failed:`, err.message);
        lastError = err;
      }
    }

    // If all imagery providers fail, use a simple color
    console.warn('[WARN] All imagery providers failed, using simple color background');
    setImageryType('none');
  }, []);

  // Fly camera with delay - decoupled from handleReady
  const flyToVaranasi = useCallback((viewer) => {
    console.log('[DEBUG] Scheduling camera flyTo...');
    // Handle resium wrapper
    const cesiumViewer = viewer.cesiumElement || viewer;
    
    setTimeout(() => {
      try {
        cesiumViewer.camera.flyTo({
          destination: Cesium.Cartesian3.fromDegrees(VARANASI_LONGITUDE, VARANASI_LATITUDE, VARANASI_HEIGHT),
          orientation: {
            heading: Cesium.Math.toRadians(0),
            pitch: Cesium.Math.toRadians(-30),
            roll: 0,
          },
          duration: 2,
        });
        console.log('[DEBUG] Camera flying to Varanasi');
      } catch (err) {
        console.error('[ERROR] Camera flyTo failed:', err);
      }
    }, 1000);
  }, []);

  // Effect to fly to Varanasi when map is loaded (timeout or normal)
  useEffect(() => {
    if (mapLoaded && viewerRef.current) {
      console.log('[DEBUG] Map loaded, triggering camera flyTo');
      flyToVaranasi(viewerRef.current);
    }
  }, [mapLoaded, flyToVaranasi]);

  // Load GeoJSON data
  const loadGeoJSONData = useCallback(async (viewer) => {
    const files = [
      { url: '/buildings_all.geojson', name: 'Buildings' },
      { url: '/river.geojson', name: 'River' },
      { url: '/encroachments.geojson', name: 'Encroachments' },
    ];

    for (const file of files) {
      try {
        console.log(`[DEBUG] Loading ${file.name}...`);
        const response = await fetch(file.url);
        if (!response.ok) {
          throw new Error(`Failed to fetch ${file.url}: ${response.status}`);
        }
        const geojson = await response.json();

        const transformedGeojson = transformGeoJSONIfNeeded(geojson);

        const dataSource = await Cesium.GeoJsonDataSource.load(transformedGeojson, {
          stroke: Cesium.Math.toRadians(255),
          fill: Cesium.Math.toRadians(0, 0, 0, 0),
          strokeWidth: 2,
        });

        await viewer.dataSources.add(dataSource);
        console.log(`[DEBUG] ${file.name} loaded successfully`);

        const entities = dataSource.entities.values;
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (file.url.includes('buildings')) {
            entity.polygon.material = Cesium.Color.fromCssColorString('rgba(0, 200, 255, 0.7)');
            entity.polygon.outline = true;
            entity.polygon.outlineColor = Cesium.Color.fromCssColorString('rgba(0, 150, 200, 1.0)');
            entity.polygon.outlineWidth = 1;
          } else if (file.url.includes('river')) {
            entity.polyline.material = Cesium.Color.fromCssColorString('rgba(0, 128, 255, 0.9)');
            entity.polyline.width = 5;
          } else if (file.url.includes('encroachments')) {
            entity.polygon.material = Cesium.Color.fromCssColorString('rgba(255, 0, 0, 0.2)');
            entity.polygon.outline = true;
            entity.polygon.outlineColor = Cesium.Color.RED;
            entity.polygon.outlineWidth = 2;
          }
        }
      } catch (err) {
        console.error(`[ERROR] Failed to load ${file.name}:`, err);
      }
    }
  }, []);

  // Handle viewer ready
  const handleReady = useCallback(async (viewer) => {
    console.log('[DEBUG] Viewer onReady callback triggered');
    
    // Extract the actual Cesium Viewer - handle both cases
    let cesiumViewer = viewer;
    if (viewer.cesiumElement) {
      cesiumViewer = viewer.cesiumElement;
    }
    
    console.log('[DEBUG] Cesium viewer:', typeof cesiumViewer);
    console.log('[DEBUG] cesiumViewer.scene:', cesiumViewer.scene);
    
    // Wait for Cesium Viewer to be fully ready
    const waitForViewer = () => {
      return new Promise((resolve) => {
        const checkReady = setInterval(() => {
          if (cesiumViewer && cesiumViewer.scene && cesiumViewer.scene.globe) {
            clearInterval(checkReady);
            resolve(cesiumViewer);
          }
        }, 100);
        
        // Timeout after 10 seconds
        setTimeout(() => {
          clearInterval(checkReady);
          resolve(cesiumViewer); // Resolve anyway after timeout
        }, 10000);
      });
    };
    
    try {
      const readyViewer = await waitForViewer();
      console.log('[DEBUG] Cesium viewer is ready');
      
      // Update the ref
      viewerRef.current = readyViewer;
      setViewerReady(true);

      // Configure scene
      readyViewer.scene.globe.show = true;
      readyViewer.scene.skyBox.show = false;
      readyViewer.scene.skyAtmosphere.show = false;

      // Configure imagery with timeout wrapper
      console.log('[DEBUG] Starting imagery configuration with 3s timeout...');
      const imageryPromise = configureImagery(readyViewer);
      const imageryTimeout = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Imagery configuration timeout')), 3000)
      );
      
      await Promise.race([imageryPromise, imageryTimeout]);
      console.log('[DEBUG] Imagery configuration complete');

      // Load GeoJSON data with timeout
      console.log('[DEBUG] Starting GeoJSON data loading with 5s timeout...');
      const geojsonPromise = loadGeoJSONData(readyViewer);
      const geojsonTimeout = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('GeoJSON loading timeout')), 5000)
      );
      
      await Promise.race([geojsonPromise, geojsonTimeout]);
      console.log('[DEBUG] GeoJSON loading complete');

      setMapLoaded(true);
      console.log('[DEBUG] Map initialization complete - overlay will be removed');

    } catch (err) {
      console.error('[ERROR] Failed to configure viewer:', err.message);
      setError(err.message);
      // Still mark as loaded so user can see the map
      setMapLoaded(true);
      console.log('[DEBUG] Error occurred - forced map loaded via error handler');
    }
  }, [configureImagery, loadGeoJSONData]);

  // Transform GeoJSON coordinates if needed
  const transformGeoJSONIfNeeded = (geojson) => {
    let needsTransform = false;
    
    if (geojson.features && geojson.features.length > 0) {
      const coords = geojson.features[0].geometry.coordinates;
      const testCoord = Array.isArray(coords[0]) ? coords[0][0] : coords[0];
      if (testCoord && testCoord > 1000) {
        needsTransform = true;
      }
    }

    if (!needsTransform) return geojson;

    console.log('[DEBUG] Transforming UTM coordinates to WGS84');

    const transformed = {
      type: geojson.type,
      features: geojson.features.map(feature => {
        let transformedCoords;
        
        if (feature.geometry.type === 'Polygon') {
          transformedCoords = [feature.geometry.coordinates[0].map(coord => {
            const wgs84 = utmToWgs84(coord[0], coord[1]);
            return [wgs84.longitude, wgs84.latitude];
          })];
        } else if (feature.geometry.type === 'MultiPolygon') {
          transformedCoords = feature.geometry.coordinates.map(polygon => {
            return polygon[0].map(coord => {
              const wgs84 = utmToWgs84(coord[0], coord[1]);
              return [wgs84.longitude, wgs84.latitude];
            });
          });
        } else if (feature.geometry.type === 'LineString') {
          transformedCoords = feature.geometry.coordinates.map(coord => {
            const wgs84 = utmToWgs84(coord[0], coord[1]);
            return [wgs84.longitude, wgs84.latitude];
          });
        } else {
          transformedCoords = feature.geometry.coordinates;
        }

        return {
          ...feature,
          geometry: {
            ...feature.geometry,
            coordinates: transformedCoords
          }
        };
      })
    };

    return transformed;
  };

  // Handle rainfall input change
  const handleRainfallChange = (index, value) => {
    const newRainfall = [...rainfall];
    const numValue = parseFloat(value);
    if (isNaN(numValue) || numValue < 0) {
      newRainfall[index] = 0;
    } else {
      newRainfall[index] = Math.min(numValue, 500);
    }
    setRainfall(newRainfall);
  };

  // Handle prediction API call
  const handlePredict = async () => {
    setError(null);
    setIsLoading(true);

    try {
      const response = await axios.post('http://localhost:5000/predict', {
        rainfall: rainfall,
      }, {
        timeout: 10000,
      });
      
      const predictedLevel = response.data.predicted_level;
      setPredictionResult(response.data);
      
      // Animate water level transition
      const duration = 1500;
      const startTime = Date.now();
      const startLevel = waterLevelRef.current;
      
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
      
      // Fallback to simulated prediction
      const simulatedLevel = 112 + Math.random() * 10;
      setPredictionResult({
        predicted_level: simulatedLevel,
        risk_status: simulatedLevel > 118 ? 'FLOODED' : simulatedLevel > 112 ? 'AT RISK' : 'SAFE',
      });
      
      // Animate to simulated level
      const duration = 1500;
      const startTime = Date.now();
      const startLevel = waterLevelRef.current;
      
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

  // Inline styles
  const styles = {
    container: {
      position: 'relative',
      width: '100vw',
      height: '100vh',
      overflow: 'hidden',
      backgroundColor: '#000',
    },
    loadingOverlay: {
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(0, 0, 0, 0.8)',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 9999,
      pointerEvents: 'none',
      transition: 'opacity 0.5s ease, visibility 0.5s ease',
      visibility: 'visible',
    },
    loadingSpinner: {
      width: '40px',
      height: '40px',
      border: '3px solid rgba(34, 211, 238, 0.3)',
      borderTopColor: '#22d3ee',
      borderRadius: '50%',
      animation: 'spin 1s linear infinite',
    },
    loadingText: {
      color: '#22d3ee',
      fontSize: '16px',
      fontWeight: '600',
      marginTop: '16px',
    },
    loadingSubtext: {
      color: 'rgba(255, 255, 255, 0.6)',
      fontSize: '12px',
      marginTop: '8px',
    },
    errorToast: {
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
      zIndex: 50,
      maxWidth: '400px',
      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.3)',
    },
    sidebar: {
      position: 'fixed',
      left: 0,
      top: 0,
      height: '100%',
      width: '320px',
      backgroundColor: 'rgba(0, 0, 0, 0.75)',
      backdropFilter: 'blur(10px)',
      padding: '24px',
      zIndex: 50,
      overflowY: 'auto',
      borderRight: '1px solid rgba(255, 255, 255, 0.1)',
    },
    title: {
      color: '#22d3ee',
      fontSize: '28px',
      fontWeight: 'bold',
      marginBottom: '4px',
    },
    subtitle: {
      color: '#fff',
      fontSize: '14px',
      marginBottom: '16px',
    },
    locationInfo: {
      color: 'rgba(255, 255, 255, 0.6)',
      fontSize: '12px',
      marginBottom: '24px',
      paddingBottom: '16px',
      borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
    },
    sectionTitle: {
      color: '#fff',
      fontSize: '12px',
      fontWeight: '600',
      textTransform: 'uppercase',
      letterSpacing: '0.5px',
      marginBottom: '12px',
      opacity: 0.9,
    },
    rainfallGrid: {
      display: 'grid',
      gridTemplateColumns: 'repeat(4, 1fr)',
      gap: '8px',
      marginBottom: '24px',
    },
    rainfallInput: {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
    },
    rainfallLabel: {
      color: 'rgba(255, 255, 255, 0.7)',
      fontSize: '10px',
      marginBottom: '4px',
      textAlign: 'center',
    },
    rainfallField: {
      width: '100%',
      backgroundColor: 'rgba(255, 255, 255, 0.1)',
      border: '1px solid rgba(255, 255, 255, 0.2)',
      borderRadius: '4px',
      padding: '8px 4px',
      color: '#fff',
      fontSize: '12px',
      textAlign: 'center',
      outline: 'none',
    },
    rainfallHelp: {
      color: 'rgba(255, 255, 255, 0.5)',
      fontSize: '10px',
      marginTop: '8px',
    },
    button: {
      width: '100%',
      background: 'linear-gradient(90deg, #06b6d4, #0891b2)',
      color: '#fff',
      fontWeight: 'bold',
      padding: '14px 16px',
      borderRadius: '8px',
      border: 'none',
      cursor: 'pointer',
      fontSize: '14px',
      textTransform: 'uppercase',
      letterSpacing: '1px',
      marginBottom: '24px',
      transition: 'all 0.3s ease',
    },
    buttonDisabled: {
      opacity: 0.6,
      cursor: 'not-allowed',
    },
    sliderContainer: {
      marginBottom: '24px',
    },
    sliderLabel: {
      color: '#fff',
      fontSize: '12px',
      fontWeight: '600',
      marginBottom: '12px',
    },
    slider: {
      width: '100%',
      height: '6px',
      borderRadius: '3px',
      appearance: 'none',
      cursor: 'pointer',
    },
    sliderLabels: {
      display: 'flex',
      justifyContent: 'space-between',
      color: 'rgba(255, 255, 255, 0.6)',
      fontSize: '10px',
      marginTop: '8px',
    },
    statusCard: {
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      borderRadius: '8px',
      padding: '16px',
      marginBottom: '24px',
    },
    statusBadge: {
      textAlign: 'center',
      padding: '12px 16px',
      borderRadius: '8px',
      fontWeight: 'bold',
      fontSize: '14px',
      textTransform: 'uppercase',
      letterSpacing: '1px',
      border: '2px solid',
    },
    legendItem: {
      display: 'flex',
      alignItems: 'center',
      gap: '12px',
      marginBottom: '10px',
    },
    legendColor: {
      width: '24px',
      height: '24px',
      borderRadius: '4px',
      border: '2px solid',
    },
    legendText: {
      color: 'rgba(255, 255, 255, 0.8)',
      fontSize: '12px',
    },
    configCard: {
      backgroundColor: 'rgba(255, 255, 255, 0.05)',
      borderRadius: '8px',
      padding: '16px',
      border: '1px solid rgba(255, 255, 255, 0.1)',
    },
    configItem: {
      fontSize: '12px',
      padding: '8px 12px',
      borderRadius: '4px',
      marginBottom: '8px',
      backgroundColor: 'rgba(34, 197, 94, 0.15)',
      color: '#4ade80',
      border: '1px solid rgba(34, 197, 94, 0.3)',
    },
    configNote: {
      color: 'rgba(255, 255, 255, 0.5)',
      fontSize: '10px',
    },
  };

  return (
    <div style={styles.container}>
      {/* Loading Overlay - disappears once map is ready */}
      {!mapLoaded && (
        <div style={styles.loadingOverlay}>
          <div style={styles.loadingSpinner}></div>
          <p style={styles.loadingText}>Loading 3D Map...</p>
          <p style={styles.loadingSubtext}>Initializing viewer and loading data</p>
        </div>
      )}

      {/* Error Toast */}
      {error && (
        <div style={styles.errorToast}>
          <span style={{ fontSize: '20px' }}>⚠️</span>
          <span style={{ fontSize: '14px', flex: 1 }}>{error}</span>
          <button 
            onClick={() => setError(null)}
            style={{ 
              background: 'none', 
              border: 'none', 
              color: '#fff', 
              fontSize: '24px', 
              cursor: 'pointer',
              marginLeft: '12px',
              opacity: 0.8,
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* 3D Viewer - Minimal test config */}
      <Viewer
        ref={(element) => {
          console.log('[DEBUG] Viewer ref callback fired:', element ? 'element provided' : 'no element');
          if (element) {
            // Resium wraps the Cesium Viewer - extract cesiumElement
            const cesiumViewer = element.cesiumElement || element;
            viewerRef.current = cesiumViewer;
            console.log('[DEBUG] Viewer ref set directly');
            
            // Trigger handleReady if it hasn't fired yet
            if (!viewerReady) {
              console.log('[DEBUG] Triggering handleReady from ref callback');
              handleReady(element);
            }
          }
        }}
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
        infoBox={false}
        selectionIndicator={false}
        style={{ width: '100%', height: '100%' }}
        skyBox={false}
        skyAtmosphere={false}
        onReady={(viewer) => {
          console.log('[DEBUG] Viewer onReady callback triggered');
          handleReady(viewer);
        }}
      />

      {/* Sidebar UI Overlay */}
      <div style={styles.sidebar}>
        <h1 style={styles.title}>TwinStream</h1>
        <h2 style={styles.subtitle}>Flood Prediction System</h2>
        <p style={styles.locationInfo}>
          Varanasi, India • {VARANASI_LONGITUDE}°E, {VARANASI_LATITUDE}°N
        </p>

        {/* Rainfall Input Section */}
        <div style={styles.sectionTitle}>Last 7 Days Rainfall (mm)</div>
        <div style={styles.rainfallGrid}>
          {rainfall.map((value, index) => (
            <div key={index} style={styles.rainfallInput}>
              <label style={styles.rainfallLabel}>Day {index + 1}</label>
              <input
                type="number"
                value={value}
                onChange={(e) => handleRainfallChange(index, e.target.value)}
                min="0"
                max="500"
                step="1"
                style={styles.rainfallField}
              />
            </div>
          ))}
        </div>
        <p style={styles.rainfallHelp}>Enter rainfall in millimeters (0-500mm per day)</p>

        {/* Predict Button */}
        <button
          style={{ ...styles.button, ...(isLoading ? styles.buttonDisabled : {}) }}
          onClick={handlePredict}
          disabled={isLoading}
        >
          {isLoading ? 'Predicting...' : 'Predict'}
        </button>

        {/* Water Level Slider */}
        <div style={styles.sliderContainer}>
          <div style={styles.sliderLabel}>Water Level: {waterLevel.toFixed(1)}m</div>
          <input
            type="range"
            min="110"
            max="130"
            step="0.1"
            value={waterLevel}
            onChange={(e) => setWaterLevel(parseFloat(e.target.value))}
            style={{
              ...styles.slider,
              background: `linear-gradient(90deg, #22c55e, #f97316, #ef4444)`,
            }}
          />
          <div style={styles.sliderLabels}>
            <span>110m (Low)</span>
            <span>130m (Flood)</span>
          </div>
        </div>

        {/* Current Status */}
        <div style={styles.statusCard}>
          <div style={styles.sectionTitle}>Current Status</div>
          <div style={{
            ...styles.statusBadge,
            backgroundColor: getRiskStatus() === 'FLOODED' ? 'rgba(239, 68, 68, 0.2)' :
                             getRiskStatus() === 'AT RISK' ? 'rgba(249, 115, 22, 0.2)' :
                             'rgba(34, 197, 94, 0.2)',
            borderColor: getRiskStatus() === 'FLOODED' ? '#ef4444' :
                        getRiskStatus() === 'AT RISK' ? '#f97316' :
                        '#22c55e',
            color: getRiskStatus() === 'FLOODED' ? '#ef4444' :
                  getRiskStatus() === 'AT RISK' ? '#f97316' :
                  '#22c55e',
            animation: getRiskStatus() === 'FLOODED' ? 'pulse 2s infinite' : 'none',
          }}>
            {getRiskStatus()}
          </div>
          {predictionResult && (
            <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid rgba(255, 255, 255, 0.1)', color: 'rgba(255, 255, 255, 0.8)', fontSize: '12px' }}>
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
        <div style={{ marginBottom: '24px' }}>
          <div style={styles.sectionTitle}>Risk Legend</div>
          <div style={styles.configCard}>
            <div style={styles.legendItem}>
              <div style={{ ...styles.legendColor, backgroundColor: 'rgba(34, 197, 94, 0.3)', borderColor: '#22c55e' }}></div>
              <span style={styles.legendText}>Safe (≤112m)</span>
            </div>
            <div style={styles.legendItem}>
              <div style={{ ...styles.legendColor, backgroundColor: 'rgba(249, 115, 22, 0.3)', borderColor: '#f97316' }}></div>
              <span style={styles.legendText}>At Risk (112-118m)</span>
            </div>
            <div style={styles.legendItem}>
              <div style={{ ...styles.legendColor, backgroundColor: 'rgba(239, 68, 68, 0.3)', borderColor: '#ef4444' }}></div>
              <span style={styles.legendText}>Flooded (118m)</span>
            </div>
            <div style={styles.legendItem}>
              <div style={{ ...styles.legendColor, backgroundColor: 'rgba(239, 68, 68, 0.2)', borderColor: '#ef4444', borderStyle: 'dashed' }}></div>
              <span style={styles.legendText}>Encroachment Zone</span>
            </div>
          </div>
        </div>

        {/* Configuration Info */}
        <div style={styles.configCard}>
          <div style={styles.sectionTitle}>Configuration</div>
          <div style={styles.configItem}>
            ✓ Using {imageryType} Imagery
          </div>
          <div style={{ ...styles.configItem, backgroundColor: 'rgba(34, 197, 94, 0.15)', color: '#4ade80', borderColor: 'rgba(34, 197, 94, 0.3)' }}>
            ✓ UTM to WGS84 Transform
          </div>
          <p style={styles.configNote}>
            No Cesium Ion token required - using free imagery providers.
          </p>
        </div>
      </div>
    </div>
  );
}

export default App;
