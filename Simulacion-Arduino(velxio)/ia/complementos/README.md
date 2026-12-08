# Conectar Velxio -> contenedor MQTT

1. Levantar el broker:      docker compose up -d
2. Conectar Velxio a la red (nombre de su contenedor, ej. "velxio"):
                            docker network connect minesafe-net velxio
3. Importar `minesafe-wearable-fixed.vlx` en Velxio, compilar y ejecutar.
4. Ver mensajes:            docker logs -f minesafe-subscriber
   o manualmente:           docker exec -it mosquitto mosquitto_sub -t "shp/mina/wearable/#" -v

Si el ESP32 no resuelve "mosquitto", en el sketch cambia MQTT_HOST por la IP del broker:
   docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' mosquitto
Si Velxio corre fuera de docker, usa la IP de tu maquina y el puerto publicado 1883.

Prueba rapida del broker (sin ESP32):
   docker exec mosquitto mosquitto_pub -t shp/mina/wearable/test -m '{"ok":1}'
