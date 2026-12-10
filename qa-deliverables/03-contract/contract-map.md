# Mapa de contratos — Reserva360

Fuente de verdad del comportamiento: `qa-deliverables/00-intake/assignment-analysis.md` §4 (no se redefine aquí) y el código de `src/`.

## 1. Relaciones consumidor → proveedor encontradas en el código

| # | Consumidor | Proveedor | Evidencia (llamada real) | ¿Contratado? |
|---|---|---|---|---|
| 1 | **Booking API** (`src/booking.js`) | **Inventory API** (`src/inventory.js`) | `fetch(\`${INVENTORY_URL}/rooms/${id}/availability\`)` y `fetch(\`${INVENTORY_URL}/rooms/${id}/reserve\`, { method: "POST" })` (booking.js l.21 y l.28) | **Sí — Pact** (única relación servicio-servicio) |
| 2 | Gateway (`src/gateway.js`) | Booking / Inventory | `proxy(target, req, res)`: reenvía método, ruta, query, `content-type` y body; devuelve status/body del upstream sin transformar | No (ver §3) |
| 3 | UI (`public/app.js`, navegador) | Gateway → Booking/Inventory | `fetch("/api/inventory/rooms")`, `fetch("/api/bookings/bookings")` GET/POST, `fetch("/api/health")` | No (ver §3) |

No existen otras llamadas HTTP entre procesos (Inventory no llama a nadie; Booking solo a Inventory).

## 2. Contrato Booking → Inventory

| ID | Consumidor | Proveedor | Operación | Provider state | Respuesta contratada | Ruta de Booking que la ejercita | Artefacto |
|---|---|---|---|---|---|---|---|
| CT-01 | booking-api | inventory-api | `GET /rooms/R101/availability` | R101 existe y está disponible | 200 `{roomId:string, available:boolean, checkedAt:ISO-8601 UTC}` + `Content-Type: application/json` | POST /bookings feliz → 201 | `pacts/booking-api-inventory-api.json` |
| CT-02 | booking-api | inventory-api | `GET /rooms/R999/availability` | R999 no existe | 404 `{error:{code:"ROOM_NOT_FOUND", message:string}}` | Passthrough 404 (D-09); no llama a reserve | idem |
| CT-03a | booking-api | inventory-api | `GET /rooms/R102/availability` | R102 existe y está disponible | 200 como CT-01 | Paso previo de la carrera | idem |
| CT-03 | booking-api | inventory-api | `POST /rooms/R102/reserve` (sin body) | R102 fue reservada por otro cliente después de la consulta | 409 `{error:{code:"ROOM_UNAVAILABLE", message:string}}` | Passthrough 409 por carrera (J-06) | idem |
| CT-04 | booking-api | inventory-api | `POST /rooms/R101/reserve` (sin body) | R101 existe y está disponible | 200 `{roomId:"R101", reserved:true, status:"HELD"}` (valores exactos) | POST /bookings feliz → 201 | idem |
| CT-05 | booking-api | inventory-api | `POST /rooms/R999/reserve` (sin body) | R999 no existe | 404 `{error:{code:"ROOM_NOT_FOUND", message:string}}` | Passthrough de error de reserve (fixture de carrera fuera del pact) | idem |
| CT-06 | booking-api | inventory-api | `GET /rooms/R103/availability` | R103 existe y no está disponible | 200 con `available:boolean` (ejemplo `false`) | Booking construye su propio 409 y **no** llama a reserve | idem |

Tests: `tests/contract/consumer/booking-inventory.pact.test.js` (genera el pact ejecutando el `booking.js` real) y `tests/contract/provider/verify.test.js` (verifica contra el `inventory.js` real).
Versionado: especificación Pact V3; nombres `booking-api` / `inventory-api`; `providerVersion` = `package.json#version` (1.0.0). Sin broker: el pact se versiona con el código en `pacts/`.

## 3. Relaciones no contratadas (y por qué)

| Relación | Motivo | Qué haría falta para contratarla |
|---|---|---|
| Gateway → Booking/Inventory | Proxy transparente: no interpreta campos ni ramifica por ellos, así que no "consume" un contrato propio; su comportamiento (prefijos, 503 `UPSTREAM_UNAVAILABLE`, D-07, D-13) es de integración y está cubierto en `tests/integration/`. Un pact gateway→servicios solo duplicaría el de Booking→Inventory. | Si el gateway empezase a transformar respuestas (agregación, mapping, auth), contratarlo como consumidor de cada servicio. |
| UI (`public/app.js`) → Gateway | Es código de navegador, no un servicio; sus llamadas viven dentro de funciones con DOM (`request()` + render), sin módulo cliente aislado. Generar un pact desde ahí exige o bien refactorizar `public/` (prohibido) o bien un cliente escrito a mano (no reflejaría lo que la UI envía realmente). El enunciado solo exige API→API. | Extraer un cliente API de la UI (p. ej. `public/api-client.js`) o ejecutar Pact desde Playwright con interceptación de red; consumidor `reserva360-ui`, proveedores `booking-api` (vía gateway) e `inventory-api` (`GET /rooms`, lee `data[].{id,name,type,pricePerNight,capacity,available}`). |
