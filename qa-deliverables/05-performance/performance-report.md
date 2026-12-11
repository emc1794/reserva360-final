# Informe de rendimiento (k6): Reserva360

| Campo | Valor |
|---|---|
| Fuentes | Enunciado §5.5; `qa-deliverables/00-intake/assignment-analysis.md` §4 (inventario de APIs), D-04, D-11, D-16; `qa-deliverables/01-strategy/test-strategy.md` §5.5 |
| Herramienta | **k6 v2.4.0** (`/usr/bin/k6`, commit dd9395906d, go1.26.11). API verificada en esa versión: `http.expectedStatuses`, `responseCallback` por petición, `exec.vu.metrics.tags`, `handleSummary`, `--summary-export` y `--summary-trend-stats`. k6 v2.4 **no** incluye `textSummary` (`k6/summary` no existe): el resumen de texto/Markdown lo genera `performance/lib/summary.js`, sin depender de jslib remotas |
| Runtime del SUT | Node **v20.6.0** (`PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH`). Con el Node v12 por defecto, Booking devuelve 503 (D-01) |
| Entorno | **Solo localhost**: procesos propios recién arrancados en puertos libres (127.0.0.1). Host: AMD Ryzen 5 5600X (12 hilos), 48 GB de RAM, Linux 6.8, **compartido** con el IDE (WebStorm), Chrome y otros agentes |
| Fecha de ejecución | 2026-12-10 (17:48–18:20 hora local, -04:00) |
| Resultado global | **Smoke PASS · Load PASS · Stress PASS · Spike PASS** (exit code de k6 = 0 en los 4). Soak: **NOT RUN** (script opcional entregado). Demo del gate: exit **99** propagado correctamente. Diagnóstico exploratorio sin *think time*: el gateway satura con ~2700 req/s, con 0 % de errores |

> **Supuestos provisionales del orquestador (el usuario aún no los ha cerrado):**
> - **SUPUESTO Q-07**: todo el tráfico entra por el **gateway** (`/api/inventory/...`, `/api/bookings/bookings`), que es el camino real del navegador.
> - **SUPUESTO Q-04**: en `POST /api/bookings/bookings`, tanto **201** como **409** son respuestas funcionales esperadas (`responseCallback: http.expectedStatuses(201, 409)` **solo en esa petición**). Se miden por separado con tags y métricas propias (`booking_confirmed` y `booking_conflict`).
> - Escenario 4 = **SPIKE** (pico de 40 VUs, unos 4 min). El soak de 15 min se entrega como script **opcional NO ejecutado**.
> - Se usa un stack **nuevo antes de cada escenario** (no hay endpoint de reset, D-11).

---

## 1. Transacciones críticas y endpoints medidos

Los endpoints salen de `src/*.js` y del inventario §4. No hay autenticación y el gateway no propaga request IDs.

| Flujo (tag `flow`) | Paso (tag `endpoint`) | Petición real | Llamadas internas | Checks (status y estructura) |
|---|---|---|---|---|
| Consulta (`query`) | `rooms_list` | `GET /api/inventory/rooms` | gateway → inventory `GET /rooms` | 200; `data[]` con 3 habitaciones `{id:string, name:string, pricePerNight:number, available:boolean}` |
| Consulta (`query`) | `availability` | `GET /api/inventory/rooms/:id/availability` (id elegido del listado; tag `name` agrupado como `:id`) | gateway → inventory | 200; `roomId` igual al pedido, `available:boolean`, `checkedAt` ISO, **sin** envelope `data` (D-08) |
| Reserva (`booking`) | `booking_create` | `POST /api/bookings/bookings` `{customerName, roomId: R101/R102, nights: 1-3}` | gateway → booking → inventory `availability` → (si está libre) inventory `reserve` | status ∈ {201, 409}; si 201: `data.id` con formato `B####`, `status CONFIRMED`, `roomId`, `customerName` y `nights` coinciden, `createdAt` ISO; si 409: `error.code = ROOM_UNAVAILABLE` |
| Reserva (`booking`) | `booking_list` | `GET /api/bookings/bookings` | gateway → booking | 200; `data[]` con **≤ 2** reservas (sin overbooking); la reserva recién confirmada aparece en el listado |
| Consistencia (teardown) | `consistency` | `GET rooms` + `GET bookings` al final | — | ≤ 2 reservas y ninguna habitación duplicada; cada habitación reservada tiene `available:false`; ninguna habitación reservable está `HELD` sin reserva (D-05) |

