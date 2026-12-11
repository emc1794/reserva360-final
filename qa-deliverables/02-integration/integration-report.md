# Informe de pruebas de integración Booking ↔ Inventory — Reserva360

| Campo | Valor |
|---|---|
| Fuentes | `qa-deliverables/00-intake/assignment-analysis.md` §4 (inventario de APIs) y §5 (defectos); `qa-deliverables/01-strategy/test-strategy.md` §5.2 (INT-01..INT-09), §8.3 (política KNOWN DEFECT) |
| Herramienta | `node:test` + `fetch` nativo + `child_process` + `node:http` (proxy espía). **Cero dependencias nuevas**; `package.json`, `src/` y `public/` sin modificar |
| Runtime | Node **v20.6.0** (`/home/erlan/.nvm/versions/node/v20.6.0/bin/node`). El `node` por defecto (v12) no sirve (D-01: sin `fetch`, Booking daría 503 y `node:test` no existe) |
| Fecha de ejecución | 2026-12-10 |
| Resultado global | **18 PASS / 0 FAIL / 3 TODO (known defects)** · exit code **0** · ~1,8 s |

## 1. Comando exacto

```bash
cd /home/erlan/Descargas/soe-mastria/modulo-7-qa/Reserva360
/home/erlan/.nvm/versions/node/v20.6.0/bin/node --test --test-reporter=spec tests/integration/
```

Script npm (añadido a `package.json` con aprobación del usuario, 2026-12-10):

```bash
npm run test:integration   # verificado: 22 tests, 18 pass, 0 fail, 4 todo (known defects D-02, D-03, D-07, D-13), exit 0
```

(requiere `node` ≥ 20 en el PATH, p. ej. `nvm use 20` o `actions/setup-node` con `node-version: 20`). Para CI con TAP: `node --test --test-reporter=tap tests/integration/`. No hay reporter JUnit en Node 20.6.0 (Q-09).

## 2. Topología probada (real, sin mocks del servicio bajo prueba)

```
cliente de test ──HTTP──▶ Booking (src/booking.js, proceso real, BOOKING_PORT=<libre>)
                              │ INVENTORY_URL
                              ▼
                        proxy espía (tests/support/spy-proxy.js, HTTP real, solo cuenta y reenvía)
                              │
                              ▼
                        Inventory (src/inventory.js, proceso real, INVENTORY_PORT=<libre>)
```

- Booking solo llama a `GET /rooms/:id/availability` y `POST /rooms/:id/reserve` (código `src/booking.js:21,28`). Las pruebas afirman exactamente esa secuencia; no se usa ningún otro endpoint de comunicación.
- El proxy espía **no es un mock**: toda respuesta la produce el proceso real de Inventory. Registra método, ruta y status de upstream.
- Las verificaciones de estado en Inventory (`GET /rooms/:id`) se hacen **directamente** contra Inventory (no pasan por el espía), para que el contador refleje solo las llamadas de Booking.
- INT-05 no usa espía para la caída: (a) `INVENTORY_URL` → puerto libre sin proceso (ECONNREFUSED); (b) Inventory se arranca y después se mata con SIGTERM.
- INT-09 añade el gateway real (`src/gateway.js`, `PORT`, `INVENTORY_URL`, `BOOKING_URL`).

### Aislamiento, readiness y teardown
- **Instancia nueva por escenario** (no existe endpoint de reset, D-11): cada `test` llama a `startStack()` con puertos libres obtenidos del SO (`listen(0)`). INT-04 comparte una pila entre sus subcasos porque ninguno muta estado (se verifica al final: 0 reservas, R101 disponible).
- **Readiness** por polling de `GET /health` (o `/api/health` en el gateway) cada 50 ms, timeout 10 s (`INT_READY_TIMEOUT_MS`), fallo inmediato con logs si el hijo muere. Sin `sleep` fijos.
- **Teardown**: `t.after(() => stack.stop())` en cada test (SIGTERM + espera de `exit`, SIGKILL a los 2 s); además, red de seguridad global que hace SIGKILL de todos los hijos en `exit`/`SIGINT`/`SIGTERM` del proceso de test.
- Verificado: tras 5 ejecuciones completas y tras interrumpir una ejecución con SIGINT a mitad, `ps` no muestra procesos `src/{inventory,booking,gateway}.js` huérfanos.

## 3. Escenarios, resultados y evidencia

Evidencia completa: `qa-deliverables/02-integration/integration-run.log` (salida `spec` de la ejecución final).

