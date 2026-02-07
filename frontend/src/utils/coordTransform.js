import proj4 from 'proj4';

// Define EPSG:32644 (UTM Zone 44N) and EPSG:4326 (WGS84) projections
// EPSG:32644 is used for the source data (coordinates in meters)
// EPSG:4326 is WGS84 (lat/lon) which Cesium expects
proj4.defs('EPSG:32644', '+proj=utm +zone=44 +datum=WGS84 +units=m +no_defs');
proj4.defs('EPSG:4326', '+proj=longlat +datum=WGS84 +no_defs');

/**
 * Transforms a single coordinate pair from UTM (EPSG:32644) to WGS84 (EPSG:4326)
 * @param {number[]} coord - [x, y] coordinate in UTM format
 * @returns {number[]} - [longitude, latitude] in WGS84 format
 */
export const transformCoord = (coord) => {
  const [x, y] = coord;
  const result = proj4('EPSG:32644', 'EPSG:4326', [x, y]);
  return [result[0], result[1]]; // [longitude, latitude]
};

/**
 * Recursively transforms all coordinates in a GeoJSON geometry
 * Handles Point, LineString, Polygon, MultiPoint, MultiLineString, MultiPolygon, and GeometryCollection
 * @param {object} geometry - GeoJSON geometry object
 * @returns {object} - Transformed GeoJSON geometry with WGS84 coordinates
 */
export const transformGeometry = (geometry) => {
  if (!geometry || !geometry.coordinates) {
    return geometry;
  }

  const type = geometry.type;
  const coords = geometry.coordinates;

  switch (type) {
    case 'Point': {
      return {
        ...geometry,
        coordinates: transformCoord(coords)
      };
    }

    case 'LineString': {
      return {
        ...geometry,
        coordinates: coords.map(transformCoord)
      };
    }

    case 'Polygon': {
      return {
        ...geometry,
        coordinates: coords.map(ring => ring.map(transformCoord))
      };
    }

    case 'MultiPoint': {
      return {
        ...geometry,
        coordinates: coords.map(transformCoord)
      };
    }

    case 'MultiLineString': {
      return {
        ...geometry,
        coordinates: coords.map(line => line.map(transformCoord))
      };
    }

    case 'MultiPolygon': {
      return {
        ...geometry,
        coordinates: coords.map(polygon => polygon.map(ring => ring.map(transformCoord)))
      };
    }

    case 'GeometryCollection': {
      return {
        ...geometry,
        geometries: geometry.geometries.map(transformGeometry)
      };
    }

    default:
      return geometry;
  }
};

/**
 * Transforms a GeoJSON FeatureCollection from UTM (EPSG:32644) to WGS84 (EPSG:4326)
 * Also removes or updates the CRS property since Cesium doesn't recognize URN format
 * @param {object} geojson - GeoJSON FeatureCollection with UTM coordinates
 * @returns {object} - Transformed GeoJSON with WGS84 coordinates
 */
export const transformGeoJSON = (geojson) => {
  if (!geojson) return null;

  // If already in WGS84 (no CRS or CRS is WGS84), return as is but remove CRS property
  const crs = geojson.crs;
  if (!crs) {
    return geojson;
  }
  
  if (crs.properties && crs.properties.name && crs.properties.name.includes('4326')) {
    // Already WGS84, but remove CRS property to avoid Cesium parsing issues
    const { crs: _, ...rest } = geojson;
    return rest;
  }

  console.log('[coordTransform] Transforming GeoJSON from EPSG:32644 to EPSG:4326...');
  console.log('[coordTransform] Original CRS:', crs?.properties?.name);

  // Transform each feature - DO NOT include crs property at all
  const transformed = {
    type: geojson.type,
    name: geojson.name,
    // Explicitly NOT including crs property - Cesium defaults to WGS84
    features: []
  };

  // Transform each feature
  if (geojson.features) {
    transformed.features = geojson.features.map(feature => {
      if (!feature) return null;

      return {
        type: feature.type,
        properties: feature.properties ? { ...feature.properties } : {},
        geometry: transformGeometry(feature.geometry)
      };
    }).filter(Boolean); // Remove any null features
  }

  console.log(`[coordTransform] Transformed ${transformed.features.length} features from UTM to WGS84`);
  
  // Verify first feature coordinates are now in WGS84 range
  if (transformed.features.length > 0) {
    const firstGeom = transformed.features[0].geometry;
    if (firstGeom && firstGeom.coordinates) {
      let sampleCoord;
      if (firstGeom.type === 'Polygon') {
        sampleCoord = firstGeom.coordinates[0][0];
      } else if (firstGeom.type === 'MultiPolygon') {
        sampleCoord = firstGeom.coordinates[0][0][0];
      }
      if (sampleCoord) {
        console.log(`[coordTransform] Sample transformed coordinate: [${sampleCoord[0].toFixed(6)}, ${sampleCoord[1].toFixed(6)}]`);
      }
    }
  }

  return transformed;
};

/**
 * Checks if a GeoJSON file appears to be in UTM format
 * UTM coordinates typically have large values (easting 100,000-1,000,000, northing >0)
 * @param {object} geojson - GeoJSON object to check
 * @returns {boolean} - True if coordinates appear to be in UTM format
 */
export const isUTMFormat = (geojson) => {
  if (!geojson || !geojson.features) return false;

  // Check the CRS property
  const crs = geojson.crs;
  if (crs && crs.properties && crs.properties.name) {
    const crsName = crs.properties.name;
    if (crsName.includes('32644') || crsName.includes('UTM')) {
      return true;
    }
  }

  // Check coordinates if CRS is not available
  for (const feature of geojson.features) {
    if (feature && feature.geometry && feature.geometry.coordinates) {
      const coords = feature.geometry.coordinates;

      // Helper function to get a sample coordinate
      const getSampleCoord = (arr) => {
        if (Array.isArray(arr[0])) {
          if (Array.isArray(arr[0][0])) {
            return arr[0][0][0]; // MultiPolygon -> first polygon -> first ring -> first coord
          }
          return arr[0]; // Polygon or LineString -> first coord
        }
        return arr; // Point
      };

      const sample = getSampleCoord(coords);
      if (sample && sample.length >= 2) {
        // UTM coordinates typically have easting > 100,000 and northing > 1,000,000 for this region
        // WGS84 coordinates are typically between -180 to 180 (lon) and -90 to 90 (lat)
        const [x, y] = sample;
        if (x > 100000 && y > 1000000) {
          return true;
        }
      }
    }
  }

  return false;
};
