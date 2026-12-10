# Preguntas altas — MineSafe Cloud

**Severidad:** alta. Son decisiones que un docente de Servicios Cloud pedirá justificar: arquitectura, MQTT, contratos, AKS, datos, modelos, seguridad, escalabilidad y operación.

**Uso:** la respuesta debe explicar **por qué** se eligió esa tecnología y **qué se sacrificó**, no solo describirla.

**Total:** 50 preguntas (A01–A50).

---

## A01. ¿Por qué Azure y no AWS, si el curso y el presupuesto mencionan EKS?

**Por qué es probable:** el expediente presenta ambas rutas y el jurado querrá saber si la elección fue técnica o circunstancial.

**Evidencia:** Word §13.1, §15.2 y tabla 46; `minesafe-infra/k8s/README.md`; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** ambas rutas usan el mismo Helm y son válidas. Se eligió **Azure for Students / AKS** por disponibilidad de suscripción, región Brasil Sur, clúster privado y facilidad de aprovisionamiento con la CLI; AWS/EKS quedó como alternativa Helm **no aprovisionada**. No hay failover automático entre nubes ni una comparación de costos de producción. La decisión es de piloto, no una conclusión de que Azure sea siempre mejor.

**Repregunta:** “¿Si AWS fuera más barato, migrarían?” — El chart es portable, pero habría que revalidar red, almacenamiento, identidad, DNS y base. La nube se elige con cotización y conectividad, no por el logo.

---

## A02. ¿Por qué AKS Free y un solo nodo? ¿No es eso un juguete?

**Por qué es probable:** el tamaño del piloto invita a cuestionar su valor.

**Evidencia:** Word §15.2–§15.4; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** AKS Free evita el costo del plano de control y permite probar el camino real —identidad, CNI, ingress, PVC, DNS/TLS— con un nodo `Standard_D4s_v4`. Es suficiente para verificar funcionamiento y seguridad básica, no para HA ni carga. El diseño multi-pool de siete nodos y la base con standby son otro escalón, con otro costo y otras pruebas. Llamarlo “piloto de un nodo” es más honesto que llamarlo “producción”.

**Repregunta:** “¿Qué se aprende con un nodo?” — Se aprende el recorrido de despliegue y los controles; no se aprende tolerancia a fallo de nodo. Esa es exactamente la brecha declarada.

---

## A03. Explique el recorrido de un dato desde el sensor hasta Angular.

**Por qué es probable:** es la pregunta base de arquitectura y permite detectar si se entiende el flujo completo.

**Evidencia:** Word §9.3, §13.13 y tabla 41; `comun/04_comunicacion.md`.

**Respuesta sugerida:** el sensor/gateway publica MQTT en la LAN; el Edge valida identidad, unidades, calidad y tiempo, persiste, evalúa reglas y actualiza Angular por SSE/WS. En la misma transacción escribe la cola de réplica. Cuando hay WAN, un lote HTTPS va a `/api/sync`, Traefik lo enruta al receptor, este lo persiste de forma idempotente en TimescaleDB y el dashboard/analítica lo consultan. El camino de emergencia termina en el Edge; el camino cloud es asíncrono.

**Repregunta:** “¿Dónde se confirma la entrega?” — En el receptor, después de persistir el lote; el ACK de MQTT o el 200 de Traefik no equivalen a commit en la base. Esa distinción está en `04_comunicacion.md`.

---

## A04. ¿Por qué MQTT y no HTTP o CoAP para los sensores?

**Por qué es probable:** es una elección de protocolo IoT que el jurado puede cuestionar.

**Evidencia:** `comun/04_comunicacion.md`; Word §9.3 y §13.14.

**Respuesta sugerida:** MQTT ofrece **pub/sub ligero**, QoS, Last Will, estado retained y un broker local que desacopla productores y consumidores; encaja con muchos dispositivos y con la operación intermitente de la mina. HTTP se usa para la réplica por lotes y para la API; CoAP no se adoptó porque el ecosistema y el broker local ya estaban probados. MQTT no llega hasta la nube: el Edge es la frontera.

**Repregunta:** “¿MQTT garantiza que el dato llegue a la base?” — No. QoS 1 garantiza el intercambio con el broker según el nivel, no el commit en TimescaleDB; para eso están la persistencia, la cola y la idempotencia.

---

## A05. QoS 1: ¿garantiza entrega al dashboard?

**Por qué es probable:** es el malentendido más común de MQTT.

**Evidencia:** `comun/04_comunicacion.md`, líneas 108–124; Word §9.3.

**Respuesta sugerida:** no. QoS 1 garantiza que el mensaje se entrega **al broker** al menos una vez y puede duplicarse; no garantiza que el Edge lo persista ni que el dashboard lo muestre. Si el productor publica QoS 0, suscribirse con QoS 1 no eleva el origen. La cadena completa exige consumidor idempotente, commit local y ACK después de persistir. Para telemetría se propone QoS 1 con `retain=false`; el estado usa retained con Last Will.

**Repregunta:** “¿QoS 2 resuelve todo?” — Añade coste y no sustituye la persistencia ni la deduplicación; el problema es el commit y la identidad, no solo el número de handshakes.

---

## A06. ¿Qué contiene el contrato de telemetría y qué falta?

**Por qué es probable:** la integración es el trabajo pendiente más citado del proyecto.

**Evidencia:** `comun/04_comunicacion.md`; `comun/contratos/telemetria_v1_propuesta.schema.json`; Word §9.3.

**Respuesta sugerida:** el contrato propuesto `1.0.0-draft` incluye identidad de sitio/dispositivo, tipo, zona, gases y unidades, calidad, tiempo de origen, tiempo de recepción y `message_id`; usa `null` para ausencia y rechaza propiedades adicionales. **No** está consumido por todos los servicios: Proteus, legacy y el motor tienen topics/formatos distintos. Faltan validaciones de cronología, calibración, asignación dispositivo-trabajador y coherencia de alarmas. Es una propuesta de integración, no un contrato desplegado de extremo a extremo.

**Repregunta:** “¿Por qué no se puso el worker_id en el topic?” — Porque la asignación puede cambiar; el topic debe identificar al dispositivo y la relación con el trabajador debe resolverse con vigencia temporal, no con un nombre estático.

