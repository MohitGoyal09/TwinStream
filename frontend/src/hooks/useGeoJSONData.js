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
        console.log(`[useGeoJSONData] ${dataName} parsed - ${geojson.features?.length || 0} features`);
        
        // Check if coordinates are in UTM format and need transformation
        if (isUTMFormat(geojson)) {
          console.log(`[useGeoJSONData] ${dataName} is in UTM format (EPSG:32644), transforming to WGS84...`);
          const transformed = transformGeoJSON(geojson);
          console.log(`[useGeoJSONData] ${dataName} transformed, has crs property:`, 'crs' in transformed);
          setData(transformed);
          console.log(`[useGeoJSONData] Successfully loaded and transformed ${dataName}`);
        } else {
          // Remove CRS property if present but coordinates are already in WGS84
          if (geojson.crs) {
            console.log(`[useGeoJSONData] ${dataName} has CRS property but coordinates appear to be in WGS84, removing CRS...`);
            // Destructure to completely remove crs property
            const { crs, ...cleaned } = geojson;
            setData(cleaned);
          } else {
            setData(geojson);
          }
          console.log(`[useGeoJSONData] Successfully loaded ${dataName}`);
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
