CREATE SCHEMA IF NOT EXISTS minesafe_api;
SET LOCAL search_path TO minesafe_api, public;

CREATE TABLE IF NOT EXISTS entities (
    kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (kind,id)
);
CREATE INDEX IF NOT EXISTS api_alerts_open_device ON entities ((body::jsonb #>> '{deviceId}'))
    WHERE kind='alerts' AND body::jsonb #>> '{status}' <> 'Resuelta';
CREATE INDEX IF NOT EXISTS api_alerts_open_worker ON entities ((body::jsonb #>> '{workerId}'))
    WHERE kind='alerts' AND body::jsonb #>> '{status}' <> 'Resuelta';
CREATE TABLE IF NOT EXISTS device_ids (
    external_id TEXT PRIMARY KEY, legacy_id UUID UNIQUE NOT NULL
);
CREATE TABLE IF NOT EXISTS alert_ids (
    external_id TEXT PRIMARY KEY, alert_id UUID UNIQUE NOT NULL
);
CREATE INDEX IF NOT EXISTS workers_assigned_device_idx ON public.workers (device_id) WHERE device_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS telemetry (
    message_id TEXT PRIMARY KEY, device_id TEXT NOT NULL, event_time DOUBLE PRECISION NOT NULL,
    received_at DOUBLE PRECISION NOT NULL, fingerprint TEXT NOT NULL, body TEXT NOT NULL,
    is_current INTEGER NOT NULL, legacy_id UUID NOT NULL, sample_time TIMESTAMPTZ NOT NULL,
    device_kind TEXT NOT NULL, projected BOOLEAN NOT NULL
);
CREATE INDEX IF NOT EXISTS api_telemetry_device_time ON telemetry (device_id,event_time DESC);
CREATE INDEX IF NOT EXISTS api_telemetry_time ON telemetry (event_time DESC);
CREATE INDEX IF NOT EXISTS api_telemetry_sample_time ON telemetry (sample_time DESC);
CREATE INDEX IF NOT EXISTS api_telemetry_legacy ON telemetry (legacy_id,sample_time,device_kind) WHERE projected;
CREATE TABLE IF NOT EXISTS events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rejected (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, received_at DOUBLE PRECISION NOT NULL,
    topic TEXT NOT NULL, reason TEXT NOT NULL, payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS predictions (
    device_id TEXT NOT NULL, origin DOUBLE PRECISION NOT NULL, model_version TEXT NOT NULL,
    body TEXT NOT NULL, horizon INTEGER NOT NULL, PRIMARY KEY (device_id,origin,model_version,horizon)
);
CREATE TABLE IF NOT EXISTS ml_reports (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, device_id TEXT NOT NULL, report_key TEXT NOT NULL,
    opened_at BIGINT NOT NULL, closed_at BIGINT, body TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS ml_reports_active ON ml_reports(device_id,report_key) WHERE closed_at IS NULL;
CREATE TABLE IF NOT EXISTS sqlite_import (
    table_name TEXT NOT NULL, source_key TEXT NOT NULL, PRIMARY KEY (table_name,source_key)
);
CREATE TABLE IF NOT EXISTS sync_outbox (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, event_id TEXT UNIQUE NOT NULL,
    kind TEXT NOT NULL, queued_at DOUBLE PRECISION NOT NULL, body TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_received (event_id TEXT PRIMARY KEY);

-- Las filas históricas anteriores a la API no tienen calidad, procedencia ni
-- reloj de recepción registrados. Solo se recuperan los valores disponibles.
CREATE OR REPLACE FUNCTION minesafe_api.legacy_measurement(value DOUBLE PRECISION, unit TEXT)
RETURNS JSONB LANGUAGE SQL IMMUTABLE STRICT AS $$
    SELECT CASE WHEN value > '-Infinity'::float8 AND value < 'Infinity'::float8
        THEN jsonb_build_object('value', value, 'unit', unit, 'quality', 'valid')
        ELSE jsonb_build_object('value', NULL, 'unit', unit, 'quality', 'invalid')
    END
$$;

CREATE OR REPLACE VIEW minesafe_api.legacy_samples AS
    SELECT time, w.device_id AS legacy_id, w.worker_id::text AS worker_id, zone, 'wearable'::text AS kind,
        jsonb_strip_nulls(jsonb_build_object(
            'co', legacy_measurement(gas_co,'ppm'), 'h2s', legacy_measurement(gas_h2s,'ppm'),
            'o2', legacy_measurement(gas_o2,'%vol'), 'ambient_temperature', legacy_measurement(temperature,'Cel'),
            'heart_rate', legacy_measurement(heart_rate,'bpm'), 'battery', legacy_measurement(battery,'%')
        )) AS measurements, to_jsonb(w) AS raw
    FROM public.wearable_telemetry w
    WHERE NOT EXISTS (SELECT 1 FROM minesafe_api.telemetry t WHERE t.projected AND t.device_kind='wearable'
                      AND t.legacy_id=w.device_id AND t.sample_time=w.time)
    UNION ALL
    SELECT time, s.sensor_id, NULL, zone, 'fixed',
        jsonb_strip_nulls(jsonb_build_object(
            'co', legacy_measurement(gas_co,'ppm'), 'h2s', legacy_measurement(gas_h2s,'ppm'),
            'o2', legacy_measurement(o2_level,'%vol'), 'ch4', legacy_measurement(gas_ch4,'%vol'),
            'ambient_temperature', legacy_measurement(temperature,'Cel'), 'humidity', legacy_measurement(humidity,'%RH'),
            'pm25', legacy_measurement(pm25,'µg/m³'), 'noise', legacy_measurement(noise,'dB')
        )), to_jsonb(s)
    FROM public.sensor_telemetry s
    WHERE NOT EXISTS (SELECT 1 FROM minesafe_api.telemetry t WHERE t.projected AND t.device_kind='fixed'
                      AND t.legacy_id=s.sensor_id AND t.sample_time=s.time);

CREATE OR REPLACE VIEW minesafe_api.telemetry_history AS
    SELECT message_id, device_id, event_time, received_at, body, sample_time FROM minesafe_api.telemetry
    UNION ALL
    SELECT md5(s.kind || ':' || s.legacy_id || ':' || s.time::text || ':' || s.raw::text),
        COALESCE(d.external_id,s.legacy_id::text), extract(epoch FROM s.time)::float8, NULL::float8,
        jsonb_build_object(
            'device_id', COALESCE(d.external_id,s.legacy_id::text), 'worker_id', s.worker_id, 'kind', s.kind,
            'zone', s.zone, 'source', 'LEGACY', 'acquired_at', extract(epoch FROM s.time)::float8,
            'received_at', NULL, 'time_quality', 'device_synced', 'measurements', s.measurements,
            'raw', s.raw, 'topic', NULL,
            'position', CASE WHEN (s.raw->>'latitude')::float8 BETWEEN -90 AND 90
                AND (s.raw->>'longitude')::float8 BETWEEN -180 AND 180
                THEN jsonb_build_object('latitude',s.raw->'latitude','longitude',s.raw->'longitude') END
        )::text, s.time
    FROM minesafe_api.legacy_samples s LEFT JOIN minesafe_api.device_ids d USING (legacy_id);
