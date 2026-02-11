import { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { API_URL, PREDICT_TIMEOUT, WATER_LEVEL } from '../utils/constants';

export default function usePrediction(setWaterLevel, waterLevelRef) {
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
          current_level: waterLevelRef.current 
        },
        { timeout: PREDICT_TIMEOUT }
      );

      const data = response.data;
      setResult({
        predicted_level: data.predicted_level,
        risk_status: data.risk_status,
        confidence: data.confidence,
      });

      animateToLevel(data.predicted_level);
    } catch (err) {
      // Build error message
      let message;
      if (err.response) {
        const status = err.response.status;
        const errMsg = err.response.data?.message || err.response.statusText;
        message = `API Error: ${status} - ${errMsg}`;
      } else {
        message = 'Cannot reach prediction server. Make sure backend is running on port 5000.';
      }
      setError(message);

      // Simulated fallback prediction
      const avgRainfall = rainfall.reduce((sum, v) => sum + v, 0) / rainfall.length;
      const randomOffset = (Math.random() - 0.5) * 1.0; // ±0.5
      const rawLevel = 112 + (avgRainfall / 50) * 2 + randomOffset;
      const simulatedLevel = Math.min(
        WATER_LEVEL.MAX,
        Math.max(WATER_LEVEL.MIN, rawLevel)
      );

      const simulatedResult = {
        predicted_level: parseFloat(simulatedLevel.toFixed(2)),
        risk_status:
          simulatedLevel <= 112
            ? 'Safe'
            : simulatedLevel <= 118
              ? 'At Risk'
              : 'Danger',
        confidence: 0,
      };

      setResult(simulatedResult);
      animateToLevel(simulatedResult.predicted_level);
    } finally {
      setIsLoading(false);
    }
  }, [setWaterLevel, waterLevelRef]);

  return { predict, result, error, isLoading, clearError };
}