| ID | Requisito / riesgo | Setup | Pasos | Resultado esperado | Resultado real | Estado |
|---|---|---|---|---|---|---|
| INT-01 | FR reserva, R-01 | Inventory + espía + Booking nuevos; precondición R101 `available:true` | `POST /bookings {customerName:"  QA Tester  ", roomId:"R101", nights:2}` | 201; `data` con exactamente `{id ^B\d{4}$, customerName:"QA Tester" (trim), roomId, nights, status:"CONFIRMED", createdAt ISO}`; Inventory `GET /rooms/R101` y `/availability` → `available:false`; `GET /bookings` = [esa reserva]; espía = `["GET /rooms/R101/availability","POST /rooms/R101/reserve"]` en ese orden | Igual al esperado | **PASS** |
| INT-02 | Habitación no disponible, R-01 | Pila nueva; precondición R103 `available:false` | `POST /bookings` con R103 | 409 JSON `error.code="ROOM_UNAVAILABLE"` + `message`; 0 reservas; espía: 1 GET availability, **0 POST reserve** | Igual | **PASS** |
| INT-03 | Habitación inexistente, D-09 | Pila nueva | `POST /bookings` con R999 | 404 `ROOM_NOT_FOUND` reenviado; 0 reservas; espía = solo `GET /rooms/R999/availability`; R101/R102 siguen disponibles | Igual | **PASS** |
| INT-04 | FR-05 validación, R-04 | Pila nueva (compartida por 10 subcasos) | `POST /bookings` con: `nights:0`, `nights:31`, `nights:2.5`, `nights:"2"`, sin `nights`, `customerName:"   "`, `customerName:123`, sin `roomId`, `roomId:101`, `{}` | 400 JSON `VALIDATION_ERROR` en los 10; **espía: 0 peticiones a Inventory**; 0 reservas; R101 disponible | Igual (10/10) | **PASS** |
| INT-05a | Dependencia caída, R-03 | Booking con `INVENTORY_URL` → puerto libre sin proceso | `POST /bookings` R101 | 503 `INVENTORY_SERVICE_UNAVAILABLE`; `GET /bookings` vacío | Igual | **PASS** |
| INT-05b | Dependencia caída, R-03 | Inventory + Booking; se mata Inventory (verificado DOWN) | `POST /bookings` R101; `GET /bookings`; `GET /health` de Booking | 503 `INVENTORY_SERVICE_UNAVAILABLE`; 0 reservas; Booking sigue respondiendo 200 en `/health` | Igual | **PASS** |
| INT-06 (valorado) | Concurrencia / consistencia de datos, D-16 | Pila nueva | 5 `POST /bookings` simultáneos sobre R102 | Exactamente 1×201 y 4×409 `ROOM_UNAVAILABLE`; `GET /bookings` con 1 reserva (R102) igual a la del 201; R102 `available:false`; Inventory confirmó un único `reserve` con 200 | Igual. Observado en las 5 ejecuciones: los 5 GET availability llegan antes que cualquier reserve, por lo que **los 5 llegan a `POST reserve`**: statuses `200,409,409,409,409` — los 4 rechazos son 409 de Inventory reenviados por Booking (D-09), no el 409 propio de Booking | **PASS** |
| INT-07 | FR-05, **KNOWN DEFECT D-02** | Pila nueva | `POST /bookings {roomId:""}` | 400 `VALIDATION_ERROR` sin llamar a Inventory | **503** `INVENTORY_SERVICE_UNAVAILABLE`; espía: `GET /rooms//availability` (Booking sí llama a Inventory). Se cumple: 0 reservas | **TODO (falla por D-02, no bloquea)** |
| INT-08 | Modelo de error, **KNOWN DEFECT D-03** | Pila nueva | `POST /bookings` body `{"customerName":` con `content-type: application/json` | 400 JSON `{error:{code:"VALIDATION_ERROR",message}}` | 400 **`text/html`** (página de error de Express). Se cumple: 0 llamadas a Inventory, 0 reservas | **TODO (falla por D-03, no bloquea)** |
| INT-09 | FR-10 gateway, **KNOWN DEFECT D-07** | Inventory + Booking + gateway; se mata Inventory | `GET /api/inventory/rooms` (evidencia de caída) y `GET /api/health` | `/api/health` no informa `UP` con Inventory caído | `/api/inventory/rooms` → 503 `UPSTREAM_UNAVAILABLE` (caída confirmada), pero `/api/health` → **200 `{"service":"reserva360-gateway","status":"UP"}`** | **TODO (falla por D-07, no bloquea)** |

Resumen del runner (salida real):

```
ℹ tests 21
ℹ pass 18
ℹ fail 0
ℹ todo 3
ℹ duration_ms ~1770
EXIT=0
```

(21 = 6 tests de nivel superior en el fichero obligatorio + 10 subcasos de INT-04 + 2 de INT-05 + 3 known defects.)

### Mecanismo KNOWN DEFECT
Las pruebas INT-07/08/09 (`tests/integration/known-defects.int.test.js`) afirman el comportamiento **esperado** y llevan `{ todo: "KNOWN DEFECT D-xx: …" }`. `node:test` las ejecuta, muestra el fallo con `# KNOWN DEFECT D-xx` y lo cuenta como `todo`, **sin cambiar el exit code**. El comportamiento observado se registra con `t.diagnostic()`. Cuando se corrija el defecto, la prueba pasará: retirar el `todo` para que pase a bloquear. Las invariantes que sí se cumplen hoy (0 reservas; 0 llamadas a Inventory en INT-08) se afirman antes de las aserciones del defecto.