`setup()` aborta la prueba (`exec.test.abort`) si el stack no está fresco, es decir, si no hay exactamente R101 y R102 libres y 0 reservas.

## 2. Modelo de carga y justificación

**Recorrido de usuario (todas las iteraciones):** consulta del catálogo → *think time* → disponibilidad → *think time*. En **1 de cada 3 iteraciones** (contador global determinista `iterationInTest % 3 === 0`, unos 33 %) se añade el flujo de reserva: POST → GET del listado → *think time*.

- ***Think time*:** 1–2 s aleatorios entre pasos (`sleep`), que representan el tiempo que un usuario lee o rellena el formulario. Es un modelo cerrado y realista; no es una espera arbitraria. Para un diagnóstico de capacidad se puede anular con `THINK_TIME_SCALE=0` (§5).
- **Timeout por petición:** 10 s (`REQUEST_TIMEOUT`). Booking hace `fetch` **sin timeout** (D-04). Con el valor por defecto de k6 (60 s), un bloqueo distorsionaría los percentiles en lugar de contar como error.
- **Datos sin colisiones ni crecimiento sin límite:** `customerName = k6-<escenario>-vu<N>-it<M>` es único por VU e iteración. Como solo R101 y R102 son reservables (D-11), como mucho se confirman **2 reservas por stack**. El array `bookings` no crece sin límite y la memoria del SUT no se contamina entre escenarios porque cada uno usa un stack nuevo.

| ID | Executor y perfil | Duración | Por qué |
|---|---|---|---|
| PERF-SMOKE | `constant-vus`, 1 VU | 1 min | Valida script, endpoints y contratos de respuesta. Es el gate de CI: con 1 VU cualquier fallo es funcional o de entorno, nunca saturación |
| PERF-LOAD | `ramping-vus`: 0→20 (1 min), 20 en meseta (5 min), 20→0 (1 min) | 7 min | Carga esperada indicada en el enunciado (rampa hasta 20 VUs). La meseta larga permite comprobar la estabilidad |
| PERF-STRESS | `ramping-vus`: 4 escalones de 10/20/40/60 VUs (rampa de 30 s + meseta de 90 s cada uno) y bajada de 30 s | 8,5 min | Buscar el codo de p95 y la aparición de errores. Cada escalón lleva el tag `phase:step_N` para comparar escalones |
| PERF-SPIKE | `ramping-vus`: 5 VUs de base (1 min) → **40 VUs en 10 s** → meseta de 1 min → 5 VUs en 10 s → recuperación de 1,5 min → 0 | 4 min | Reacción ante un pico brusco (×8) y recuperación sin reiniciar (fases `base`, `spike`, `recovery`) |
| PERF-SOAK (opcional) | `ramping-vus`: 10 VUs durante 15 min (tercios con tag) | 15 min | Degradación acumulativa. **NOT RUN** |

## 3. Thresholds y justificación

| Escenario | Threshold | Origen |
|---|---|---|
| Load | `http_req_failed rate<0.01`; `http_req_duration{method:GET} p(95)<800`; `http_req_duration{endpoint:booking_create} p(95)<1500` | **Objetivos de laboratorio del enunciado §5.5** (no garantizan capacidad productiva) |
| Load | `http_req_duration{flow:query} p(95)<800`; `booking_flow_duration p(95)<1500` (POST + GET de confirmación); `checks rate>0.99` | Complementarios, con los mismos objetivos |
| Smoke | Los mismos de load, más `booking_confirmed count>=1` (con un stack fresco, la primera reserva **debe** confirmarse y así se ejercita el camino 201 completo) | **PROVISIONAL.** Con 1 VU no hay saturación, así que reutilizar los objetivos de load detecta defectos funcionales o de entorno |
| Stress | `http_req_failed<5 %`; p95 GET `<1600 ms`; p95 de reserva `<3000 ms`; `checks>95 %` | **PROVISIONAL.** Criterio de "no colapso" (2× los objetivos de load). El stress no es un gate de capacidad: el codo se analiza escalón a escalón frente a los objetivos de laboratorio (§4.3) |
| Spike | `http_req_failed<5 %` en total y `{phase:spike}<5 %`; en `phase:recovery`: p95 GET `<800` y p95 de reserva `<1500`; `checks>95 %` | **PROVISIONAL.** Durante un pico se tolera cierta pérdida; después del pico el sistema debe volver a los objetivos sin reiniciar |
| Todos | `booking_confirmed count<=2` (integridad: nunca más reservas que habitaciones) y `booking_unexpected count==0` (ningún status distinto de 201/409 en el POST) | Reglas de negocio (D-11, D-16) |

