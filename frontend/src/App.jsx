import { useState, useEffect, useCallback, useRef } from 'react';
import { Viewer } from 'resium';
import axios from 'axios';
import proj4 from 'proj4';
import './index.css';

// Cesium will be available globally via vite-plugin-cesium
const Cesium = window.Cesium;

// Debug: Check Cesium availability
console.log('[DEBUG] Cesium from vite-plugin-cesium:', typeof Cesium);

// Varanasi coordinates for camera positioning
const VARANASI_LONGITUDE = 83.0103;
const VARANASI_LATITUDE = 25.3176;
const VARANASI_HEIGHT = 5000;

// Define coordinate systems for UTM Zone 44N and WGS84
// EPSG:32644 - WGS 84 / UTM zone 44N
proj4.defs('EPSG:32644', '+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs');
// EPSG:4326 - WGS84 (lat/lon)
proj4.defs('EPSG:4326', '+proj=longlat +datum=WGS84 +no_defs');

// UTM to WGS84 transformation using proj4
function utmToWgs84(utmEasting, utmNorthing) {
  try {
    const [longitude, latitude] = proj4('EPSG:32644', 'EPSG:4326', [utmEasting, utmNorthing]);
    return { longitude, latitude };
  } catch (err) {
    console.error('[ERROR] proj4 transformation failed:', err);
    // Fallback to approximate calculation
    return {
      longitude: 83.0 + (utmEasting - 697000) / 100000,
      latitude: 25.3 + (utmNorthing - 2800000) / 100000,
    };
  }
}

