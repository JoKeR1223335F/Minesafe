-- MineSafe Cloud - Revisión de datos guardados en TimescaleDB
-- Uso:  docker exec -i minesafe-db psql -U minesafe -d minesafe < db/checks.sql
SET timezone = 'America/Lima';
\pset null '(null)'

\echo
\echo '=== 1. VOLUMEN Y RANGO DE TIEMPO POR TABLA ==='
SELECT 'wearable_telemetry' AS tabla, count(*) AS filas, min(time) AS primera, max(time) AS ultima
FROM wearable_telemetry
UNION ALL
SELECT 'sensor_telemetry', count(*), min(time), max(time) FROM sensor_telemetry
UNION ALL
SELECT 'alerts', count(*), min(time), max(time) FROM alerts;

\echo
\echo '=== 2. ¿SIGUEN LLEGANDO DATOS? (retraso de la última fila y tasa del último minuto) ==='
SELECT 'wearable' AS origen,
       now() - max(time) AS retraso,
       count(*) FILTER (WHERE time > now() - interval '1 minute') AS filas_ultimo_min,
       round(count(*) FILTER (WHERE time > now() - interval '1 minute') / 60.0, 1) AS filas_por_seg
FROM wearable_telemetry
UNION ALL
SELECT 'sensor', now() - max(time),
       count(*) FILTER (WHERE time > now() - interval '1 minute'),
       round(count(*) FILTER (WHERE time > now() - interval '1 minute') / 60.0, 1)
FROM sensor_telemetry;

\echo
\echo '=== 3. DISPOSITIVOS DISTINTOS ==='
SELECT (SELECT count(DISTINCT device_id) FROM wearable_telemetry) AS wearables,
       (SELECT count(DISTINCT worker_id) FROM wearable_telemetry) AS trabajadores,
       (SELECT count(DISTINCT sensor_id) FROM sensor_telemetry)   AS sensores;

\echo
\echo '=== 4. ÚLTIMAS 5 LECTURAS DE WEARABLES ==='
SELECT time, left(device_id::text, 8) AS device, zone, battery, gas_co, gas_h2s, gas_o2, heart_rate, status
FROM wearable_telemetry ORDER BY time DESC LIMIT 5;

\echo
\echo '=== 5. DISTRIBUCIÓN POR ZONA (wearables) ==='
SELECT zone, count(*) AS filas, count(DISTINCT device_id) AS dispositivos,
       round(avg(gas_co)::numeric, 2) AS co_prom, max(gas_co) AS co_max,
       round(avg(gas_o2)::numeric, 2) AS o2_prom, min(gas_o2) AS o2_min
FROM wearable_telemetry GROUP BY zone ORDER BY zone;

\echo
\echo '=== 6. EVOLUCIÓN POR MINUTO (últimos 10 minutos) ==='
SELECT time_bucket('1 minute', time) AS minuto, count(*) AS filas,
       round(avg(gas_co)::numeric, 2) AS co_prom, max(gas_co) AS co_max,
       max(gas_h2s) AS h2s_max, min(gas_o2) AS o2_min
FROM wearable_telemetry GROUP BY minuto ORDER BY minuto DESC LIMIT 10;

\echo
\echo '=== 7. CALIDAD DE DATOS (todos los valores deben ser 0) ==='
SELECT count(*) FILTER (WHERE gas_co < 0 OR gas_h2s < 0)                 AS gases_negativos,
       count(*) FILTER (WHERE gas_o2 NOT BETWEEN 0 AND 25)               AS o2_fuera_rango,
       count(*) FILTER (WHERE battery NOT BETWEEN 0 AND 100)             AS bateria_fuera_rango,
       count(*) FILTER (WHERE latitude IS NULL OR longitude IS NULL)     AS sin_gps,
       count(*) FILTER (WHERE zone IS NULL)                              AS sin_zona,
       count(*) FILTER (WHERE time > now() + interval '1 minute')        AS timestamp_futuro
FROM wearable_telemetry;