Además se declaran thresholds **solo de visibilidad** (`max>=0`, `rate>=0` y `count>=0`), que siempre se cumplen. Su único fin es que k6 exporte las submétricas por endpoint, fase y desenlace. No son criterios y el resumen los omite.

**Limitación explícita del p95 de reserva (Q-04).** Después de las 2 primeras reservas de cada stack, R101 y R102 quedan agotadas y cada POST sigue el **camino corto de rechazo**: gateway → booking → inventory `availability` → **409**, sin llamar a `reserve` ni escribir nada. Por eso `http_req_duration{endpoint:booking_create}` (p95 de unos 4–5 ms) mide **sobre todo el rechazo, no la latencia de una reserva completa**. La reserva completa (201) se mide aparte en `booking_create_duration{outcome:confirmed}`, pero solo hay **2 muestras por ejecución**, y son además las primeras peticiones de ese camino (arranque en frío del JIT y de las conexiones): no tienen validez estadística como p95.

## 4. Resultados reales

Comandos ejecutados, uno detrás de otro, sin otras suites (Playwright, `node --test` u otro k6) en paralelo. Se comprobó con `pgrep` antes de cada escenario.

```bash
export PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH
npm run perf:smoke    # exit 0
npm run perf:load     # exit 0
npm run perf:stress   # exit 0
npm run perf:spike    # exit 0
```

### 4.1 Resumen por escenario

Las latencias están en ms. "GET" es `http_req_duration{method:GET}`; "Reserva POST" es `http_req_duration{endpoint:booking_create}`.

| Escenario | VUs máx. | Duración | http_reqs (req/s medio) | http_req_failed | checks | GET p90 / p95 | Reserva POST p90 / p95 | `booking_flow_duration` p95 | 201 / 409 / inesperados | Thresholds | Exit |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Smoke ¹ | 1 | 61,6 s | 52 (0,85) | **0,00 %** | 111/111 (100 %) | 4,4 / 5,5 | 35,1 / 46,7 | 50,0 | 2 / 4 / 0 | 9/9 **PASS** | 0 |
| Load | 20 | 422 s | 5512 (13,05) | **0,00 %** | 12 397/12 397 (100 %) | 2,0 / 2,3 | 4,2 / 4,6 | 7,0 | 2 / 687 / 0 | 8/8 **PASS** | 0 |
| Stress | 60 | 512 s | 11 930 (23,28) | **0,00 %** | 26 837/26 837 (100 %) | 2,0 / 2,3 | 4,1 / 4,5 | 7,0 | 2 / 1489 / 0 | 6/6 **PASS** | 0 |
| Spike | 40 | 242 s | 2802 (11,58) | **0,00 %** | 6299/6299 (100 %) | (ver §4.4) | 4,6 / 5,3 | 8,0 | 2 / 348 / 0 | 7/7 **PASS** | 0 |

¹ Fila del smoke actualizada el 2026-12-10 con los valores del archivo vigente `performance/results/smoke/` (run 22:27Z; `perf:smoke` sobrescribe esa carpeta en cada ejecución). La primera ejecución del especialista daba 63 s, GET p90/p95 4,9/6,0, POST 37,0/48,0 y flow p95 52; los recuentos (52 req, 111 checks, 2/4/0) son idénticos.
| Soak | 10 | — | — | — | — | — | — | — | — | **NOT RUN** | — |

En los 4 escenarios, las comprobaciones de consistencia del teardown pasaron: exactamente 2 reservas (R101 y R102), ambas con `available:false` y ninguna `HELD` sin reserva. No hubo overbooking con hasta 60 VUs concurrentes (confirma D-16).

### 4.2 Por endpoint (load, objetivo de laboratorio del enunciado)

| Endpoint | n | avg | p90 | p95 | p99 | max | failed |
|---|---|---|---|---|---|---|---|
| `GET /api/inventory/rooms` | 2065 | 1,6 | 2,1 | 2,4 | 3,1 | 6,4 | 0 % |
| `GET /api/inventory/rooms/:id/availability` | 2065 | 1,6 | 2,0 | 2,4 | 3,0 | 6,2 | 0 % |
| `POST /api/bookings/bookings` (todos) | 689 | 3,6 | 4,2 | 4,6 | 5,9 | 69,4 | 0 % |
| ├─ desenlace 201 (camino completo, **n=2**) | 2 | 40,8 | 63,7 | 66,5 | — | 69,4 | — |
| └─ desenlace 409 (camino de rechazo) | 687 | 3,5 | 4,2 | 4,6 | 5,7 | 7,0 | — |
| `GET /api/bookings/bookings` | 689 | 1,4 | 1,8 | 2,0 | 2,6 | 5,2 | 0 % |