## 4. Verificaciones de calidad de la propia suite

| Verificación | Cómo | Resultado |
|---|---|---|
| Repetibilidad | 5 ejecuciones completas consecutivas | 5/5 con 18 pass / 0 fail / 3 todo, exit 0, ~1,8 s |
| Sensibilidad (mutación) | Copia de `src/` en el scratchpad con 2 mutaciones (Inventory no marca `available=false`; Booking acepta `nights:31`), ejecutada con `INT_SRC_DIR=<copia>` | **exit 1**; fallan INT-01, INT-04 (`nights:31`) e INT-06 → la suite detecta regresiones y el gate se pone rojo. `src/` real intacto |
| Sin huérfanos | `ps` tras cada ejecución y tras SIGINT a mitad de ejecución | 0 procesos de servicio vivos |
| Node incorrecto | `before(() => assertSupportedNode())` | Falla rápido si Node < 20 o sin `fetch` (criterio de suspensión §8.3) |

## 5. Ficheros creados

| Ruta | Contenido |
|---|---|
| `tests/support/service-harness.js` | Arranque de procesos reales con `process.execPath`, puertos libres, readiness por `/health`, stop SIGTERM→SIGKILL, limpieza global; `INT_SRC_DIR` (solo para pruebas de sensibilidad) |
| `tests/support/spy-proxy.js` | Proxy HTTP espía real (registra método, ruta y status de upstream) |
| `tests/support/stack.js` | `startStack({withSpy, withInventory, withGateway})` y helper `http()` |
| `tests/integration/booking-inventory.int.test.js` | INT-01..INT-06 (bloqueantes) |
| `tests/integration/known-defects.int.test.js` | INT-07 (D-02), INT-08 (D-03), INT-09 (D-07) y SEC-02 (D-13, añadida 2026-12-10) como `todo` |
| `qa-deliverables/02-integration/integration-run.log` | Salida real de la ejecución final |

## 6. Supuestos, limitaciones y discrepancias

1. **INT-09 = D-07, no D-04.** El encargo mencionaba "INT-07/08/09 → D-02/D-03/D-04", pero la estrategia (§5.2 y la tabla de §8.3) asigna INT-09 a D-07 (`/api/health` del gateway) y D-04 (sin timeout) a **RES-01** (resiliencia). Se siguió la estrategia. D-04 **no** se prueba en esta suite; queda para el especialista de resiliencia, que puede reutilizar `spy-proxy.js` añadiendo latencia.
2. INT-09 es la única prueba que incluye el gateway; sigue sin inventar endpoints (`/api/health` y `/api/inventory/rooms` están en el inventario §4).
3. INT-06: el reparto de rechazos entre "409 propio de Booking" y "409 reenviado de Inventory" depende del entrelazado; la aserción solo exige 1×201 + 4×409, una sola reserva y un único `reserve` con 200, que son invariantes deterministas. Hoy siempre se observaron 5 `reserve` (4×409 de Inventory).
4. Puertos libres: hay una ventana mínima entre liberar el puerto obtenido con `listen(0)` y que el hijo lo ocupe; si otro proceso lo tomara, el test fallaría en readiness con mensaje claro (no se observó).
5. Interrupción: verificado que SIGINT al proceso de un fichero de test limpia los hijos. Un `SIGKILL` al runner no puede interceptarse (los hijos quedarían huérfanos); en CI el runner es efímero.
6. Sin JUnit (Node 20.6.0 solo tiene `spec`, `tap`, `dot`); ver Q-09.
7. En la fase inicial no se tocó `package.json`, `src/` ni `public/`; después el script `test:integration` se añadió a `package.json` con aprobación del usuario (ver arriba).

## Anexo (2026-12-10) — SEC-02 (KNOWN DEFECT D-13)

Añadida a `tests/integration/known-defects.int.test.js` por la auditoría final (hallazgo A-04). Levanta Inventory, Booking y gateway; comprueba R101 disponible; llama a `POST /api/inventory/rooms/R101/reserve` **a través del gateway** sin pasar por Booking. Esperado: el gateway rechaza la operación interna (≥ 400) y R101 sigue disponible. **Observado:** 200 `HELD`, R101 queda `available:false` y 0 reservas. Marcada `{ todo: "KNOWN DEFECT D-13" }`; se verificó que falla en la aserción del defecto (`status 200`). Suite completa: 22 tests, 18 pass, 0 fail, 4 todo, exit 0 (`integration-run.log`).

## Anexo (2026-12-10) — INT-10 (FR-02, hallazgo A-12)

`GET /rooms/:id` no lo consume Booking: su único consumidor real es el gateway (`GET /api/inventory/rooms/:id`, README). INT-10 prueba esa integración Gateway → Inventory: R101 → 200 `{data: Room}` (claves y tipos de `id`, `name`, `type`, `pricePerNight`, `capacity`, `available`) y R999 → 404 `ROOM_NOT_FOUND` con el modelo de error. Bloqueante (G2). Suite: **23 tests, 19 pass, 0 fail, 4 todo**, exit 0.
