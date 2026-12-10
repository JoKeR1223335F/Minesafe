# MineSafe Cloud: requisitos y arranque reproducible

El perfil `demo` ejecuta MQTT, Edge, TimescaleDB, Angular y analítica en un anfitrión sin Proteus ni cuenta cloud. Otros dispositivos acceden al tablero con su navegador.

## Requisitos

| Uso | Requisitos |
|---|---|
| Consultar desde PC, tableta o móvil | Navegador actual con JavaScript, SVG y Server-Sent Events; ruta de red al anfitrión. Con HTTPS, el navegador debe confiar en su certificado. No necesita Docker, Python ni Proteus. |
| Levantar el laboratorio | Repositorio completo; Docker Engine y Compose v2 en Linux, o Docker Desktop en Windows/WSL 2 o macOS; acceso a los registros de imágenes y npm para la primera compilación. Verificado con contenedores Linux x86-64. En ARM, usar imágenes/dependencias compatibles o emulación x86-64 en Docker. |
| Recursos del anfitrión | Para el laboratorio, prever 4 vCPU, 8 GB de RAM y 10 GB libres. Puerto web predeterminado `14211`, MQTT `11885` solo en loopback. PostgreSQL y FastAPI no se publican directamente. |
| Circuito Proteus VSM | Windows, Proteus 8 Professional con VSM y AVR, Python 3.12 para el puente de sensores fijos y [dependencias del banco](../Proteus/Practico/Detector-Gases-MQTT/requirements.txt). El circuito se ejecuta en el anfitrión Windows y su tablero se puede consultar desde otro equipo autorizado. |
| Azure AKS | Suscripción, permisos, cuota, Azure CLI, Helm y `kubectl`; ruta privada, DNS y CA de confianza. Ver [despliegue en Azure](../minesafe-infra/k8s/azure/DESPLIEGUE.md). |

## Arranque del laboratorio

Desde la raíz del repositorio:

```text
docker compose -f minesafe-infra/compose.yaml --profile demo up -d --build
docker compose -f minesafe-infra/compose.yaml --profile demo ps
```

Abrir [MineSafe](http://127.0.0.1:14211/inicio). El primer arranque construye las imágenes, genera datos de entrenamiento, entrena el modelo de laboratorio y lo guarda en un volumen. Consultar `docker compose -f minesafe-infra/compose.yaml logs -f train` si la primera ejecución sigue entrenando. Los siguientes arranques reutilizan la base y el modelo.

El perfil `demo` publica 24 portátiles y tres sensores fijos con datos sintéticos. Los fijos reciben un histórico inicial de 32 minutos cerrados. Los casos incluyen CO alto en `450-B` y O₂ bajo en `450-C`.

### Prueba de aceptación

1. En **Inicio**, elegir una zona operativa o un dispositivo con zona registrada. Un punto en el mapa no asigna automáticamente una zona.
2. Abrir **Ambiente**, **Historial y captura** o **Reportes de IA por zona**. Las consultas deben conservar la zona seleccionada.
3. En **Historial**, aplicar un rango y elegir **Capturar estado**. El documento conserva la última lectura disponible de cada dispositivo y eventos recientes. Una foto PNG, JPEG o WebP de hasta 5 MB puede incorporarse al documento; no se envía al servidor. El HTML funciona sin conexión y puede guardarse como PDF con la opción **Imprimir** del navegador.
4. En **Reportes de IA**, elegir `450-B` o `450-C`. Después de que se ejecute la evaluación automática, consultar los cruces del umbral y los resultados de boosting, GPR, K-means e Isolation Forest. Una evaluación sin hallazgos puede descargarse aunque no haya un reporte de situación.

En [Reportes de IA de `450-A`](http://127.0.0.1:14211/reportes-ia?zone=450-A), el perfil `demo` alterna cada dos minutos la condición de `DEMO-FIJO-001`. La sección **K-means** compara las últimas 12 evaluaciones del mismo sensor, zona y versión del modelo. Muestra el cambio de grupo con los gases antes y después, o el acercamiento y alejamiento del centro dentro del mismo perfil. Los saltos de tiempo se marcan como discontinuidades. Los números de grupo identifican perfiles del modelo.

Con Python 3 y los tres sensores listos, se puede verificar la continuidad durante 3,5 minutos:

```text
python minesafe-infra/validar_continuidad.py --minutes 3.5 --require-change DEMO-FIJO-001
```

La verificación comprueba que avance la recepción MQTT y la evaluación por sensor, que no aparezcan rechazos y que se registre un cambio de grupo. Para el banco Proteus, usar su URL local y `--fixed-prefix PROTEUS-FIJO-`; no exigir un cambio de grupo si el escenario del circuito permanece estable.

**Resultado del 10 de diciembre de 2026:** en ensayos de 4 min 30 s por fuente, Proteus VSM registró 497 lecturas y seis evaluaciones consecutivas por fijo; la demo registró 486 lecturas y cinco evaluaciones consecutivas por fijo. Ambas fuentes pasaron sin rechazos nuevos. En la demo se observó `1 → 0 → 1` y la tabla avanzó en el navegador sin recargar.

Para detener y conservar los datos:

```text
docker compose -f minesafe-infra/compose.yaml --profile demo down
```

### Abrir desde otro dispositivo

El perfil inicial está en loopback. Para usarlo por una red privada, configurar las variables del anfitrión con su dirección real. Por ejemplo:

```dotenv
MINESAFE_WEB_BIND=192.168.1.20
MINESAFE_WEB_PORT=14211
MINESAFE_WEB_ORIGINS=http://192.168.1.20:14211
MINESAFE_REQUIRE_AUTH=true
```

Arrancar con `docker compose --env-file <archivo.env> -f minesafe-infra/compose.yaml --profile demo up -d --build` y crear la cuenta inicial con `docker compose -f minesafe-infra/compose.yaml exec edge python -m minesafe_api.manage_accounts administrador --role Administrador`. Desde otro dispositivo de la red, abrir `http://192.168.1.20:14211`. Permitir ese puerto en el firewall de la red privada. Para acceso corporativo remoto conectar por VPN o red autorizada a la entrada HTTPS privada de AKS.

### Usar Proteus en lugar de la fuente portátil

Levantar Compose sin `--profile demo` y seguir la [guía de la flota Proteus VSM](../Proteus/Practico/Detector-Gases-MQTT/README.md#flota-emitida-por-el-circuito-proteus-vsm). Compilar la copia para `--mqtt-port 11885`, iniciar el puente con ese puerto y abrir la copia en Proteus. El puente fecha los 32 minutos sintéticos emitidos por el circuito y distingue ese histórico de los mensajes siguientes.