Fases del load: con 20 VUs en meseta, p95 GET = 2,2 ms, p95 POST = 4,3 ms y 4562 peticiones en 300 s (≈ 15,2 req/s). En la rampa de subida, p95 POST = 6,3 ms (incluye las 2 reservas 201 en frío).

### 4.3 Stress por escalón (búsqueda del punto de degradación)

Las req/s de cada fase se calculan como `count / duración de la fase`. k6 calcula el `rate` de una submétrica sobre la duración **total** de la prueba, así que ese valor no sirve por fase.

| Escalón | req/s | GET p90 / p95 / p99 | POST p90 / p95 | failed | CPU del gateway (% de 1 núcleo, aprox.) |
|---|---|---|---|---|---|
| 10 VUs | 7,7 | 2,5 / 2,7 / 3,2 | 4,8 / 5,1 | 0 % | ~7–16 |
| 20 VUs | 15,3 | 1,9 / 2,0 / 2,5 | 3,9 / 4,1 | 0 % | ~16–25 |
| 40 VUs | 30,3 | 1,6 / 1,9 / 4,7 | 3,6 / 3,8 | 0 % | ~27–33 |
| 60 VUs | 45,8 | 1,7 / 1,9 / 2,6 | 3,5 / 3,9 | 0 % | ~36–48 |

**Interpretación:** con el modelo de usuario realista (*think time* de 1–2 s), **no se alcanzó el punto de degradación con 60 VUs**, el máximo del rango del enunciado. El p95 no crece con la carga, e incluso baja algo por el calentamiento del JIT de V8 y la reutilización de conexiones keep-alive. El rendimiento escala de forma lineal (×2 VUs → ×2 req/s) y no hay errores. Con este modelo, 60 VUs solo generan unas 46 req/s, una carga muy baja para tres procesos Node en localhost. El codo real se buscó aparte, sin *think time* (§5).

La CPU del **gateway** es la única que crece de forma clara con la carga: de ~7 % a ~48 % de un núcleo. Inventory y Booking se mantienen por debajo del 3 % y del 8,5 %. Ver los cuellos de botella en §6.

### 4.4 Spike por fase

| Fase | VUs | req/s | GET p90 / p95 | POST p95 | failed |
|---|---|---|---|---|---|
| base | 5 | 3,9 | 2,8 / 3,1 | 6,3 | 0 % |
| spike | 40 | 30,5 | 1,8 / 2,0 | 4,0 | 0 % |
| recovery | 5 | 3,8 | 2,7 / 3,1 | 4,9 | 0 % |

El pico ×8 en 10 s no produjo errores ni aumento de latencia. En la recuperación, las latencias vuelven al nivel base (p95 GET 3,1 ms frente a 3,1 ms en base) sin reiniciar nada. El p95 un poco *menor* durante el pico refleja que el proceso está "caliente" con más tráfico (el event loop no llega a dormirse), no una mejora real.

### 4.5 Recursos del host y de los procesos (muestreo cada 2 s, `resources.csv`)

| Escenario | CPU del host avg / máx. | Gateway CPU avg / máx. (% de 1 núcleo) · RSS máx. | Booking CPU avg / máx. · RSS máx. | Inventory CPU avg / máx. · RSS máx. | k6 CPU avg / máx. · RSS máx. |
|---|---|---|---|---|---|
| Smoke | 6,4 / 18,8 % | 1,3 / 6,5 · 61 MB | 0,4 / 7,0 · 62 MB | 0,1 / 1,5 · 55 MB | 0,4 / 1,0 · 43 MB |
| Load | 4,7 / 18,8 % | 13,6 / 21,0 · 106 MB | 0,5 / 8,5 · 76 MB | 0,7 / 2,0 · 62 MB | 1,2 / 3,5 · 59 MB |
| Stress | 7,6 / **97,7 %** | 22,3 / 48,0 · 110 MB | 0,9 / 7,5 · 72 MB | 1,0 / 2,5 · 72 MB | 1,9 / 9,5 · 87 MB |
| Spike | 5,7 / 18,9 % | 12,1 / 35,4 · 110 MB | 0,5 / 6,5 · 75 MB | 0,7 / 2,5 · 62 MB | 1,2 / 7,0 · 73 MB |

