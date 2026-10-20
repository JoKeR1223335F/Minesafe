# minesafe-images

Dockerfiles para minesafe-sim, minesafe-engine y minesafe-ai (sin modificarlos).

| Modulo | Imagen local | Repositorio ECR |
|---|---|---|
| sim | minesafe/shp-sim | minesafe/shp-sim |
| engine | minesafe/shp-data | minesafe/shp-data |
| ai | minesafe/shp-ai | minesafe/shp-ai |

Construir: ./scripts/build.sh <modulo> <etiqueta>
Subir:     ./scripts/push.sh  <modulo> <etiqueta>
Las etiquetas en ECR son inmutables: usa una nueva en cada subida (v0.1.0, v0.1.1...).
