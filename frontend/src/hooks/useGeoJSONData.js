import { useState, useEffect } from 'react';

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
        console.log(`Successfully loaded ${dataName}`);
        setData(geojson);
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