---

## A07. ¿Cómo se deduplican los reenvíos y se evita retroceder el estado?

**Por qué es probable:** una cola que reintenta sin idempotencia duplica lecturas o revive estados viejos.

**Evidencia:** `comun/04_comunicacion.md`, líneas 194–203; Word §9.3 y §12.7.

**Respuesta sugerida:** se conserva `message_id` y timestamp al reintentar; el receptor es idempotente y confirma después de persistir. La clave `(time, message_id)` deduplica dentro de la partición de Timescale, pero para unicidad global hace falta un registro compatible con el particionado. También se evita actualizar el estado vigente con una muestra antigua: la edad y la secuencia mandan. Un reenvío no debe convertirse en una lectura nueva ni en una alerta nueva.

**Repregunta:** “¿Basta con `INSERT ... ON CONFLICT`?” — Solo si la clave cubre el caso y la partición; no corrige un `message_id` regenerado en cada reintento. La identidad debe ser estable desde el origen.

---

## A08. ¿Por qué el Edge escribe y la nube no reevalúa las alarmas?

**Por qué es probable:** parece duplicar lógica; el jurado puede preguntar por qué no se centraliza.

**Evidencia:** Word §9.3, §12.11 y §13.13; `comun/01_diagnostico.md`.

**Respuesta sugerida:** porque la alarma es una decisión local y el Edge es el único que ve el dato a tiempo. Si la nube reevaluara, una WAN caída retrasaría la alerta y dos evaluadores podrían discrepar. El receptor persiste y la analítica calcula resultados, pero **no reemplaza** la regla de seguridad. La vista cloud es de consulta; los comandos operativos se rechazan con 403 y remiten a la instancia local.

**Repregunta:** “¿Y si el Edge está mal configurado?” — Se versionan reglas y se prueban fronteras; la nube puede auditar y comparar, pero no debe convertirse en el camino crítico. Esa separación es deliberada.

---

## A09. ¿Cómo entra el tráfico a AKS sin exponer la base ni MQTT?

**Por qué es probable:** es la prueba de que “privado” no es solo una palabra.

**Evidencia:** Word §7.14 y §15.8; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** el clúster tiene API privada y nodos en VNet; Traefik escucha en un **balanceador interno** `10.224.0.6`, con DNS privado y TLS. El usuario autorizado entra por VPN/peering; el Edge envía `/api/sync` por HTTPS. PostgreSQL, MQTT y la API de Kubernetes no se publican a Internet. Las rutas se limitan con NSG y la base queda en su subred. El acceso externo temporal del piloto se retiró.

**Repregunta:** “¿El balanceador interno impide todo acceso?” — No; define el camino. Quien esté en la VNet o en una red autorizada puede llegar. La autorización de aplicación y el 403 de comandos son otra capa.

---

## A10. ¿Cómo distingue Traefik `/`, `/api` y `/api/sync`?

**Por qué es probable:** un enrutamiento mal puesto puede mandar la réplica al dashboard o romper el login.

**Evidencia:** Word §7.14 y §15.8; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** Traefik termina TLS y aplica rutas por prefijo/precedencia: `/api/sync` va al **receptor** con prioridad exacta, `/api` al dashboard/API y `/` a Angular. Cada destino es un Service interno; web escucha en 8080 y las APIs en 8000. La réplica usa una clave propia y el tablero otra sesión/rol. Así el mismo host privado sirve a usuarios y sincronización sin mezclar permisos.

**Repregunta:** “¿Por qué no un subdominio para sync?” — Es una alternativa válida; se eligió el path para simplificar DNS/TLS del piloto. En producción conviene separar hosts o al menos políticas por ruta.

---

## A11. ¿Cómo se gestionan secretos y RBAC de Kubernetes?

**Por qué es probable:** “Entra” y “Secrets” suenan bien, pero el jurado preguntará por la separación real.

**Evidencia:** Word §13.7 y §15.9; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** **Entra + Azure RBAC** administra Kubernetes; la cuenta de aplicación MineSafe es independiente y tiene roles Administrador/Supervisor/Trabajador. El receptor y la base usan Secrets distintos; la cookie es `Secure`; la réplica exige clave y el cloud rechaza comandos operativos. Se separa identidad de plataforma de identidad de aplicación; no confundir estos permisos con las cuentas y roles de aplicación de M50. Faltan rotación automatizada, integración con Key Vault y auditoría de accesos de campo.

**Repregunta:** “¿Un admin de Kubernetes puede leer la base?” — Con los permisos del piloto, potencialmente sí; la separación de roles de aplicación no equivale a cifrado o aislamiento total. Esa brecha debe cerrarse con políticas y mínimo privilegio.

---

## A12. ¿Por qué el balanceador es interno y no público?

**Por qué es probable:** la elección afecta disponibilidad, seguridad y costo.

**Evidencia:** Word §7.14, §13.6 y §15.8.

**Respuesta sugerida:** porque los usuarios son supervisores en red corporativa/VPN y el Edge, no ciudadanos en Internet. Un balanceador interno reduce la superficie, evita exponer el tablero y permite que DNS/TLS sean privados. El costo es que no se puede demostrar desde cualquier red; hay que estar en la VNet o conectado por VPN. Para el piloto se usó un acceso temporal y se retiró.

**Repregunta:** “¿Cómo lo prueba un jurado externo?” — Con evidencia grabada, `helm test` y la guía; o dando acceso controlado a la VNet. La privacidad tiene un costo de reproducibilidad, y hay que declararlo.

---

## A13. ¿Por qué TimescaleDB y no una base relacional pura o una TSDB especializada?

**Por qué es probable:** es la decisión de datos principal.

**Evidencia:** Word §8 y §13.5; `comun/09_alineamiento_propuesta.md`; `servicios/minesafe-engine/db/init.sql`.

**Respuesta sugerida:** porque el proyecto necesita **SQL relacional** para trabajadores, dispositivos, alertas e incidentes y **series temporales** para telemetría. TimescaleDB es PostgreSQL con extensiones de particionado, compresión y agregados; permite consultas temporales y joins sin introducir otro motor. Una TSDB especializada podría ser más eficiente a gran escala, pero añadiría operación y otra consistencia. La compatibilidad con un servicio administrado debe verificarse: Flexible Server no reemplaza el esquema sin probar extensión y permisos.