\echo
\echo '=== 8. FILAS DUPLICADAS (debe salir vacío) ==='
SELECT device_id, time, count(*) AS veces
FROM wearable_telemetry GROUP BY device_id, time HAVING count(*) > 1 LIMIT 5;

\echo
\echo '=== 9. DISPOSITIVOS SIN REPORTAR HACE MÁS DE 1 MINUTO ==='
SELECT left(device_id::text, 8) AS device, max(time) AS ultimo_dato, now() - max(time) AS sin_reportar
FROM wearable_telemetry GROUP BY device_id
HAVING max(time) < now() - interval '1 minute'
ORDER BY ultimo_dato LIMIT 10;

\echo
\echo '=== 10. ALERTAS: RESUMEN POR TIPO, SEVERIDAD Y ESTADO ==='
SELECT type, severity, status, count(*) AS cantidad
FROM alerts GROUP BY type, severity, status ORDER BY type, severity, status;

\echo
\echo '=== 11. ALERTAS POR ZONA ==='
SELECT zone, type, count(*) AS cantidad
FROM alerts GROUP BY zone, type ORDER BY zone, cantidad DESC;

\echo
\echo '=== 12. ÚLTIMAS 10 ALERTAS ==='
SELECT time, type, severity, status, zone, value, threshold, resolved_at,
       left(coalesce(worker_id, sensor_id)::text, 8) AS origen
FROM alerts ORDER BY time DESC LIMIT 10;

\echo
\echo '=== 13. DURACIÓN DE ALERTAS RESUELTAS (segundos) ==='
SELECT type, count(*) AS resueltas,
       round(avg(EXTRACT(EPOCH FROM (resolved_at - time)))::numeric, 1) AS prom_seg,
       round(max(EXTRACT(EPOCH FROM (resolved_at - time)))::numeric, 1) AS max_seg
FROM alerts WHERE status = 'resolved' GROUP BY type ORDER BY type;

\echo
\echo '=== 14. ALERTAS ACTIVAS CON MÁS DE 5 MINUTOS (posibles alertas "colgadas") ==='
SELECT alert_id, time, type, severity, zone, now() - time AS antiguedad
FROM alerts WHERE status = 'active' AND time < now() - interval '5 minutes'
ORDER BY time LIMIT 10;

\echo
\echo '=== 15. COHERENCIA: LECTURAS SOBRE EL UMBRAL vs ALERTAS DE CO (wearables) ==='
SELECT 'lecturas con CO >= 25 ppm' AS dato, count(*) AS cantidad
FROM wearable_telemetry WHERE gas_co >= 25
UNION ALL
SELECT 'alertas gas_co de wearables', count(*)
FROM alerts WHERE type = 'gas_co' AND worker_id IS NOT NULL;

\echo
\echo '=== 16. TRABAJADORES CON MAYOR EXPOSICIÓN A CO ==='
SELECT left(worker_id::text, 8) AS trabajador, max(gas_co) AS co_max,
       count(*) FILTER (WHERE gas_co >= 25) AS lecturas_sobre_umbral
FROM wearable_telemetry GROUP BY worker_id ORDER BY co_max DESC LIMIT 5;

\echo
\echo '=== 17. TIMESCALEDB: HYPERTABLES, TAMAÑO Y COMPRESIÓN ==='
SELECT hypertable_name, num_chunks, compression_enabled,
       pg_size_pretty(hypertable_size(format('%I', hypertable_name)::regclass)) AS tamano
FROM timescaledb_information.hypertables ORDER BY hypertable_name;

\echo
\echo '=== 18. TIMESCALEDB: ÚLTIMOS CHUNKS ==='
SELECT hypertable_name, chunk_name, range_start, range_end, is_compressed
FROM timescaledb_information.chunks ORDER BY range_start DESC LIMIT 6;

\echo
\echo '=== 19. TIMESCALEDB: POLÍTICAS (compresión 7 días, retención 12 meses) ==='
SELECT job_id, application_name, hypertable_name, schedule_interval
FROM timescaledb_information.jobs
WHERE application_name ILIKE '%compression%' OR application_name ILIKE '%retention%'
ORDER BY hypertable_name, application_name;
