PRAGMA foreign_keys = ON;

CREATE TABLE DimDate (
    date_key INTEGER PRIMARY KEY,
    date TEXT NOT NULL UNIQUE,
    day_of_week TEXT NOT NULL,
    is_weekend INTEGER NOT NULL CHECK (is_weekend IN (0, 1)),
    month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
    partition TEXT NOT NULL CHECK (partition IN ('train', 'val', 'test'))
);
CREATE TABLE DimTime (
    time_key INTEGER PRIMARY KEY CHECK (time_key BETWEEN 0 AND 1439),
    hour INTEGER NOT NULL CHECK (hour BETWEEN 0 AND 23),
    minute INTEGER NOT NULL CHECK (minute BETWEEN 0 AND 59),
    time_band TEXT NOT NULL,
    UNIQUE (hour, minute),
    CHECK (time_key = hour * 60 + minute)
);
CREATE TABLE DimCamera (
    camera_key INTEGER PRIMARY KEY,
    camera_id INTEGER NOT NULL UNIQUE CHECK (camera_id BETWEEN 1 AND 6),
    approach INTEGER NOT NULL CHECK (approach BETWEEN 1 AND 3),
    view TEXT NOT NULL CHECK (view IN ('front', 'rear'))
);
CREATE TABLE FactTrafficMinute (
    date_key INTEGER NOT NULL REFERENCES DimDate(date_key),
    time_key INTEGER NOT NULL REFERENCES DimTime(time_key),
    camera_key INTEGER NOT NULL REFERENCES DimCamera(camera_key),
    queue_mean REAL NOT NULL CHECK (queue_mean BETWEEN 0 AND 1),
    stop_mean REAL NOT NULL CHECK (stop_mean BETWEEN 0 AND queue_mean),
    queue_std REAL NOT NULL CHECK (queue_std >= 0),
    stop_std REAL NOT NULL CHECK (stop_std >= 0),
    n_valid INTEGER NOT NULL CHECK (n_valid BETWEEN 48 AND 60),
    coverage REAL NOT NULL CHECK (coverage BETWEEN 0.8 AND 1),
    cluster_id INTEGER,
    regime_name TEXT,
    PRIMARY KEY (date_key, time_key, camera_key),
    CHECK (ABS(coverage - n_valid / 60.0) < 0.000000001),
    CHECK ((cluster_id IS NULL AND regime_name IS NULL) OR
           (cluster_id IS NOT NULL AND cluster_id >= 0 AND regime_name IS NOT NULL))
);
-- Keys identify forecast ISSUE time (IST); actual_class is the outcome five minutes later.
-- Only persisted Phase 6 test predictions are loaded; no model is refitted or reevaluated.
CREATE TABLE FactPrediction (
    date_key INTEGER NOT NULL REFERENCES DimDate(date_key),
    time_key INTEGER NOT NULL REFERENCES DimTime(time_key),
    camera_key INTEGER NOT NULL REFERENCES DimCamera(camera_key),
    model_name TEXT NOT NULL,
    predicted_class TEXT NOT NULL CHECK (predicted_class IN ('LOW', 'MEDIUM', 'HIGH')),
    actual_class TEXT NOT NULL CHECK (actual_class IN ('LOW', 'MEDIUM', 'HIGH')),
    correct INTEGER NOT NULL CHECK (correct IN (0, 1)),
    PRIMARY KEY (date_key, time_key, camera_key, model_name),
    CHECK (correct = (predicted_class = actual_class))
);
CREATE INDEX idx_traffic_camera ON FactTrafficMinute(camera_key);
CREATE INDEX idx_traffic_time ON FactTrafficMinute(time_key);
CREATE INDEX idx_prediction_model_camera ON FactPrediction(model_name, camera_key);
CREATE INDEX idx_prediction_actual_time ON FactPrediction(actual_class, time_key);
