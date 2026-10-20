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


## Para subir tu imagen a ECR  

El recorrido de una imagen
Subir: push.sh sube la imagen a ECR con un nombre completo, por ejemplo <cuenta>.dkr.ecr.us-east-1.amazonaws.com/minesafe/shp-data:v0.1.0.
Declarar: en un manifiesto de Kubernetes (un Deployment) escribes esa misma ruta en el campo image:.
Aplicar: con kubectl apply -f le entregas el manifiesto al cluster.
Descargar y correr: Kubernetes elige un nodo, el nodo baja la imagen de ECR con el permiso de lectura que ya le dio 40-eks, y arranca el pod. Si el pod muere, lo vuelve a levantar solo.