**Repregunta:** “¿No se satura con 4 TB/año?” — Es una preocupación válida; el diseño propone retención Hot/Cool, compresión y archivo, pero no está medido. El piloto usa 32 GiB, no una base de producción.

---

## A14. ¿Qué retención y compresión se proponen y qué está probado?

**Por qué es probable:** almacenar todo para siempre es caro; borrar de más rompe auditoría.

**Evidencia:** Word §13.9; `comun/09_alineamiento_propuesta.md`, línea 33; Word §17.4.

**Respuesta sugerida:** la política debe definirse **por tipo de dato**, no con un único plazo: el Word fija **12 meses Hot** para series ambientales y ubicaciones, **5 años mínimo** para alertas, **permanente** para reportes de incidentes y **3 años** para mantenimiento; los datos personales se minimizan. `comun/09_alineamiento_propuesta.md` detecta además que la propuesta original habla de Hot 0–90 días en el resumen de capacidad, mientras la política por tipo usa 12 meses; se adopta 12 como meta. El problema es de capacidad: con 11,2 GB/día, **500 GB–1 TB Hot** solo alcanza con compresión o agregados. La compresión y la purga no se validaron sobre carga real; es una política propuesta, no una configuración probada.

**Repregunta:** “¿Por qué no 90 días?” — Es una alternativa si la operación prioriza costo; la propuesta original lo menciona en capacidad, pero la política por tipo y el Word consolidado usan 12 meses. La decisión debe validarse con consultas, auditoría y costo de restore.

---

## A15. ¿Cómo se clasifican los datos y qué es personal?

**Por qué es probable:** el proyecto maneja trabajadores, posiciones y salud; la privacidad no es opcional.

**Evidencia:** Word §8.1 y tabla 38; `comun/04_comunicacion.md`; `comun/11_salud_ocupacional_y_prevencion.md`.

**Respuesta sugerida:** se separan datos de trabajadores, IoT, telemetría, ambientales, alertas, incidentes y documentos. Los identificadores de trabajador, asignaciones y posición son personales; las credenciales y sesiones **no** se replican por sync. Se aplica minimización, roles y retención. El topic propuesto no lleva el ID de trabajador porque la asignación cambia. Falta una política formal de privacidad, base legal y auditoría de accesos para campo.

**Repregunta:** “¿La posición es dato personal?” — Puede serlo, especialmente combinada con turno y salud; por eso se guarda con vigencia y finalidad, no como un historial indefinido sin control.

---

## A16. ¿Qué pasa con los datos cuando no hay WAN?

**Por qué es probable:** es el corazón del diseño híbrido.

**Evidencia:** Word §12.11 y tabla 45; `comun/04_comunicacion.md`; `comun/REQUISITOS_Y_ARRANQUE.md`.

**Respuesta sugerida:** el Edge sigue recibiendo, persistiendo, evaluando y mostrando en LAN; la cola durable guarda los eventos para la réplica. La nube queda atrasada y el dashboard debe indicar frescura. Al volver el enlace, se envían lotes, el receptor deduplica y confirma. Si el disco del Edge se pierde, o si el dato nunca llegó al Edge, no hay magia: eso no se recupera por outbox. QoS 0 y eventos perdidos en el gateway son límites explícitos. El control de crecimiento de la cola se detalla en A45.

**Repregunta:** “¿Cuánto tiempo puede estar caída la WAN?” — Depende del disco, la cola y el crecimiento; el piloto no lo midió a largo plazo. Hay que ensayar drenaje y capacidad, no solo reconexión.

---

## A17. ¿Qué segmentación de red se propone entre mina, VNet y AKS?

**Por qué es probable:** es la parte que un jurado de infraestructura revisará con más detalle.

**Evidencia:** Word §7.14 y tabla 37; `minesafe-infra/k8s/azure/DESPLIEGUE.md`.

**Respuesta sugerida:** VLAN separadas para IoT, Edge/NOC y administración; VPN site-to-site solo para las redes requeridas; VNet hub/spoke con GatewaySubnet, subred de nodos y subred de datos. AKS usa Azure CNI Overlay: pods en `10.244.0.0/16`, Services en `10.250.0.0/16` y CoreDNS `10.250.0.10`, sin solapamiento. La base queda en su subred y no se anuncia a la mina. Los CIDR son de ejemplo y se sustituyen tras revisar solapamientos.

**Repregunta:** “¿Por qué Overlay y no CNI clásico?” — Overlay reduce el consumo de IP de la VNet y es adecuado para el piloto; añade una capa de encapsulación y requiere planificar rutas. La elección debe validarse con la red del sitio.

---

## A18. ¿Cómo escala la capa web y qué no escala?

**Por qué es probable:** “Kubernetes escala solo” es un mito frecuente.

**Evidencia:** Word §11.3–§11.5; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** web/dashboard pueden replicarse y usar HPA por CPU (2–8 y 3–12 pods, objetivo 60 %, estabilización de 10 min y 1 pod/min de bajada). **No** escalan así el escritor Edge, el receptor, la analítica ni el broker: el chart los mantiene de una réplica. Para ingesta se propone particionar por sitio y un escritor por partición. Más pods web no aumentan el caudal MQTT; solo atienden más consultas.

**Repregunta:** “¿HPA por CPU es suficiente?” — No para SSE/WS ni para I/O; el Word reconoce que haría falta un adaptador de métricas. En el piloto ni siquiera se validó HPA bajo carga.

---

## A19. ¿Cómo se diseñaría la HA multi-zona y de qué depende?

**Por qué es probable:** el documento usa HA en varios niveles y el jurado puede pedir el diseño, no solo el estado del piloto.

