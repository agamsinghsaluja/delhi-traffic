-- query: average_density_by_hour
-- All available dates and cameras, one equal weight per retained camera-minute.
SELECT t.hour AS hour_ist, COUNT(*) AS camera_minutes,
       ROUND(AVG(f.queue_mean), 6) AS queue_mean,
       ROUND(AVG(f.stop_mean), 6) AS stop_mean
FROM FactTrafficMinute AS f
JOIN DimTime AS t USING (time_key)
GROUP BY t.hour
ORDER BY t.hour;

-- query: regime_frequency_by_approach_hour
-- Shares use classified minutes only; missing-history minutes have NULL regimes.
WITH counts AS (
    SELECT c.approach, t.hour AS hour_ist, f.cluster_id, f.regime_name,
           COUNT(*) AS camera_minutes
    FROM FactTrafficMinute AS f
    JOIN DimCamera AS c USING (camera_key)
    JOIN DimTime AS t USING (time_key)
    WHERE f.cluster_id IS NOT NULL
    GROUP BY c.approach, t.hour, f.cluster_id, f.regime_name
)
SELECT approach, hour_ist, cluster_id, regime_name, camera_minutes,
       ROUND(100.0 * camera_minutes /
             SUM(camera_minutes) OVER (PARTITION BY approach, hour_ist), 2) AS share_pct
FROM counts
ORDER BY approach, hour_ist, cluster_id;

-- query: weekday_vs_weekend
SELECT c.camera_id,
       CASE d.is_weekend WHEN 1 THEN 'Weekend' ELSE 'Weekday' END AS day_type,
       COUNT(DISTINCT d.date_key) AS recorded_days, COUNT(*) AS camera_minutes,
       ROUND(AVG(f.queue_mean), 6) AS queue_mean,
       ROUND(AVG(f.stop_mean), 6) AS stop_mean
FROM FactTrafficMinute AS f
JOIN DimDate AS d USING (date_key)
JOIN DimCamera AS c USING (camera_key)
GROUP BY c.camera_id, d.is_weekend
ORDER BY c.camera_id, d.is_weekend;

-- query: accuracy_errors_by_camera
SELECT p.model_name, c.camera_id, COUNT(*) AS predictions,
       SUM(p.correct) AS correct, SUM(1 - p.correct) AS errors,
       ROUND(100.0 * AVG(p.correct), 2) AS accuracy_pct
FROM FactPrediction AS p
JOIN DimCamera AS c USING (camera_key)
JOIN DimDate AS d USING (date_key)
WHERE d.partition = 'test'
GROUP BY p.model_name, c.camera_id
ORDER BY p.model_name, c.camera_id;

-- query: high_class_misses_by_hour
-- Hour is forecast ISSUE time, not target time. A miss is actual HIGH predicted otherwise.
SELECT t.hour AS issue_hour_ist, p.model_name, COUNT(*) AS actual_high,
       SUM(CASE WHEN p.predicted_class <> 'HIGH' THEN 1 ELSE 0 END) AS high_misses,
       ROUND(100.0 * SUM(CASE WHEN p.predicted_class <> 'HIGH' THEN 1 ELSE 0 END)
             / COUNT(*), 2) AS miss_pct
FROM FactPrediction AS p
JOIN DimTime AS t USING (time_key)
JOIN DimDate AS d USING (date_key)
WHERE d.partition = 'test' AND p.actual_class = 'HIGH'
GROUP BY t.hour, p.model_name
ORDER BY t.hour, p.model_name;
