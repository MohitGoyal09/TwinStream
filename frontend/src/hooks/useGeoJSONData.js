import { useState, useEffect } from 'react';
import { transformGeoJSON, isUTMFormat } from '../utils/coordTransform';

export const useGeoJSONData = (url, dataName, setDataLoading) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadData = async () => {
      try {
        if (setDataLoading) {
          setDataLoading(prev => ({ ...prev, [dataName]: true }));
        }
        
        console.log(`Fetching ${dataName} from ${url}...`);
        const response = await fetch(url);
        
        if (!response.ok) {
          throw new Error(`Failed to load ${dataName}: ${response.status} ${response.statusText}`);
        }
        
        const geojson = await response.json();
        
        // Check if coordinates are in UTM format and need transformation
        if (isUTMFormat(geojson)) {
          console.log(`${dataName} is in UTM format (EPSG:32644), transforming to WGS84...`);
          const transformed = transformGeoJSON(geojson);
          setData(transformed);
          console.log(`Successfully loaded and transformed ${dataName}`);
        } else {
          // Remove CRS property if present but coordinates are already in WGS84
          if (geojson.crs) {
            console.log(`${dataName} has CRS property but coordinates appear to be in WGS84, removing CRS...`);
            const cleaned = { ...geojson, crs: null };
            setData(cleaned);
          } else {
            setData(geojson);
          }
          console.log(`Successfully loaded ${dataName}`);
        }
      } catch (err) {
        console.error(`Error loading ${dataName}:`, err);
        setError(err.message);
      } finally {
        if (setDataLoading) {
          setDataLoading(prev => ({ ...prev, [dataName]: false }));
        }
      }
    };

    loadData();
  }, [url, dataName, setDataLoading]);

  return { data, error };
};
