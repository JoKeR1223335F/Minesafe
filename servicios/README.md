## Servicios MineSafe Cloud

Para el piloto integrado: iniciar **TimescaleDB** de `minesafe-engine`, un broker MQTT
local, `minesafe-backend` y el frontend Angular. Las fuentes de prueba son Proteus
o `minesafe-sim`. `minesafe-ai` y el consumidor MQTT original se conservan como
servicios de referencia; para evitar escrituras duplicadas, no iniciar dos
consumidores propietarios de la misma serie.

[Arranque](../README.md) · [Alineamiento y pruebas](../comun/09_alineamiento_propuesta.md)