El pico del host al 97,7 % en el stress (t≈260–282 s, rampa de 20 a 40 VUs) **no lo causaron los procesos medidos**: gateway ~20 %, booking y inventory <2 %, k6 ~2 %. Es actividad externa en la máquina compartida (IDE, Chrome u otros agentes). Coincide con el máximo del p99 GET del escalón de 40 VUs (4,7 ms frente a 2,5–3,2 ms en los demás) y con la latencia máxima de 18 ms. Es una **limitación del entorno**, no saturación del SUT. La RSS del gateway sube de ~60 a ~110 MB y luego baja (ciclos del recolector de basura), sin tendencia de fuga dentro de los 8,5 min. Un soak sería necesario para afirmarlo con más horizonte.

## 5. Diagnóstico exploratorio de capacidad (sin *think time*), NO es un escenario de la entrega

Como el stress con *think time* no llegó a degradar el sistema, se repitió **el mismo perfil de stress con `THINK_TIME_SCALE=0`**. Cada VU encadena peticiones sin pausa, lo que equivale a un modelo cerrado de máxima presión. No es tráfico realista ni un escenario del enunciado: su único fin es **localizar el límite de capacidad y el componente que satura**. Se ejecutó en local con un stack fresco:

```bash
THINK_TIME_SCALE=0 node performance/run-local.js stress --out-dir stress-no-think   # exit 0
```

| Escalón | req/s (count/90 s) | GET p90 / p95 / p99 | POST p95 | failed | CPU del gateway | CPU de Booking | CPU de Inventory | CPU de k6 | CPU del host |
|---|---|---|---|---|---|---|---|---|---|
| 10 VUs | **2721** | 4,4 / 5,0 / 5,9 | 5,2 | 0 % | ~217 % | ~36 % | ~55 % | ~95 % | ~38 % |
| 20 VUs | **2777** | 8,5 / 8,9 / 10,5 | 8,6 | 0 % | ~217 % | ~36 % | ~55 % | ~90 % | ~36 % |
| 40 VUs | **2731** | 16,6 / 17,3 / 20,2 | 15,7 | 0 % | ~218 % | ~37 % | ~54 % | ~89 % | ~37 % |
| 60 VUs | **2660** | 25,8 / 27,7 / 32,7 | 24,1 | 0 % | ~218 % | ~36 % | ~51 % | ~87 % | ~40 % |

En total hubo 1 369 520 peticiones (2685 req/s de media), **0 % de errores**, 100 % de checks, 2 reservas 201 y 171 188 respuestas 409. Thresholds provisionales del stress: PASS.

**Interpretación (saturación clara):**
- El **rendimiento ya se estanca en ~2700 req/s desde 10 VUs** y, a partir de ahí, la latencia crece de forma lineal con la concurrencia (p95 de 5 → 9 → 17 → 28 ms al pasar de 10 a 60 VUs). Es la firma típica de un recurso saturado con cola, que cumple la ley de Little: latencia ≈ VUs / rendimiento.
- El recurso saturado es el **gateway**, con ~2,2 núcleos de CPU. El hilo principal de JavaScript está al 100 % y el resto corresponde a los hilos de GC y libuv de V8/Node. Booking (~0,36) e Inventory (~0,55) tienen margen, y el host está al ~37 %, así que **no** es una limitación de la máquina. k6 usa ~0,9 núcleos (Go, multinúcleo), así que el generador **no** es el límite. La RSS del gateway sube hasta ~155 MB.
- Aun saturado, el sistema **no produjo errores**: Node encola en el event loop en lugar de rechazar, y no se observaron timeouts dentro de los 10 s.
- **Extrapolación (ESTIMACIÓN, no medida):** con el modelo realista (~0,76 req/s por VU, medido en el stress con *think time*), 2700 req/s equivalen a varios miles de usuarios concurrentes en esta máquina. El límite de laboratorio p95 GET < 800 ms se cruzaría bastante más allá de los 60 VUs pedidos por el enunciado. Esa cifra no se ha verificado y no debe usarse para dimensionar producción (§6, limitaciones del entorno).

## 6. Clasificación de errores y análisis