**Evidencia:** Word §11.9, §12.4 y §13.8; `comun/09_alineamiento_propuesta.md`; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** el diseño requiere **varias zonas de disponibilidad**, pools etiquetados y `topologySpreadConstraints` para que el scheduler no concentre réplicas; la base necesita standby y PITR, no solo un PVC; el ingress debe sobrevivir a la pérdida de un nodo y el Edge necesita su propia redundancia de broker y energía. El PVC de Azure Disk queda atado a una zona, así que mover el pod no mueve el disco. Nada de eso está montado en el piloto de un nodo: es arquitectura y costo pendientes, no evidencia. La prueba de aceptación debe medir servicio útil y pérdida ante caída de pod, nodo y zona.

**Repregunta:** “¿Basta con dos réplicas?” — No si comparten nodo, disco o zona. La HA se acredita con fallos controlados y RTO/RPO medidos, no con el número de pods.

---

## A20. ¿Cómo se protege la cadena de suministro de imágenes y Helm?

**Por qué es probable:** desplegar desde ACR no es suficiente para un jurado de seguridad.

**Evidencia:** Word §15.5 y §15.9; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** las imágenes se construyen, etiquetan (`pilot-20261209`) y despliegan **por etiqueta versionada** desde ACR; Helm fija valores y Secrets separados. Eso da trazabilidad básica, no inmutabilidad. No se implementaron firma de imágenes, inventario SBOM, escaneo bloqueante ni política de admisión; son mejoras necesarias para producción. El helm chart no crea ACR, DNS ni la base administrada: son dependencias externas.

**Repregunta:** “¿Cómo sabe que la imagen no cambió?” — Por la etiqueta y el control del ACR; una etiqueta puede reescribirse, así que sin digest ni firma la integridad no está garantizada. Es una brecha a cerrar.

---

## A21. MQTT anónimo en laboratorio: ¿cómo se protege en campo?

**Por qué es probable:** el compose usa autenticación anónima para el simulador y eso no puede pasar a mina.

**Evidencia:** `comun/04_comunicacion.md`; Word §13.7; `comun/REQUISITOS_Y_ARRANQUE.md`.

**Respuesta sugerida:** el anonimato es **solo de laboratorio**. En campo se requiere TLS en 8883, ACL por dispositivo/topic, credenciales rotables y broker local segmentado; el dispositivo no debe hablar con la nube. El piloto AKS no expone MQTT. Faltan certificados por equipo, aprovisionamiento seguro y prueba de revocación; son requisitos de la instalación, no del demo.

**Repregunta:** “¿Por qué no se usó TLS en el banco?” — Para simplificar el simulador y aislar el fallo; el banco es didáctico. Trasladar esa configuración a campo sería un error de seguridad.

---

## A22. ¿Qué pruebas pasaron y qué no?

**Por qué es probable:** el jurado querrá separar “probado” de “funciona en mi máquina”.

**Evidencia:** Word §16.2–§16.12 y tabla 51; `comun/07_validacion_y_ruta.md`.

**Respuesta sugerida:** pasaron **17 pruebas backend** en el Word (18 en la última ejecución con TimescaleDB), **11 de Angular**, **28 del banco Proteus**, `helm test` en kind y AKS, login/SSE, 401/403, corte WAN y reconexión, y exportación con manifiesto. Se observaron ráfagas con cola transitoria. **No se probaron**: carga sostenida 126/315 msg/s, 50–80 clientes, HA multi-zona, restore de base, pérdida de host, cobertura RF ni calibración de campo.

**Repregunta:** “¿Entonces el sistema está aprobado?” — Está aprobado para el alcance de laboratorio/piloto; no para operación en mina. La tabla 51 distingue “aprobada en laboratorio” de “aprobada en piloto real de un nodo”.

---

## A23. ¿Qué valida exactamente `helm test` y qué no?

**Por qué es probable:** un test que pasa puede dar una falsa sensación de cobertura total.

**Evidencia:** Word §15.5 y §16.6; `minesafe-infra/k8s/chart`.

**Respuesta sugerida:** el hook `test-connectivity` comprueba `/healthz` del frontend, que `/` devuelva `<app-root>` y que `/readyz` del dashboard, receptor y analítica respondan 200; llama a los Services internos, no al Ingress. **No** prueba login, 401/403, `/api/sync`, consistencia de la cola, carga, HA, restore, latencia p95/p99 ni cobertura de sensores. Es una prueba de humo de despliegue, no una aceptación operacional.

**Repregunta:** “¿Por qué se presenta como evidencia?” — Porque acredita que el chart se instaló y que el camino principal responde; se presenta con ese alcance, no como certificación.

---

## A24. ¿Cómo se posiciona un wearable y qué precisión tiene?

**Por qué es probable:** el mapa y las zonas son vistosos, pero la posición es un dato sensible.

**Evidencia:** Word §15.12 y §18.2; `comun/12_equipos_servidores_y_recursos.md`; `comun/08_gpr_kmeans_operaciones_materiales.md`.

**Respuesta sugerida:** el sistema consume la posición que recibe; **no implementa un motor de localización**. En el piloto se usaron 24 coordenadas simuladas de Marcona y la zona se toma del registro/selector, no del pin. En campo se proponen GNSS en superficie, BLE para zona y UWB opcional donde haga falta precisión; **no se midió exactitud**. Bajo tierra GNSS no sirve y UWB/BLE requieren ingeniería y pruebas. Un pin en el mapa no certifica ubicación.

**Repregunta:** “¿Puedo usar la posición para atribuir un gas a un frente?” — Solo con posición validada, vigencia y registros de operación; hoy no hay esa calidad. La asociación mineral está explícitamente no evaluada.

---

## A25. ¿Qué pasa si se cae el broker MQTT del Edge?

**Por qué es probable:** el broker es un punto único visible y el Word no lo esconde.

**Evidencia:** Word §12.1, §12.8 y tabla 45; `comun/04_comunicacion.md`.

**Respuesta sugerida:** en el piloto hay **un broker por circuito Edge**. Si cae, los dispositivos pierden el canal de publicación; el Last Will puede marcar estado offline, pero no se garantiza el dato en vuelo. La tabla 45 estima **1–5 min** para reanudar receptor/analítica o la nube tras reconexión, pero no hay un RTO medido del broker; reiniciarlo no equivale a cero pérdida. Para campo se requiere broker redundante o buffer en gateway, además de un canal alterno de alarma. No está implementado.