function App() {
  const viewerRef = useRef(null);
  const initializingRef = useRef(false); // Track if initialization has started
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

  // Effect to initialize viewer when ref is set and viewer is ready
  useEffect(() => {
    // Only run if viewerReady is true and not already initializing
    if (!viewerReady || initializingRef.current) return;
    
    const viewer = viewerRef.current;
    
    // Check if viewer is fully ready
    if (!viewer || 
        !viewer.scene || 
        !viewer.scene.globe || 
        !viewer.dataSources || 
        !viewer.imageryLayers ||
        viewer.isDestroyed?.()) {
      return;
    }
    
    console.log('[DEBUG] Viewer is ready in effect - starting initialization');
    initializingRef.current = true;
    
    // Async initialization
    const doInit = async () => {
      try {
        // Set up scene
        viewer.scene.globe.show = true;
        if (viewer.scene.skyBox) viewer.scene.skyBox.show = false;
        if (viewer.scene.skyAtmosphere) viewer.scene.skyAtmosphere.show = false;
        console.log('[DEBUG] Scene configured');

        // Configure imagery
        console.log('[DEBUG] Starting imagery configuration...');
        // Remove all existing layers
        viewer.imageryLayers.removeAll();
        
        try {
          // Use the constructor syntax (works with older Cesium versions)
          const provider = new Cesium.OpenStreetMapImageryProvider({
            url: 'https://tile.openstreetmap.org/'
          });
          viewer.imageryLayers.addImageryProvider(provider);
          setImageryType('OpenStreetMap');
          console.log('[DEBUG] Imagery configuration complete');
        } catch (err) {
          console.warn('[WARN] OSM imagery failed, trying Bing:', err.message);
          try {
            // Fallback to Bing Maps
            const bingProvider = new Cesium.BingMapsImageryProvider({
              url: 'https://dev.virtualearth.net',
              key: 'get-your-own-key', // This won't work without a real key
              mapStyle: Cesium.BingMapsStyle.AERIAL,
            });
            viewer.imageryLayers.addImageryProvider(bingProvider);
            setImageryType('Bing');
          } catch (err2) {
            console.warn('[WARN] All imagery failed:', err2.message);
            setImageryType('none');
          }
        }

        // Load GeoJSON data inline
        console.log('[DEBUG] Starting GeoJSON data loading...');
        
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
            console.log(`[DEBUG] ${file.name} fetched - ${geojson.features?.length || 0} features`);

            // Transform coordinates if needed
            let transformedGeojson = geojson;
            
            // Check if transformation is needed (UTM coordinates are > 1000)
            if (geojson.features && geojson.features.length > 0) {
              const geometry = geojson.features[0].geometry;
              let testValue = null;
              
              if (geometry.type === 'MultiPolygon') {
                testValue = geometry.coordinates[0]?.[0]?.[0]?.[0];
              } else if (geometry.type === 'Polygon') {
                testValue = geometry.coordinates[0]?.[0]?.[0];
              } else if (geometry.type === 'LineString') {
                testValue = geometry.coordinates[0]?.[0];
              }
              
              if (testValue && testValue > 1000) {
                console.log('[DEBUG] Transforming UTM to WGS84, sample:', testValue);
                
                const transformCoord = (coord) => {
                  const [lon, lat] = proj4('EPSG:32644', 'EPSG:4326', [coord[0], coord[1]]);
                  return [lon, lat];
                };
                const transformRing = (ring) => ring.map(transformCoord);
                const transformPolygon = (polygon) => polygon.map(transformRing);
                
                transformedGeojson = {
                  ...geojson,
                  features: geojson.features.map(feature => {
                    let transformedCoords;
                    const geomType = feature.geometry.type;
                    
                    if (geomType === 'Polygon') {
                      transformedCoords = transformPolygon(feature.geometry.coordinates);
                    } else if (geomType === 'MultiPolygon') {
                      transformedCoords = feature.geometry.coordinates.map(transformPolygon);
                    } else if (geomType === 'LineString') {
                      transformedCoords = transformRing(feature.geometry.coordinates);
                    } else {
                      transformedCoords = feature.geometry.coordinates;
                    }
                    
                    return {
                      ...feature,
                      geometry: { ...feature.geometry, coordinates: transformedCoords }
                    };
                  })
                };
                console.log('[DEBUG] Transformation complete');
              }
            }
            
            // Remove the CRS property as Cesium doesn't understand UTM CRS definitions
            // We've already transformed to WGS84 or the data is already in WGS84
            if (transformedGeojson.crs) {
              delete transformedGeojson.crs;
              console.log('[DEBUG] Removed CRS property from GeoJSON');
            }

            const dataSource = await Cesium.GeoJsonDataSource.load(transformedGeojson, {
              stroke: Cesium.Color.CYAN,
              fill: Cesium.Color.CYAN.withAlpha(0.5),
              strokeWidth: 2,
              clampToGround: true,
            });

            await viewer.dataSources.add(dataSource);
            console.log(`[DEBUG] ${file.name} added to viewer with ${dataSource.entities.values.length} entities`);

            // Style entities
            const entities = dataSource.entities.values;
            for (let i = 0; i < entities.length; i++) {
              const entity = entities[i];
              if (file.url.includes('buildings') && entity.polygon) {
                entity.polygon.material = Cesium.Color.CYAN.withAlpha(0.7);
                entity.polygon.outline = true;
                entity.polygon.outlineColor = Cesium.Color.CYAN;
              } else if (file.url.includes('river') && entity.polyline) {
                entity.polyline.material = Cesium.Color.BLUE.withAlpha(0.9);
                entity.polyline.width = 5;
              } else if (file.url.includes('encroachments') && entity.polygon) {
                entity.polygon.material = Cesium.Color.RED.withAlpha(0.2);
                entity.polygon.outline = true;
                entity.polygon.outlineColor = Cesium.Color.RED;
              }
            }
            console.log(`[DEBUG] ${file.name} styling complete`);
          } catch (err) {
            console.error(`[ERROR] Failed to load ${file.name}:`, err);
          }
        }
        
        console.log('[DEBUG] GeoJSON loading complete');
        setMapLoaded(true);
        console.log('[DEBUG] Map initialization complete');

      } catch (err) {
        console.error('[ERROR] Failed to configure viewer:', err);
        setError(err.message);
        initializingRef.current = false;
        setMapLoaded(true);
      }
    };
    
    doInit();
  }, [viewerReady]); // Run when viewerReady changes

  // Configure imagery with multiple fallback options
  const configureImagery = useCallback(async (viewer) => {
    console.log('[DEBUG] configureImagery called');
    
    // Guard: ensure viewer and imageryLayers are available
    if (!viewer || !viewer.imageryLayers) {
      console.warn('[WARN] Cannot configure imagery - viewer or imageryLayers not available');
      return;
    }
    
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
    // Guard: ensure viewer and dataSources are available
    if (!viewer || !viewer.dataSources) {
      console.warn('[WARN] Cannot load GeoJSON - viewer or dataSources not available');
      return;
    }
    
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
        console.log(`[DEBUG] ${file.name} fetched - ${geojson.features?.length || 0} features`);

        const transformedGeojson = transformGeoJSONIfNeeded(geojson);
        
        // Log a sample coordinate to verify transformation
        if (transformedGeojson.features?.length > 0) {
          const firstCoords = transformedGeojson.features[0].geometry.coordinates;
          console.log(`[DEBUG] ${file.name} first coord sample:`, 
            Array.isArray(firstCoords[0]) ? 
              (Array.isArray(firstCoords[0][0]) ? firstCoords[0][0][0] : firstCoords[0][0]) :
              firstCoords[0]
          );
        }

        const dataSource = await Cesium.GeoJsonDataSource.load(transformedGeojson, {
          stroke: Cesium.Color.CYAN,
          fill: Cesium.Color.CYAN.withAlpha(0.5),
          strokeWidth: 2,
          clampToGround: true,
        });

        await viewer.dataSources.add(dataSource);
        console.log(`[DEBUG] ${file.name} added to viewer with ${dataSource.entities.values.length} entities`);

        const entities = dataSource.entities.values;
        console.log(`[DEBUG] Styling ${entities.length} ${file.name} entities...`);
        
        for (let i = 0; i < entities.length; i++) {
          const entity = entities[i];
          if (file.url.includes('buildings')) {
            if (entity.polygon) {
              entity.polygon.material = Cesium.Color.CYAN.withAlpha(0.7);
              entity.polygon.outline = true;
              entity.polygon.outlineColor = Cesium.Color.CYAN;
              entity.polygon.outlineWidth = 1;
            }
          } else if (file.url.includes('river')) {
            if (entity.polyline) {
              entity.polyline.material = Cesium.Color.BLUE.withAlpha(0.9);
              entity.polyline.width = 5;
            }
          } else if (file.url.includes('encroachments')) {
            if (entity.polygon) {
              entity.polygon.material = Cesium.Color.RED.withAlpha(0.2);
              entity.polygon.outline = true;
              entity.polygon.outlineColor = Cesium.Color.RED;
              entity.polygon.outlineWidth = 2;
            }
          }
        }
        console.log(`[DEBUG] ${file.name} styling complete`);
      } catch (err) {
        console.error(`[ERROR] Failed to load ${file.name}:`, err);
      }
    }
  }, []);

  // Initialize the viewer once it's ready
  const initializeViewer = useCallback(async (viewer) => {
    console.log('[DEBUG] initializeViewer called');
    
    // Skip if already initialized or initializing (use ref for synchronous check)
    if (initializingRef.current) {
      console.log('[DEBUG] Viewer already initializing/ready, skipping re-initialization');
      return;
    }
    initializingRef.current = true;
    
    try {
      console.log('[DEBUG] Cesium viewer is ready - starting configuration');
      
      // Update the ref and state
      viewerRef.current = viewer;
      setViewerReady(true);

      // Configure scene
      if (viewer.scene && viewer.scene.globe) {
        viewer.scene.globe.show = true;
        console.log('[DEBUG] Globe configured');
      }
      if (viewer.scene && viewer.scene.skyBox) {
        viewer.scene.skyBox.show = false;
      }
      if (viewer.scene && viewer.scene.skyAtmosphere) {
        viewer.scene.skyAtmosphere.show = false;
      }

      // Configure imagery
      console.log('[DEBUG] Starting imagery configuration...');
      try {
        await configureImagery(viewer);
        console.log('[DEBUG] Imagery configuration complete');
      } catch (err) {
        console.warn('[WARN] Imagery configuration failed:', err.message);
      }

      // Load GeoJSON data
      console.log('[DEBUG] Starting GeoJSON data loading...');
      try {
        await loadGeoJSONData(viewer);
        console.log('[DEBUG] GeoJSON loading complete');
      } catch (err) {
        console.warn('[WARN] GeoJSON loading failed:', err.message);
      }

      setMapLoaded(true);
      console.log('[DEBUG] Map initialization complete - overlay will be removed');

    } catch (err) {
      console.error('[ERROR] Failed to configure viewer:', err.message);
      setError(err.message);
      // Reset initializing ref to allow retry attempts
      initializingRef.current = false;
      // Still mark as loaded so user can see the map
      setMapLoaded(true);
      console.log('[DEBUG] Error occurred - forced map loaded via error handler');
    }
  }, [configureImagery, loadGeoJSONData]);

  // Transform GeoJSON coordinates if needed
  const transformGeoJSONIfNeeded = (geojson) => {
    let needsTransform = false;
    
    // Check first feature to detect if coordinates need transformation
    if (geojson.features && geojson.features.length > 0) {
      const geometry = geojson.features[0].geometry;
      let testValue = null;
      
      // Navigate to actual coordinate values based on geometry type
      if (geometry.type === 'Point') {
        testValue = geometry.coordinates[0];
      } else if (geometry.type === 'LineString') {
        testValue = geometry.coordinates[0]?.[0];
      } else if (geometry.type === 'Polygon') {
        testValue = geometry.coordinates[0]?.[0]?.[0];
      } else if (geometry.type === 'MultiPolygon') {
        testValue = geometry.coordinates[0]?.[0]?.[0]?.[0];
      }
      
      // UTM coordinates are typically in the hundreds of thousands
      if (testValue && testValue > 1000) {
        needsTransform = true;
        console.log('[DEBUG] Detected UTM coordinates, will transform. Sample value:', testValue);
      }
    }

    if (!needsTransform) {
      console.log('[DEBUG] Coordinates appear to be WGS84, no transformation needed');
      return geojson;
    }

    console.log('[DEBUG] Transforming UTM coordinates to WGS84...');
    
    // Helper to transform a single coordinate pair
    const transformCoord = (coord) => {
      const wgs84 = utmToWgs84(coord[0], coord[1]);
      return [wgs84.longitude, wgs84.latitude];
    };
    
    // Helper to transform a ring (array of coordinates)
    const transformRing = (ring) => ring.map(transformCoord);
    
    // Helper to transform a polygon (array of rings)
    const transformPolygon = (polygon) => polygon.map(transformRing);

    const transformed = {
      type: geojson.type,
      features: geojson.features.map(feature => {
        let transformedCoords;
        const geomType = feature.geometry.type;
        
        try {
          if (geomType === 'Point') {
            transformedCoords = transformCoord(feature.geometry.coordinates);
          } else if (geomType === 'LineString') {
            transformedCoords = transformRing(feature.geometry.coordinates);
          } else if (geomType === 'Polygon') {
            transformedCoords = transformPolygon(feature.geometry.coordinates);
          } else if (geomType === 'MultiPolygon') {
            // MultiPolygon: array of polygons, each polygon is array of rings
            transformedCoords = feature.geometry.coordinates.map(transformPolygon);
          } else if (geomType === 'MultiLineString') {
            transformedCoords = feature.geometry.coordinates.map(transformRing);
          } else {
            transformedCoords = feature.geometry.coordinates;
          }
        } catch (err) {
          console.error('[ERROR] Failed to transform coordinates:', err, feature.geometry);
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
    
    console.log('[DEBUG] Transformation complete for', geojson.features.length, 'features');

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
            
            // Check if cesiumViewer is valid and has required properties
            if (cesiumViewer && 
                cesiumViewer.scene && 
                cesiumViewer.scene.globe &&
                cesiumViewer.dataSources &&
                cesiumViewer.imageryLayers) {
              
              viewerRef.current = cesiumViewer;
              console.log('[DEBUG] Viewer ref set with valid cesiumViewer');
              
              // Trigger state update to run useEffect
              if (!viewerReady) {
                setViewerReady(true);
              }
            } else {
              // Store ref even if not fully ready, will be checked later
              viewerRef.current = cesiumViewer;
              console.log('[DEBUG] Viewer ref set but not fully ready yet');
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
