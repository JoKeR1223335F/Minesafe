-- PostgreSQL 17 + TimescaleDB; ejecutar antes de --database.
CREATE EXTENSION IF NOT EXISTS timescaledb;

CREATE TABLE IF NOT EXISTS gas_measurements (
    time TIMESTAMPTZ NOT NULL,
    message_id UUID NOT NULL,
    worker_uuid UUID NOT NULL,
    device_id TEXT NOT NULL,
    source TEXT NOT NULL,
    o2 DOUBLE PRECISION,
    co DOUBLE PRECISION,
    h2s DOUBLE PRECISION,
    lel DOUBLE PRECISION,
    co2 DOUBLE PRECISION,
    no2 DOUBLE PRECISION,
    gas_temperature DOUBLE PRECISION,
    ambient_temperature DOUBLE PRECISION,
    heart_rate DOUBLE PRECISION,
    alarm_level TEXT NOT NULL CHECK (
        alarm_level IN ('SAFE', 'WARNING', 'DANGER', 'SENSOR_FAULT')
    ),
    payload JSONB NOT NULL,
    PRIMARY KEY (time, message_id)
);

SELECT create_hypertable('gas_measurements', by_range('time'), if_not_exists => TRUE);
CREATE INDEX IF NOT EXISTS gas_worker_time ON gas_measurements (worker_uuid, time DESC);