**Repregunta:** “¿El SOS sigue?” — Si el SOS depende de ese broker y de la LAN, no necesariamente; si el detector tiene alarma autónoma, esa sigue. Por eso la instrumentación y el canal alterno son parte del diseño de campo.

---

## A26. ¿Cómo se construye la ventana causal de 31 minutos?

**Por qué es probable:** es la condición que hace que la IA sea defendible o una fuga temporal.

**Evidencia:** `servicios/minesafe-backend/minesafe_api/ml/inference.py`, líneas 50–82; `comun/02_machine_learning.md`.

**Respuesta sugerida:** se toman minutos **cerrados**, del mismo dispositivo y zona, sin futuro, sin duplicados y con gases finitos; se cierra la grilla sin interpolar y un minuto inválido rompe la continuidad. La ventana debe tener al menos **31 minutos** y una antigüedad no mayor a 180 s. Si cambia la zona o el dominio de la fuente, se corta el segmento. Eso evita usar el futuro y evita mezclar dispositivos, aunque no sustituye una validación de campo.

**Repregunta:** “¿Por qué 31 y no 30?” — Porque las features usan historia y retardo; el modelo necesita una ventana completa y cerrada. El número exacto debe documentarse con el conjunto de features, no como un requisito mágico.

---

## A27. ¿Por qué horizontes de 5, 10 y 15 minutos?

**Por qué es probable:** el horizonte cambia la utilidad y las métricas; no es un detalle.

**Evidencia:** Word §9.9; `models.report.json`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** 5 min suele tener mejor average precision y menos falsas alarmas, pero menos anticipación; 15 min da más margen y más recall en CO/H₂S, con más falsas alarmas y menor average precision. Se entrenan los tres para comparar y elegir según el protocolo de respuesta. En el bundle, a 15 min CO detecta 61/75 con 0,196 falsas alarmas/sensor-día; H₂S 50/54 con 0,140; O₂ 14/22 con 0,028. No se promete “15 min de aviso garantizado”: la anticipación mediana fue 8, 11,5 y 5 min.

**Repregunta:** “¿Cuál usaría en operación?” — Depende del tiempo de respuesta humana y del coste de falsa alarma; probablemente una combinación y no un solo horizonte. Es una decisión de operación, no solo de modelo.

---

## A28. ¿Cómo se elige el umbral de decisión?

**Por qué es probable:** el umbral de probabilidad no es el umbral reglamentario del gas.

**Evidencia:** `servicios/minesafe-backend/minesafe_api/ml/train.py`, líneas 147–149 y 193; `inference.py`, líneas 92–95.

**Respuesta sugerida:** se elige en **validación** maximizando F1 sobre la curva precision-recall, con límite 0,05–0,95; se usa un umbral de probabilidad distinto del umbral físico del gas. La inferencia exige **dos pasos consecutivos** (`confirm=2`) para confirmar. El umbral físico sigue disparando la regla local. Son dos capas: regla determinista y apoyo probabilístico.

**Repregunta:** “¿Por qué no usar 0,5?” — Porque con clases desbalanceadas 0,5 puede favorecer una clase y no refleja el coste de falsos negativos; el umbral se elige con datos y se revisa con operación.

---

## A29. ¿Qué es average precision y por qué no usar accuracy?

**Por qué es probable:** es la métrica que sustenta la selección de clasificadores.

**Evidencia:** `models.report.json`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** average precision resume la curva precision-recall y es útil con **eventos raros**: una accuracy alta puede lograrse prediciendo “normal” casi siempre. Para seguridad importa el recall de eventos y la precisión de las alertas. AP no cuenta toda la historia: por eso se acompaña de Brier, recall por evento, anticipación y falsas alarmas por sensor-día.

**Repregunta:** “¿AP alta garantiza buen sistema?” — No; puede ocultar mal comportamiento en los minutos previos al cruce y no mide latencia ni respuesta humana. Es una pieza, no el veredicto.

---

## A30. ¿Cómo se calibra el clasificador y por qué importa?

**Por qué es probable:** una probabilidad mal calibrada puede fijar umbrales engañosos.

**Evidencia:** `servicios/minesafe-backend/README.md`, líneas 213–219; `train.py`, líneas 135–149; `models.report.json`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** se separa una partición de **calibración** y se ajusta el mapa de probabilidades con **regresión logística sobre el logit (Platt)** en el bundle actual; no se usó isotónica en esta versión. Se evalúa con Brier y curvas de calibración. La calibración no mejora el ranking, pero hace que “0,7” se parezca más a una frecuencia observada. En el bundle, el clasificador seleccionado se calibra por separado y se reporta Brier. Sigue siendo calibración sintética, no de campo.

**Repregunta:** “¿Calibrar arregla un modelo malo?” — No; solo ajusta la probabilidad. Si las features no discriminan, la calibración no crea información.

---

## A31. ¿Qué es el Brier score y qué indica?

**Por qué es probable:** aparece en el reporte y el jurado puede pedir interpretarlo.

**Evidencia:** `models.report.json`, `selected_calibrated`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** es el error cuadrático medio entre la probabilidad predicha y el resultado binario; **más bajo es mejor**. Premia probabilidades bien calibradas y castiga la confianza excesiva. No mide recall ni anticipación por sí solo, y depende de la prevalencia. Por eso se lee junto con AP, recall por evento y falsas alarmas.

**Repregunta:** “¿Un Brier de 0,003 es excelente?” — En un problema muy desbalanceado puede ser bajo aun con fallos en eventos raros; hay que mirar las métricas por evento y por régimen. El número absoluto no basta.

---

## A32. ¿Por qué se separa el pronóstico de concentración del clasificador de cruce?

**Por qué es probable:** el jurado puede confundir el valor pronosticado con la probabilidad de que ocurra un cruce.

**Evidencia:** Word §9.9; `models.report.json`; `servicios/minesafe-backend/minesafe_api/ml/train.py`.

**Respuesta sugerida:** son **dos tareas**: el regresor estima la concentración futura (MAE) y el clasificador estima la probabilidad de cruce (average precision, recall por evento y falsas alarmas). El pipeline usa `HistGradientBoostingRegressor` y compara boosting, regresión logística y Random Forest como clasificadores; el ganador se elige por validación. Un buen pronóstico numérico no garantiza una buena alarma: el umbral y la confirmación en dos pasos son parte del clasificador. Boosting es una familia, no un único modelo.