| Categoría | Observado | Detalle |
|---|---|---|
| **Errores funcionales** | 0 inesperados. Hubo **2524 respuestas 409** en total (4 + 687 + 1489 + 348), todas con `error.code=ROOM_UNAVAILABLE` | Los 409 son **contención esperada de negocio** (D-11, SUPUESTO Q-04), no errores. Se excluyen de `http_req_failed` solo en el POST de reserva y se cuentan en `booking_conflict`. Cualquier otro status (400, 404, 5xx o timeout) cuenta en `booking_unexpected` y en `http_req_failed`: hubo 0 |
| **Saturación** | No observada con el modelo realista (≤ 46 req/s). **Sí** aparece en el diagnóstico sin *think time*: el gateway satura con ~2700 req/s | Con *think time*, p95 plano entre 10 y 60 VUs y 0 % de errores. Sin *think time*, el rendimiento se estanca y la latencia crece de forma lineal con los VUs, sin errores (§5) |
| **Limitaciones del entorno** | Host compartido (IDE, Chrome, agentes): pico externo de CPU del 97,7 % en el stress. k6 y el SUT corren en la **misma máquina**. Todo es loopback, sin latencia de red | Las latencias absolutas (1–5 ms) son **optimistas** frente a un despliegue real con red, TLS y procesos en hosts distintos. Los resultados sirven para comparar entre escenarios, no para dimensionar producción |

### Cuellos de botella identificados (por evidencia y por código)

1. **Gateway: proceso Node monohilo y punto único por el que pasa todo.** Es el **recurso que satura primero**: en §5 se estanca en ~2700 req/s con ~2,2 núcleos (el hilo JS al 100 %) mientras Booking e Inventory tienen margen. También es el único proceso cuya CPU escala con la carga en los escenarios realistas (≈0,9–1,3 % de un núcleo por cada req/s en el stress con *think time*). Dos causas en el código: (a) `express.static` está montado **antes** de las rutas `/api` (`gateway.js:8`), así que cada petición a la API hace un `stat` en el sistema de ficheros de `public/` antes de llegar al proxy; (b) `proxy()` deserializa el JSON (`express.json()`), lo vuelve a serializar y además hace `upstream.text()` y `send` por cada respuesta, siempre con un `fetch` (undici) nuevo hacia arriba. Al ser monohilo, el gateway solo usa **1 de los 12 hilos** del host.
2. **Doble salto en la reserva (gateway → booking → inventory, ×2).** Una reserva confirmada encadena 4 llamadas HTTP secuenciales (gateway→booking, booking→`availability`, booking→`reserve`, más la respuesta). La comprobación previa de disponibilidad es **redundante**: `reserve` ya devuelve 409 si la habitación no está libre y es atómico en un proceso monohilo (D-16). Un 409 cuesta 2 saltos y un 201 cuesta 3.
3. **`fetch` sin timeout en Booking (D-04).** No apareció en estas pruebas porque Inventory nunca se colgó. Con un Inventory lento, cada reserva retendría un socket y memoria de Booking de forma indefinida, y el cliente solo vería el timeout del gateway o de k6 (10 s en esta suite). El gateway tampoco tiene timeout hacia arriba. Riesgo de agotamiento en cascada **no medido** aquí (corresponde a RES-01).
4. **Almacenamiento en memoria y estado no reiniciable.** Hoy no limita el rendimiento (el array tiene como máximo 2 reservas y las búsquedas son O(n) sobre 3 habitaciones). Sí limita **qué se puede medir**: solo se pueden medir 2 reservas reales por arranque, así que el p95 de una reserva completa no se puede observar con validez estadística. Además impide escalar horizontalmente Booking e Inventory (el estado vive en cada proceso).
5. **Sin observabilidad correlacionable.** No hay request ID, logs de acceso ni métricas en los servicios (solo un `console.log` al arrancar). La correlación de este informe se basa en tags de k6 por fase y en el muestreo de CPU y RSS por proceso alineado en el tiempo. **No hay trazas distribuidas.**

## 7. Recomendaciones de optimización (ordenadas por relación impacto/esfuerzo)

