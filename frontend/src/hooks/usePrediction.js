import { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { API_URL, PREDICT_TIMEOUT, WATER_LEVEL, HYDROLOGY } from '../utils/constants';

export default function usePrediction(setWaterLevel, waterLevelRef, manningFactor = 1.0) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const animationRef = useRef(null);

  const clearError = useCallback(() => setError(null), []);

  function animateToLevel(targetLevel) {
    if (animationRef.current) {
      cancelAnimationFrame(animationRef.current);
    }

    const startLevel = waterLevelRef.current;
    const startTime = Date.now();
    const duration = 1500;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setWaterLevel(startLevel + (targetLevel - startLevel) * eased);
      if (progress < 1) {
        animationRef.current = requestAnimationFrame(tick);
      }
    };
    animationRef.current = requestAnimationFrame(tick);
  }

  const predict = useCallback(async (rainfall) => {
    // Validate: rainfall must be an array of 7 numbers
    if (
      !Array.isArray(rainfall) ||
      rainfall.length !== 7 ||
      !rainfall.every((v) => typeof v === 'number' && !Number.isNaN(v))
    ) {
      setError('Invalid input: rainfall must be an array of 7 numbers.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await axios.post(
        `${API_URL}/predict`,
        {
          rainfall,
          current_level: waterLevelRef.current,
        },
        { timeout: PREDICT_TIMEOUT }
      );

      // Apply Manning's roughness adjustment to predicted level
      // depth ∝ n^(3/5): scale the depth above river bed
      const data = response.data;
      let adjustedLevel = data.predicted_level;
      if (manningFactor !== 1.0) {
        const depthAboveBed = data.predicted_level - HYDROLOGY.RIVER_BED;
        const adjustedDepth = depthAboveBed * manningFactor;
        adjustedLevel = Math.min(WATER_LEVEL.MAX, HYDROLOGY.RIVER_BED + adjustedDepth);
        console.log(`[Manning] Depth ${depthAboveBed.toFixed(2)}m × ${manningFactor.toFixed(2)} = ${adjustedDepth.toFixed(2)}m → Level: ${adjustedLevel.toFixed(2)}m`);
      }

      setResult({
        predicted_level: adjustedLevel,
        risk_status: data.risk_status,
        confidence: data.confidence,
        raw_water_level: data.raw_water_level,
        model_status: data.model_status,
      });

      animateToLevel(adjustedLevel);
    } catch (err) {
      // Build error message
      let message;
      if (err.response) {
        const status = err.response.status;
        const errMsg = err.response.data?.error || err.response.statusText;
        message = `API Error: ${status} - ${errMsg}`;
      } else {
        message = 'Cannot reach prediction server. Make sure backend is running on port 5000.';
      }
      setError(message);

      // ── Simulated fallback prediction ──
      // New model: water level = riverbed (58) + rain-based offset
      const avgRainfall = rainfall.reduce((sum, v) => sum + v, 0) / rainfall.length;
      const randomOffset = (Math.random() - 0.5) * 0.2;

      // Calibrated Simulation based on factual ranges:
      // Dry: ~56-59m (Base ~0.5m above bed)
      // Normal: ~58-66m
      // Heavy: ~66-70.2m
      // Extreme: ~71.3-73.9m

      // Heuristic: Level = Base + Factor * sqrt(avgRainfall)
      // Base = 0.5m (relative to bed)
      // Factor = 1.2
      // Avg=0 -> 0.5m (58.5m abs)
      // Avg=8 (Normal) -> 0.5 + 1.2*2.8 = 3.9m (61.9m abs)
      // Avg=50 (Heavy) -> 0.5 + 1.2*7.1 = 9.0m (67.0m abs)
      // Avg=150 (Extreme) -> 0.5 + 1.2*12.2 = 15.1m (73.1m abs)

      const rawLevel = 0.5 + 1.2 * Math.sqrt(avgRainfall) + randomOffset;
      const absoluteLevel = HYDROLOGY.RIVER_BED + rawLevel;
      const simulatedLevel = Math.min(
        WATER_LEVEL.MAX,
        Math.max(WATER_LEVEL.MIN, absoluteLevel)
      );

      // Apply Manning's factor to simulated level too
      let finalSimLevel = simulatedLevel;
      if (manningFactor !== 1.0) {
        const depthAboveBed = simulatedLevel - HYDROLOGY.RIVER_BED;
        finalSimLevel = Math.min(WATER_LEVEL.MAX, HYDROLOGY.RIVER_BED + depthAboveBed * manningFactor);
      }

      const simulatedResult = {
        predicted_level: parseFloat(finalSimLevel.toFixed(2)),
        risk_status:
          finalSimLevel > 74
            ? 'FLOODED'
            : finalSimLevel > HYDROLOGY.DANGER_LEVEL
              ? 'AT RISK'
              : finalSimLevel > 66
                ? 'ELEVATED'
                : 'SAFE',
        confidence: 0,
        raw_water_level: parseFloat(rawLevel.toFixed(2)),
      };

      setResult(simulatedResult);
      animateToLevel(simulatedResult.predicted_level);
    } finally {
      setIsLoading(false);
    }
  }, [setWaterLevel, waterLevelRef, manningFactor]);

  return { predict, result, error, isLoading, clearError };
}