**Repregunta:** “¿No basta con pronosticar el valor y compararlo con el umbral?” — Es una alternativa, pero el clasificador aprende el cruce con features y desbalance propios; además, el pronóstico tiene error. Se comparan y se reportan ambos.

---

## A33. ¿Cómo se compara el modelo con persistencia y por qué es una línea base exigente?

**Por qué es probable:** un modelo complejo que no supera “no cambia nada” no aporta.

**Evidencia:** `models.report.json`; `comun/08_gpr_kmeans_operaciones_materiales.md`, tabla de resultados.

**Respuesta sugerida:** persistencia predice que el valor futuro será igual al actual. En gases estables es muy fuerte; en el experimento offline, GPR y boosting no siempre la superan en MAE global, y en las ventanas previas al cruce el error es alto. Eso obliga a reportar por régimen, no solo un promedio. La comparación honesta incluye persistencia, GPR, boosting y, cuando aplique, una línea base lineal.

**Repregunta:** “¿Entonces el modelo no sirve?” — Sirve si mejora la decisión en el régimen que importa: anticipación y cobertura cerca del cruce. Si no, se conserva como apoyo y se sigue con reglas. La línea base evita autoengaño.

---

## A34. ¿Qué variables usa GPR y por qué Matérn/RBF?

**Por qué es probable:** el GPR es el modelo con más supuestos y el jurado puede preguntar por el kernel.

**Evidencia:** `comun/experimentos/resultado_gpr_kmeans.json`; `models.report.json`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** usa valor actual, deltas a 5/15 min, media de 15 min, máximo/media de vecinos, temperatura, humedad y codificación armónica de la hora. Compara kernels **Matérn 1.5** y **RBF**, y elige por MAE de validación; en el experimento offline ganó Matérn para CO y H₂S, y RBF para O₂. En el bundle del servicio se eligió Matérn para CO a 5/10 min, H₂S en todos los horizontes y O₂ en todos; RBF solo para CO a 15 min. El kernel controla suavidad y extrapolación; no “aprende” causalidad. El experimento submuestrea 1.000 filas y el bundle 500; eso limita el coste y puede perder eventos raros.

**Repregunta:** “¿Por qué no usar más datos?” — El coste de GPR crece con las filas; se priorizó viabilidad. Eso es una limitación metodológica, no una virtud.

---

## A35. ¿Qué significa el intervalo de GPR y cuándo no es confiable?

**Por qué es probable:** una banda de 95 % puede leerse como garantía.

**Evidencia:** `comun/experimentos/resultado_gpr_kmeans.json`, `interval`; Word §9.9 y tabla 42.

**Respuesta sugerida:** se calcula como media ± `interval_factor`·σ, donde σ sale del GP con ruido WhiteKernel y el factor es un cuantil conformal al 95 % calculado con residuos de calibración. Supone Gaussianidad, estacionariedad y entradas exactas, y no es una probabilidad de peligro. La cobertura **global** del bundle es alta (93,7–95,5 %), pero antes del cruce cae a **13,8 % (CO), 40,0 % (H₂S) y 7,1 % (O₂)** en la tabla 42: una banda ancha puede cubrir mucho y no discriminar. La calibración no corrige un modelo que no representa el evento.

**Repregunta:** “¿Se puede calibrar?” — El pipeline ya usa un factor conformal ajustado en calibración, pero falta validación de campo por régimen. Calibrar no corrige un modelo que no representa el evento.

---

## A36. ¿Cómo se eligió K en K-means?

**Por qué es probable:** el número de grupos parece arbitrario si no se explica.

**Evidencia:** `comun/experimentos/resultado_gpr_kmeans.json`; `models.report.json`; `comun/08_gpr_kmeans_operaciones_materiales.md`.

**Respuesta sugerida:** en el experimento offline se probó **K=2…6** y se eligió K=3 por **silhouette de validación** (0,897), con test 0,866 y ARI 1,0 entre semillas. En el servicio desplegado se eligió **K=6** (silhouette de validación 0,890, test 0,853). Son dos selecciones distintas, con datos/protocolos distintos. El silhouette es un criterio exploratorio de separación, no una medida de utilidad operacional ni de riesgo.

**Repregunta:** “¿Por qué no el mismo K?” — Porque el experimento y el bundle tienen features/muestreo/objetivo distintos; forzar el mismo K sería peor. La respuesta correcta es citar la versión.

---

## A37. ¿Qué es la distancia al centroide y cómo se usa?

**Por qué es probable:** la interfaz muestra “se acerca/aleja” y puede confundirse con probabilidad.

**Evidencia:** `servicios/minesafe-backend/minesafe_api/ml/inference.py`, líneas 114–125; `comun/experimentos/resultado_gpr_kmeans.json`, `distance_p99_train_per_cluster`; `train.py`, línea 221.

**Respuesta sugerida:** es la distancia euclidiana en el espacio **escalado** de features al centro del grupo asignado. Se compara con `distance_limits` (expuesto como `distanceLimit`), un límite p99 por clúster calculado con la partición de calibración (el experimento lo nombra `distance_p99_train_per_cluster`); si lo supera, se marca `outOfProfile`. Sirve para detectar que el patrón actual se aleja de los perfiles conocidos, no para decir “peligro” ni “material”. El valor depende de la escala, las features y la versión del modelo.

**Repregunta:** “¿Una distancia baja es buena?” — Solo significa “parecido a un perfil conocido”; si el perfil es de fondo, no garantiza seguridad. La interpretación necesita el contexto del grupo y los gases.

---

## A38. ¿Cómo se elige el umbral de Isolation Forest?

**Por qué es probable:** un umbral de anomalía sin calibración produce alertas arbitrarias.

**Evidencia:** `models.report.json` (`profiles.isolation_threshold`: 0,6268; `profiles.anomaly_labels`: unavailable); `train.py`, líneas 221–222.