| # | Recomendación | Impacto esperado | Ref. |
|---|---|---|---|
| 1 | Añadir `AbortSignal.timeout(...)` (p. ej. 2–3 s) a los `fetch` de Booking y del gateway, y mapear el timeout a 503/504 controlado | Evita bloqueos indefinidos y el agotamiento en cascada | D-04, RES-01 |
| 2 | Montar `express.static` **después** de las rutas `/api`, o limitarlo a rutas que no sean de la API | Quita un `stat` del sistema de ficheros por petición de la API en el gateway | §6.1 |
| 3 | Proxy en streaming (`http-proxy-middleware` o `pipe` del body) en lugar de parsear y volver a serializar el JSON | Menos CPU y memoria por petición en el gateway | §6.1 |
| 4 | Eliminar la llamada previa a `availability` en Booking y usar directamente `reserve`, que ya responde 409 si la habitación está ocupada | Un salto HTTP menos por reserva (−33 % de llamadas en el camino 201 y −50 % en el 409) | §6.2 |
| 5 | Si hiciera falta más capacidad: `cluster` o varias réplicas del gateway (que no guarda estado) detrás de un balanceador. Booking e Inventory necesitan antes almacenamiento compartido (BD) para escalar | Aprovechar los 12 hilos del host | §6.1, §6.4 |
| 6 | Añadir `x-request-id` (generado en el gateway y propagado), logs de acceso con latencia y un endpoint `/metrics` | Permite correlacionar k6 con los logs de cada servicio | §6.5 |
| 7 | Para medir la reserva completa con validez estadística: un inventario con N habitaciones configurables o un endpoint de reset **solo para pruebas** (habilitado por variable de entorno) | p95 real del camino 201 | D-11, Q-04 |
| 8 | Repetir load y stress en un runner dedicado (CI efímero) con SUT y generador de carga en máquinas separadas | Elimina el ruido del host compartido | §6 |

## 8. Artefactos, ejecución y evidencias

### Ficheros

| Ruta | Contenido |
|---|---|
| `performance/scenarios/{smoke,load,stress,spike,soak}.js` | Escenarios k6 (soak opcional, NOT RUN) |
| `performance/lib/config.js` | BASE_URL, timeout, *think time*, mezcla de tráfico, objetivos del enunciado, thresholds de integridad y de visibilidad |
| `performance/lib/flows.js` | Flujos de consulta y reserva, checks, métricas propias (`booking_confirmed`, `booking_conflict`, `booking_unexpected`, `booking_create_duration{outcome}`, `booking_flow_duration`), `setup` (comprobación de stack fresco) y `teardown` (consistencia) |
| `performance/lib/stages.js` | Tag dinámico `phase` por escalón o fase (`exec.vu.metrics.tags`) |
| `performance/lib/summary.js` | `handleSummary` → `summary.json`, `summary.md` y salida estándar |
| `performance/run-local.js` | Runner: stack fresco (`tests/support/stack.js`, sin modificar) → readiness → k6 → muestreo de recursos → teardown garantizado → **propaga el exit code de k6** |
| `performance/results/<escenario>/` | `summary.md`, `summary.json` (handleSummary), `summary-export.json` (`--summary-export`), `k6-output.log`, `resources.csv` y `run-meta.json` (versiones, puertos, exit code, CPU y RSS agregados, procesos vivos al final) |
| `performance/results/smoke-gate-demo/` | Evidencia de que el gate funciona (ver más abajo) |
| `performance/results/stress-no-think/` | Diagnóstico exploratorio de §5 |

### Cómo ejecutarlo

```bash
cd Reserva360
export PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH   # Node >= 20 obligatorio (D-01)
npm run perf:smoke     # 1 min   (gate de CI: exit != 0 si falla algún threshold)
npm run perf:load      # ~7,5 min
npm run perf:stress    # ~9 min
npm run perf:spike     # ~4,5 min
npm run perf:soak      # ~16 min (opcional; NOT RUN en esta entrega)
# Opciones: K6_BIN=/ruta/k6 · THINK_TIME_SCALE=0 (diagnóstico) · BOOKING_EVERY=N · REQUEST_TIMEOUT=10s
# Argumentos extra para k6 detrás de "--":  node performance/run-local.js smoke -- --http-debug
# Otro directorio de salida:                node performance/run-local.js stress --out-dir stress-run2
```

Exit codes: `0` = todos los thresholds se cumplen; `99` = algún threshold incumplido (lo devuelve k6 y el runner lo propaga); `107`/`108` = abortado en `setup` (stack no fresco o que no responde); `2` = falta k6 o el escenario no es válido. **No** apuntar BASE_URL a entornos compartidos: el runner siempre usa su propio stack en 127.0.0.1.

### Evidencia del gate (fallo provocado)

```bash
REQUEST_TIMEOUT=1ms node performance/run-local.js smoke --out-dir smoke-gate-demo ; echo $?   # → 99
```

Con un timeout de 1 ms, el 92 % de las peticiones fallan. Fallan los thresholds `http_req_failed`, `checks`, `booking_confirmed count>=1` y `booking_unexpected count==0`. k6 informa `thresholds on metrics ... have been crossed` y el runner termina con **exit 99** tras detener el stack. Esto demuestra que el smoke puede usarse como **quality gate** en el pipeline.

### Plantilla de evidencia para nuevas ejecuciones

