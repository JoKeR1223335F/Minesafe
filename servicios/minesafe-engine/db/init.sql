-- MineSafe Cloud - Esquema PostgreSQL + TimescaleDB (Cap. VIII)
CREATE EXTENSION IF NOT EXISTS timescaledb;

-- Telemetría de wearables (serie temporal)
CREATE TABLE IF NOT EXISTS wearable_telemetry (
    time        TIMESTAMPTZ NOT NULL,
    worker_id   UUID NOT NULL,
    device_id   UUID NOT NULL,
    latitude    DOUBLE PRECISION,
    longitude   DOUBLE PRECISION,
    zone        TEXT,
    battery     SMALLINT,
    gas_co      REAL,
    gas_h2s     REAL,
    gas_o2      REAL,
    temperature REAL,
    heart_rate  SMALLINT,
    status      TEXT
);
SELECT create_hypertable('wearable_telemetry', 'time', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_wearable_worker_time ON wearable_telemetry (worker_id, time DESC);

-- Telemetría de sensores ambientales (serie temporal)
CREATE TABLE IF NOT EXISTS sensor_telemetry (
    time        TIMESTAMPTZ NOT NULL,
    sensor_id   UUID NOT NULL,
    zone        TEXT,
    gas_co      REAL,
    gas_h2s     REAL,
    gas_ch4     REAL,
    o2_level    REAL,
    temperature REAL,
    humidity    REAL,
    pm25        REAL,
    noise       REAL
);
SELECT create_hypertable('sensor_telemetry', 'time', if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS idx_sensor_sensor_time ON sensor_telemetry (sensor_id, time DESC);

-- Trabajadores (relacional)
CREATE TABLE IF NOT EXISTS workers (
    worker_id     UUID PRIMARY KEY,
    code          TEXT UNIQUE NOT NULL,
    full_name     TEXT NOT NULL,
    area          TEXT,
    position      TEXT,
    shift         TEXT,
    device_id     UUID,
    active        BOOLEAN DEFAULT TRUE,
    created_at    TIMESTAMPTZ DEFAULT NOW()
);

-- Alertas (relacional)
CREATE TABLE IF NOT EXISTS alerts (
    alert_id      UUID PRIMARY KEY,
    time          TIMESTAMPTZ NOT NULL,
    worker_id     UUID,
    sensor_id     UUID,
    type          TEXT NOT NULL,
    severity      TEXT NOT NULL,
    zone          TEXT,
    value         REAL,
    threshold     REAL,
    status        TEXT DEFAULT 'active',
    resolved_at   TIMESTAMPTZ,
    resolved_by   UUID
);
CREATE INDEX IF NOT EXISTS idx_alerts_status_time ON alerts (status, time DESC);

-- Compresión (a los 7 días) y retención (12 meses)
ALTER TABLE wearable_telemetry SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'worker_id, device_id'
);
SELECT add_compression_policy('wearable_telemetry', INTERVAL '7 days', if_not_exists => TRUE);

ALTER TABLE sensor_telemetry SET (
    timescaledb.compress,
    timescaledb.compress_segmentby = 'sensor_id'
);
SELECT add_compression_policy('sensor_telemetry', INTERVAL '7 days', if_not_exists => TRUE);

SELECT add_retention_policy('wearable_telemetry', INTERVAL '12 months', if_not_exists => TRUE);
SELECT add_retention_policy('sensor_telemetry', INTERVAL '12 months', if_not_exists => TRUE);