**Respuesta sugerida:** se entrena con `contamination="auto"` y se fija un umbral a partir de la distribución de calibración; el reporte lo guarda como 0,6268. La puntuación es `-score_samples`, y se marca anomalía si supera el límite. No hay etiquetas supervisadas, así que no se declara precisión. El umbral debe ajustarse con un presupuesto de revisión humana y validarse en campo.

**Repregunta:** “¿Qué pasa si baja el umbral?” — Aumentan las alertas y la carga de revisión; si sube, disminuyen y pueden perderse eventos. Es una decisión operacional, no solo estadística.

---

## A39. ¿Cómo se evita la fuga temporal en el entrenamiento?

**Por qué es probable:** una fuga puede inflar las métricas y invalidar la defensa.

**Evidencia:** `models.report.json` (`split`, `purge_minutes`); `comun/02_machine_learning.md`; Word §9.9.

**Respuesta sugerida:** se usa un split **cronológico global**, no aleatorio, con **purga de 60 min** en las fronteras para que las etiquetas de una partición no dependan del futuro; el escalado se ajusta solo con train; la calibración es una partición separada; no se interpola. El bundle actual confirma **60/10/10/20 y purga de 60 min**; el documento 02 describe 60/20/20 con 15 min. Son versiones distintas y no se mezclan. Falta validación por sector/frente, que es la prueba más dura.

**Repregunta:** “¿La purga de 60 min es suficiente?” — Depende del horizonte y la autocorrelación; para 15 min es conservadora, pero no sustituye un test bloqueado por sitio. La validación temporal no prueba generalización espacial.

---

## A40. ¿Cómo se maneja el desbalance de eventos?

**Por qué es probable:** los eventos de cruce son raros y una métrica global puede ocultarlos.

**Evidencia:** `comun/02_machine_learning.md`; `train.py`; `models.report.json`.

**Respuesta sugerida:** se selecciona el umbral en validación, se reportan **eventos** y no solo muestras, se usa average precision y falsas alarmas por sensor-día, y se evita generar muestras sintéticas mezclando ventanas del test. No se aplicó un remuestreo sintético agresivo. No se afirma que el desbalance esté resuelto: los eventos siguen siendo pocos y el rendimiento cerca del cruce es la prueba clave.

**Repregunta:** “¿Por qué no sobremuestrear?” — Se puede probar en train, pero si se hace mal crea vecinos artificiales y fuga. Primero hay que definir la métrica de evento y el coste de falsos positivos.

---

## A41. ¿Cómo se calcularían las métricas de evento en campo?

**Por qué es probable:** el jurado querrá saber qué convertiría el prototipo en evidencia operacional.

**Evidencia:** `comun/02_machine_learning.md`; `comun/08_gpr_kmeans_operaciones_materiales.md`; Word §19.2.

**Respuesta sugerida:** se define un **evento** (cruce confirmado, no una muestra suelta), se etiqueta con hora y sensor, y se calculan recall por evento con intervalos de confianza, anticipación mediana y distribución, falsas alarmas por sensor-día y cobertura en la ventana previa al cruce. El protocolo debe ser **pre-registrado**, separar por frente/sector y no reutilizar el test. También se miden latencia, deriva por turno y tasa de alertas revisadas. Hoy hay métricas sintéticas; no hay validación prospectiva. La ruta completa de madurez se detalla en C34.

**Repregunta:** “¿Qué métrica convencería primero?” — Anticipación con falsas alarmas acotadas en un sector real; un recall alto con demasiadas falsas alarmas no es operable.

---

## A42. ¿Cómo se versionan modelos, features y resultados?

**Por qué es probable:** sin versionado, un cambio de modelo rompe la trazabilidad y los reportes históricos.

**Evidencia:** `models.report.json`; `inference.py`, líneas 21–22 y 109–112; Word §15.12.

**Respuesta sugerida:** el bundle guarda `version`, `feature_version`, `dataset_sha256`, versiones de librerías y métricas; la inferencia rechaza un conjunto de features incompatible. Cada resultado incluye `modelVersion`, gas, horizonte, probabilidad, umbral y `syntheticTraining`. El perfil K-means conserva sensor, zona y versión para que la tabla histórica no mezcle centroides. Faltan un registro de modelos y una política formal de promoción y reversión.

**Repregunta:** “¿Qué pasa si reentreno?” — Cambian centroides y etiquetas; los reportes viejos deben seguir citando su versión. El sistema ya separa por versión, pero la gobernanza es manual.

---

## A43. ¿Cuánto almacenamiento genera la telemetría y cómo se calcula?

**Por qué es probable:** el almacenamiento es un costo recurrente y un límite de diseño.

**Evidencia:** Word §13.9 y §17.4; `comun/09_alineamiento_propuesta.md`; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** el supuesto es **11,2 GB/día**, **336 GB/30 días**, ~**4 TB/año** y ~**20 TB/5 años**, antes de compresión, índices, WAL, réplicas y backups. Con posición a 1 Hz para 1.200 equipos se proyectan ~**725 GB crudos/30 días** con carga continua. El Edge parte con 500 GiB útiles, que no son 500 GiB para todo: hay que separar BD, WAL, cola y margen. Son presupuestos, no mediciones.

**Repregunta:** “¿Se puede comprimir?” — TimescaleDB ofrece compresión, pero la tasa real depende de los datos y las consultas; no se validó. Hay que medir antes de prometer 4 TB/año.

---

## A44. ¿Cómo se prioriza la réplica de alertas frente al histórico?

**Por qué es probable:** en una reconexión, todo compite por el mismo enlace.

**Evidencia:** Word §11.10 y §12.11; `comun/04_comunicacion.md`.

**Respuesta sugerida:** la cola envía antes **alertas e incidentes** que histórico; el receptor persiste por lote y confirma; el histórico puede esperar y drenar después. La prioridad debe implementarse en la cola, no solo en la intención. También hay que evitar que un lote grande de histórico bloquee una alerta y medir el atraso. El Word lo propone; la prueba de priorización bajo carga no está cerrada.

**Repregunta:** “¿Qué pasa si la cola se llena?” — Hay que alertar por edad/espacio y degradar histórico; si el disco se llena, se pierde la garantía local. Ese es un riesgo de campo.