| Fecha | Commit | Escenario | Host (CPU/RAM, ¿compartido?) | Node / k6 | http_reqs (req/s) | failed | checks | p90/p95 GET | p90/p95 POST | 201/409/inesperados | Thresholds | Exit | Observaciones |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | | | PASS/FAIL | | |

### Estado por escenario

| Escenario | Estado |
|---|---|
| PERF-SMOKE | **PASS** (ejecutado, exit 0) |
| PERF-LOAD | **PASS** (ejecutado, exit 0; thresholds del enunciado cumplidos) |
| PERF-STRESS | **PASS** (ejecutado, exit 0; sin punto de degradación hasta 60 VUs con *think time*) |
| PERF-SPIKE | **PASS** (ejecutado, exit 0; recuperación sin reinicio) |
| PERF-SOAK | **NOT RUN** (script opcional entregado) |
| Integración en CI | **Implementado y ejecutado en GitHub**: gate G5 (`npm run perf:smoke`) en PR y push; `perf-extended` (load) en push a `main`. Run #2 verde: G5 1 m 18 s, load 7 m 15 s (`06-cicd/evidence/`) |

## Anexo (2026-12-10/11) — Soak ejecutado y latencia del camino completo de reserva (hallazgo A-13)

### Soak (`npm run perf:soak`) — **PASS**, k6 exit 0
Resultados en `performance/results/soak/`. 10 VUs sostenidos, duración real 931,8 s, 2575 iteraciones, 6872 peticiones (7,38 req/s), `http_req_failed` 0,00 %, checks 100 %, **6/6 thresholds PASS**, 2 reservas confirmadas y 0 inesperadas.

| Métrica (ms) | p90 | p95 | p99 | max |
|---|---|---|---|---|
| GET (`method:GET`) | 2,2 | 2,4 | 3,1 | 22,0 |
| POST reserva (todas) | 4,3 | 4,7 | 5,9 | 72,6 |
| POST reserva 201 (n=2) | 66,7 | 69,6 | 72,0 | 72,6 |
| POST reserva 409 | 4,3 | 4,7 | 5,7 | 12,0 |

**Degradación acumulativa:** no se observa. El p95 de la reserva por tercio de la fase sostenida es 5,0 → 4,1 → 4,1 ms y el de GET 2,6 → 2,1 → 2,1 ms. La memoria (RSS media del 2.º decil frente al 9.º, `resources.csv`, 465 muestras) apenas varía: Inventory 57,5 → 60,8 MB, Booking 62,5 → 65,5 MB, Gateway 70,9 → 76,0 MB (+3 a +5 MB, máx. 77,2 MB), compatible con el ruido del GC. No hay indicios de fuga en 15 minutos, aunque con solo 2 reservas posibles el array de reservas en memoria no crece; un soak más largo o con más datos podría comportarse distinto.

### Camino completo de reserva (201) con validez estadística (`npm run perf:booking-full`) — **PASS**
k6 no puede medirlo: con 2 habitaciones y sin reset (D-11), casi todas las reservas son el camino corto 409. Sin modificar la app, `performance/booking-full-latency.js` levanta **30 stacks frescos** (Inventory + Booking + Gateway) y en cada uno reserva R101 y R102 por el gateway, de forma secuencial y sin contención: **60 muestras 201**, 0 inesperadas. Resultados en `performance/results/booking-full/`.

| n | min | avg | p50 | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|---|
| 60 | 6,4 | 25,9 | 11,0 | 47,2 | **49,3** | 63,1 | 63,1 |

Umbral del enunciado para el flujo de reserva (p95 < 1500 ms): **PASS**, con un margen de unas 30 veces. La distribución es **bimodal**: la 1.ª reserva de cada proceso (R101) tiene p50 40,7 / p95 59,5 ms y la 2.ª (R102) p50 8,9 / p95 10,6 ms. El calentamiento solo ejercita `GET /api/inventory/rooms` (gateway → Inventory), así que la primera reserva paga el arranque en frío del camino gateway → Booking → Inventory (primeras conexiones HTTP del `fetch` de Node y compilación JIT). En un servicio de larga vida, el valor representativo es el de la reserva en caliente (~9 ms); el de la reserva en frío corresponde a lo que vería el primer usuario tras cada despliegue o reinicio.

Alcance: es latencia de un solo cliente, no comportamiento bajo carga. La carga sigue cubierta por k6 (load, stress, spike y soak), con la salvedad ya declarada de que, bajo carga, la reserva mide el camino 409.