---

## A45. ¿Cómo se controla el crecimiento de la cola y qué se alerta?

**Por qué es probable:** una cola durable sin límite ni alerta se convierte en un disco lleno y una promesa incumplida.

**Evidencia:** Word §11.11, §12.3 y §12.8; `comun/04_comunicacion.md`; `comun/09_alineamiento_propuesta.md`.

**Respuesta sugerida:** se deben monitorear **edad del lote más antiguo, espacio libre y tasa de confirmación**, no solo el tamaño de la cola. La política propuesta prioriza alertas e incidentes, degrada histórico cuando el atraso crece y alerta antes de llenar el disco; el drenaje se calcula con la tasa neta. Nada de eso está probado con un atraso de días: el ensayo fue de minutos y no se midió el punto de quiebre. Si el disco se llena o se pierde, la garantía local termina.

**Repregunta:** “¿Basta con borrar lo más viejo?” — No sin política: se puede perder evidencia que aún no se replicó. Primero se prioriza lo crítico y se archiva o expone el atraso; borrar a ciegas no es una estrategia.

---

## A46. ¿Cómo se garantiza que la demo no se confunda con producción?

**Por qué es probable:** la demo es tan vistosa que puede presentarse como si fuera campo.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; Word §15.12; `comun/README.md`.

**Respuesta sugerida:** la demo usa **puertos distintos** (`14211` web, `11885` MQTT), datos sintéticos, 27 dispositivos y etiquetas de origen; el bundle declara `syntheticTraining: true`. Las capturas y reportes deben indicar “demo” y no mezclarse con la evidencia AKS. La UI y la documentación separan fuente, zona y versión. La regla es simple: si no se puede citar el ambiente, no se presenta como logro de campo.

**Repregunta:** “¿Por qué no usar los mismos puertos?” — Para no chocar con el entorno de desarrollo (`8000`, `4200`, `1883`) y para hacer evidente que es otro perfil. La separación es operativa y también pedagógica.

---

## A47. ¿Por qué 28 identidades VSM y cómo se evita que choquen?

**Por qué es probable:** la flota ampliada es una de las evidencias más recientes.

**Evidencia:** Word §15.12; `Proteus/Practico/Detector-Gases-MQTT/README.md`; `comun/REQUISITOS_Y_ARRANQUE.md`.

**Respuesta sugerida:** el banco emite **28 identidades**: `GAS-DETECTOR-001`, 24 portátiles `PROTEUS-VSM-001`–`024` y tres fijos `PROTEUS-FIJO-001`–`003`. Cada una tiene topic y registro propios; la zona se asigna en el registro, no por el pin. La flota demo usa 24 portátiles + 3 fijos con IDs `DEMO-*`, separada de VSM. El riesgo de colisión se controla con prefijos y registro, no confiando en que el UUID “se parezca”.

**Repregunta:** “¿Los 24 portátiles son 24 personas?” — No; son identidades de dispositivo simuladas. No representan trabajadores reales ni posiciones medidas.

---

## A48. ¿Cómo se probó la demo con 27 dispositivos?

**Por qué es probable:** es la evidencia funcional más fácil de repetir.

**Evidencia:** `comun/REQUISITOS_Y_ARRANQUE.md`; Word §15.12.

**Respuesta sugerida:** con el perfil `demo` de Compose se levantan 24 portátiles y tres fijos sintéticos; los fijos reciben 32 minutos de histórico y se evaluaron casos de CO alto en `450-B` y O₂ bajo en `450-C`. En la prueba de 4 min 30 s se recibieron **486 lecturas** y **cinco evaluaciones consecutivas por fijo**, sin rechazos nuevos; la tabla K-means avanzó sin recargar. Se probó en contenedores Linux x86-64 y vista móvil; **no** en ARM ni teléfono físico.

**Repregunta:** “¿Por qué 486 y no 497?” — Porque son fuentes distintas: 497 corresponde a Proteus VSM y 486 a la demo. No se suman como si fueran la misma flota.

---

## A49. ¿Qué pasa con `%LEL` y CH₄?

**Por qué es probable:** es una confusión de unidades con consecuencias de seguridad.

**Evidencia:** `comun/01_diagnostico.md`, hallazgos P0; `comun/04_comunicacion.md`; `comun/02_machine_learning.md`.

**Respuesta sugerida:** `%LEL` y `%vol` de CH₄ **no son intercambiables**; una conversión incorrecta cambia el peligro reportado. El detector y el motor deben preservar magnitud, unidad y gas de calibración. La IA actual no modela CH₄ ni `%LEL`; solo CO, H₂S y O₂. Las reglas de combustibles existen, pero requieren umbral y calibración por gas. No se debe convertir “10 %LEL” a “10 %vol”.

**Repregunta:** “¿Cuál es el umbral correcto?” — Depende del gas, el sensor y la política del sitio; no hay un número universal. La respuesta debe citar la norma y la calibración, no improvisar.

---

## A50. ¿Qué falta para integrar SAP o SCADA?

**Por qué es probable:** el Word menciona integración futura y el jurado puede pedir un plan.

**Evidencia:** Word §13.14 y §18.9; `comun/10_escenarios_mina_y_respuesta.md`; `comun/12_equipos_servidores_y_recursos.md`.

**Respuesta sugerida:** no hay integración implementada. Una futura integración debe ser de **lectura autorizada**, con interfaces y permisos aprobados por TI/OT, sin poner SAP/SCADA en la ruta crítica de alarma. Hay que definir contratos, identidad, frecuencia, calidad, auditoría y reversión. Oracle/SAP conservan su función; MineSafe no los reemplaza. La seguridad OT y la segmentación se validan con el titular.

**Repregunta:** “¿Por qué no se hizo?” — Porque el alcance del piloto era el recorrido IoT/Edge/cloud y la integración corporativa requiere permisos, interfaces y un caso de negocio que no estaban en el prototipo. Prometerlo sin eso sería sobredimensionar.

---

**Cierre:** las preguntas altas no se responden con una lista de tecnologías, sino con la relación entre decisión, alternativa descartada, evidencia y límite. Si una tecnología se eligió por comodidad, decirlo también es una respuesta válida.
