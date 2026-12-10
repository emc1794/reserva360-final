# Informe de Contract Testing — Booking API (consumidor) → Inventory API (proveedor)

| Campo | Valor |
|---|---|
| Fecha de ejecución | 2026-12-10 |
| Herramienta | Pact JS `@pact-foundation/pact` **16.4.0** (devDependency, versión exacta), especificación **Pact V3**, runner `node:test` |
| Runtime | Node v20.6.0 (`/home/erlan/.nvm/versions/node/v20.6.0/bin`) |
| Resultado global | Consumidor **5/5 PASS** (7 interacciones generadas) · Proveedor **1/1 PASS** (7/7 interacciones verificadas) · exit code **0** · ~2,5 s |
| Repetibilidad | 5 ejecuciones completas de `npm run test:contract`: 5/5 con exit 0; el pact generado es idéntico byte a byte entre ejecuciones (md5 estable) |
| Ruptura detectada | 3/3 mutaciones incompatibles detectadas (2 en el proveedor, 1 en el consumidor); 1 cambio compatible aceptado (ver §6) |
| Referencias | Intake §4 (inventario de APIs), test-strategy §5.3 (CT-01..CT-05), §8.3 (known defects), §8.6 (gate G3) |

## 1. Contract testing frente a integración

| | Integración (`tests/integration/`) | Contrato (`tests/contract/`) |
|---|---|---|
| Pregunta que responde | ¿Booking e Inventory **juntos** cumplen las reglas de negocio? | ¿Lo que Booking **necesita** de Inventory coincide con lo que Inventory **ofrece**? |
| Ejecución | Ambos procesos reales a la vez (+ proxy espía) | Por separado: Booking contra un mock de Pact; Inventory contra el pact grabado |
| Qué fija | Estados y efectos (reserva persistida, HELD en Inventory, no doble reserva, 503 si cae Inventory) | Forma de la interfaz: método, ruta, status, cabeceras, campos obligatorios, tipos, valores exactos de códigos de error |
| Cuándo detecta una rotura | Solo cuando se despliegan juntas las dos versiones | En el pipeline de **cada lado** por separado, antes de desplegarlo |
| Ejemplo | INT-01: la reserva queda CONFIRMED y R101 pasa a `available:false` | CT-01: `available` existe y es boolean; renombrarlo rompe la verificación aunque no haya un test E2E que lo use |

Los contratos no sustituyen a la integración (no validan reglas de negocio como el bloqueo de la habitación) y la integración no sustituye a los contratos (no permite verificar un lado de forma aislada ni deja un artefacto versionable).

## 2. Elección de enfoque

- **Pact** (decisión Q-02): la relación es interna y consumer-driven; lo importante es lo que Booking consume, no todo lo que Inventory expone. Permite verificar al proveedor real con *provider states*.
- **OpenAPI**: no existe una descripción OpenAPI mantenida en el repositorio; crearla ahora sería documentar al proveedor, no proteger al consumidor. No se añade.
- **JSON Schema**: **no se añade**. Los matchers de Pact ya fijan campos obligatorios, tipos, regex y valores exactos de las 7 interacciones; un esquema duplicaría esas reglas en un segundo sitio que se desincronizaría. Tendría sentido solo si un tercer consumidor (p. ej. la UI) necesitara validar payloads sin Pact.

## 3. Inventario de contratos

Detalle completo, relaciones no contratadas (gateway, UI) y justificación: [`contract-map.md`](contract-map.md).

| ID | Interacción | Provider state | Respuesta contratada | Matchers |
|---|---|---|---|---|
| CT-01 | `GET /rooms/R101/availability` | R101 existe y está disponible | 200 `{roomId, available, checkedAt}` (sin envelope `data`, D-08) | `roomId` string; `available` boolean; `checkedAt` regex `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$`; `Content-Type` regex `^application/json(;.*)?$` |
| CT-02 | `GET /rooms/R999/availability` | R999 no existe | 404 `{error:{code:"ROOM_NOT_FOUND", message}}` | `code` exacto; `message` string |
| CT-03a | `GET /rooms/R102/availability` | R102 existe y está disponible | 200 como CT-01 | como CT-01 |
| CT-03 | `POST /rooms/R102/reserve` | R102 fue reservada por otro cliente después de la consulta de disponibilidad | 409 `{error:{code:"ROOM_UNAVAILABLE", message}}` | `code` exacto; `message` string |
| CT-04 | `POST /rooms/R101/reserve` | R101 existe y está disponible | 200 `{roomId:"R101", reserved:true, status:"HELD"}` | valores exactos (regla de negocio FR-04) |
| CT-05 | `POST /rooms/R999/reserve` | R999 no existe | 404 `{error:{code:"ROOM_NOT_FOUND", message}}` | `code` exacto; `message` string |
| CT-06 | `GET /rooms/R103/availability` | R103 existe y no está disponible | 200 con `available` boolean (ejemplo `false`) | como CT-01 |

**Petición**: Booking no envía body ni `Content-Type` en ninguna de las dos llamadas (POST `reserve` sin cuerpo); el pact no exige cabeceras de petición, así que añadir cabeceras no rompe, pero cambiar el método o la ruta sí (demostrado en §6, C1).
**Campos obligatorios vs opcionales**: todos los campos listados son obligatorios (Pact falla si faltan). Los campos **adicionales** del proveedor se aceptan (compatibilidad hacia atrás, demostrado en §6, P3). No hay campos opcionales en estas respuestas.
**Uso real de los campos por Booking**: Booking solo lee `available` y `response.ok`, y reenvía el cuerpo de error tal cual (D-09). `roomId`, `checkedAt`, `reserved` y `status` se contratan porque el enunciado y la estrategia los exigen (campos obligatorios y regla HELD), no porque el código actual de Booking los lea. Queda documentado para no confundir "necesidad actual del consumidor" con "requisito del contrato".

### Desviaciones justificadas respecto a test-strategy §5.3
1. **CT-03 usa R102 en vez de R103.** Con el `booking.js` real, R103 nunca llega a `reserve`: Booking consulta antes la disponibilidad, recibe `available:false` y responde su propio 409. Para que el pact refleje lo que Booking realmente envía, CT-03 modela la carrera real (J-06): R102 aparece disponible (CT-03a) y otro cliente la reserva antes del `POST` (el provider state la reserva por la API pública). El camino de R103 queda cubierto por la interacción adicional **CT-06**.
2. **CT-05 usa un fixture fuera del pact.** Booking solo llama a `reserve` de R999 si `availability` ha respondido "disponible", algo que el proveedor real no puede producir (no se pueden borrar habitaciones). `tests/contract/support/race-router.js` responde **solo** a `GET /rooms/R999/availability` dentro del test del consumidor y reenvía el resto al mock de Pact; ese stub **no** entra en el pact y no se verifica contra el proveedor. La interacción contratada (`POST /rooms/R999/reserve` → 404) sí se verifica contra el `inventory.js` real.
3. **Siete interacciones en vez de cinco** (CT-03a y CT-06 añadidas): son llamadas que Booking hace de verdad en esos flujos. Pact obliga a declararlas, porque una petición no declarada hace fallar el test.

## 4. Implementación

| Pieza | Archivo | Notas |
|---|---|---|
| Configuración compartida | `tests/contract/support/contract-config.js` | Nombres de participantes, ruta del pact (`CONTRACT_PACT_DIR`), textos de provider states compartidos por los dos lados; desactiva la telemetría de Pact (`PACT_DO_NOT_TRACK=true` salvo valor explícito) |
| Consumidor | `tests/contract/consumer/booking-inventory.pact.test.js` | Lanza el **`src/booking.js` real** (`tests/support/service-harness.js#startService`) con `INVENTORY_URL` = mock server de Pact y llama a `POST /bookings`. Afirma también la respuesta de Booking (201 / 404 / 409 reenviados), así que el pact refleja un uso real. Borra el pact al empezar (regeneración completa, sin interacciones obsoletas). |
| Fixture de carrera | `tests/contract/support/race-router.js` | Solo CT-05 (ver §3) |
| Proveedor | `tests/contract/provider/verify.test.js` | `Verifier` contra el **`src/inventory.js` real** en un puerto libre. Cada state handler **reinicia** el proceso en el mismo puerto (no hay endpoint de reset, D-11; no se añade ninguno) y **comprueba la precondición** (`GET /rooms/:id`) antes de continuar; si no se puede alcanzar, el test falla en vez de dar un falso verde. |
| Pact | `pacts/booking-api-inventory-api.json` | Archivo local versionado con el código; determinista (ejemplos fijos) |
| Scripts | `package.json` | `test:contract:consumer`, `test:contract:provider`, `test:contract` (consumidor && proveedor). Scripts existentes intactos. |

`tests/support/` **no se modificó**: se reutiliza `startService`, `getFreePort`, `assertSupportedNode` y `http`. Aun así, `npm run test:integration` se volvió a ejecutar tras instalar Pact: **21 tests, 18 pass, 0 fail, 3 todo**, exit 0 (igual que la línea base del informe 02).

## 5. Comandos y resultados reales

```bash
export PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH   # Node >= 20 obligatorio (con v12 Booking da 503, D-01)
npm ci
npm run test:contract:consumer   # genera pacts/booking-api-inventory-api.json
npm run test:contract:provider   # verifica el pact contra src/inventory.js
npm run test:contract            # ambos en orden; falla si cualquiera falla
```

Salida observada (log completo: [`contract-run.log`](contract-run.log)):

```
✔ CT-01 + CT-04: reserva feliz — availability 200 (available) y reserve 200 HELD
✔ CT-02: availability de habitación inexistente -> 404 ROOM_NOT_FOUND (Booking lo reenvía)
✔ CT-06: availability con available=false -> Booking responde 409 sin llamar a reserve
✔ CT-03: carrera — disponible al consultar, reserve -> 409 ROOM_UNAVAILABLE (Booking lo reenvía)
✔ CT-05: reserve de habitación inexistente -> 404 con estructura de error estable
ℹ tests 5  ℹ pass 5  ℹ fail 0
✔ CT-01..CT-06: inventory-api (src/inventory.js real) cumple el pact de booking-api
ℹ tests 1  ℹ pass 1  ℹ fail 0
EXIT=0
```

La salida del verificador lista las 7 interacciones con `has status code … (OK)`, `includes headers … (OK)` y `has a matching body (OK)`, seguidas de `Verification successful`.

| ID | Consumidor | Proveedor |
|---|---|---|
| CT-01 | PASS | PASS |
| CT-02 | PASS | PASS |
| CT-03 (+CT-03a) | PASS | PASS |
| CT-04 | PASS | PASS |
| CT-05 | PASS | PASS |
| CT-06 | PASS | PASS |

**Known defects (§8.3)**: ninguno afecta a la interfaz Booking→Inventory, así que no hay pruebas de contrato `todo` y **todas bloquean** (G3). D-08 (envelope inconsistente) y D-09 (passthrough) no son fallos del contrato: se contrata la forma **real** (sin `data`), y el passthrough es la razón por la que se fijan `error.code` y `error.message`.

## 6. Prueba de sensibilidad: el contrato detecta rupturas

Las mutaciones se hicieron sobre **copias** de `src/` en `/tmp/claude-1000/s/985209103594/scratchpad/contract-break/` (src/ sin tocar), usando `INT_SRC_DIR` (ya soportado por `service-harness.js`) y `NODE_PATH=<repo>/node_modules` para que la copia resuelva `express`. Evidencia: [`contract-break-demo.log`](contract-break-demo.log).

| Caso | Mutación | Comando | Resultado observado |
|---|---|---|---|
| P1 (proveedor, incompatible) | availability: `available` → `isAvailable` | `INT_SRC_DIR=…/p1 npm run test:contract:provider` | **FAIL**, exit 1 — CT-01, CT-03a y CT-06: `$ -> Actual map is missing the following keys: available` ("There were 3 pact failures") |
| P2 (proveedor, incompatible) | reserve: `status:"HELD"` → `"RESERVED"` | `INT_SRC_DIR=…/p2 npm run test:contract:provider` | **FAIL**, exit 1 — CT-04: `$.status -> Expected 'RESERVED' (String) to be equal to 'HELD' (String)` |
| C1 (consumidor, incompatible) | Booking llama a reserve con `PUT` en vez de `POST` | `INT_SRC_DIR=…/c1 CONTRACT_PACT_DIR=…/pacts-c1 npm run test:contract:consumer` | **FAIL**, exit 1 — 3/5 tests en rojo (CT-01+04, CT-03, CT-05): `Unexpected-Request … method: "PUT"` y `request was expected but not received`; CT-02 y CT-06 siguen en verde (no llaman a reserve) |
| P3 (proveedor, **compatible**) | availability añade `pricePerNight` | `INT_SRC_DIR=…/p3 npm run test:contract:provider` | **PASS**, exit 0 — los campos adicionales no rompen al consumidor |

`CONTRACT_PACT_DIR` evita que la demostración del consumidor sobrescriba `pacts/`; tras las demostraciones, el pact versionado sigue teniendo 7 interacciones y el mismo md5.

## 7. Compatibilidad y versionado

- **Rompe el contrato** (lo detecta la verificación): eliminar o renombrar `available`, `roomId` o `checkedAt`; cambiar el tipo de `available`; cambiar el formato de `checkedAt` fuera de ISO-8601 UTC; cambiar `reserved`/`status` o los `error.code` (`ROOM_NOT_FOUND`, `ROOM_UNAVAILABLE`); cambiar status HTTP (200/404/409); devolver algo que no sea `application/json`; mover la respuesta dentro de un envelope `data` (corregir D-08 en Inventory **es un cambio incompatible** para Booking).
- **No rompe**: añadir campos a las respuestas, cambiar el texto de `message`, aceptar cabeceras o body adicionales en la petición.
- **Regla de cambio** (estrategia §8.5): un cambio en un endpoint consumido por Booking exige regenerar el pact **en el mismo PR**. Un cambio incompatible requiere coordinar: primero Booking tolera ambas formas, luego se publica el nuevo pact y por último cambia Inventory.
- **Versión**: Pact spec V3; `providerVersion` = `package.json#version`. Sin broker, la versión efectiva del contrato es el commit que contiene `pacts/booking-api-inventory-api.json`.

## 8. Integración en CI/CD (para el especialista de pipeline; no se crea `.github/` aquí)

Gate **G3** (estrategia §8.6). Orden de pasos en un job `contract` (o en dos jobs `contract-consumer` → `contract-provider` con `needs:`):

1. `actions/setup-node` con `node-version: 20` (no usar la v12 del sistema).
2. `npm ci`.
3. `npm run test:contract:consumer`: genera `pacts/booking-api-inventory-api.json`. Si son jobs separados, subir `pacts/` como artifact.
4. `npm run test:contract:provider` (si es job separado: `needs: contract-consumer` y descargar el artifact `pacts/`).
5. Opcional (recomendado): `git diff --exit-code pacts/` para fallar si el pact regenerado difiere del versionado (alguien cambió Booking sin actualizar el contrato en el PR). El pact es determinista, así que este check es fiable.
6. Subir `pacts/` y los logs con `if: always()` (G6).

Prohibido en este job: `continue-on-error`, `|| true`. Los dos pasos fallan con exit code ≠ 0 (verificado en §6). No requiere red saliente (telemetría desactivada) ni puertos fijos (puertos libres del SO). Duración total ~3 s después de `npm ci`.

## 9. Limitaciones y mejoras

| # | Limitación | Impacto / mejora |
|---|---|---|
| L-1 | **Sin Pact Broker**: el pact es un archivo local; no hay `can-i-deploy`, ni matriz de versiones, ni verificación disparada por webhook. Monorepo: consumidor y proveedor se verifican en el mismo commit, así que no hay riesgo de desfase hoy. | Mejora: Pact Broker/PactFlow, `publishVerificationResult: true` con `providerVersion` = SHA de git y `can-i-deploy` como gate de despliegue (G7). |
| L-2 | **Pact 16.4.0 fijado** (no la última): 17.x exige Node ≥ 22 y 16.5.0 depende de `https-proxy-agent@9` (solo ESM), que con Node 20.6 falla con `ERR_REQUIRE_ESM` (observado). 16.4.0 declara `node >=20` y funciona. | Al subir el runtime a Node 22, actualizar a 17.x. `npm install` muestra un aviso `EBADENGINE` de `strip-json-comments@5.1.0` (dependencia de pino-pretty usada solo por su CLI, no en runtime): inocuo. |
| L-3 | `available` se contrata por **tipo** (boolean): un proveedor que devolviera `false` en el estado "disponible" pasaría la verificación. | Es el diseño recomendado de Pact (no sobre-especificar); el valor lo garantiza el state handler, que comprueba la precondición, y la regla funcional la cubre INT-01. |
| L-4 | CT-05 depende de un fixture (`race-router`) porque el proveedor real no puede producir "existe y luego no existe". | El stub está fuera del pact; la interacción contratada sí se verifica contra el proveedor real. |
| L-5 | Pact imprime `WARN … Existing pact is an older specification version (V3), and will be upgraded` al fusionar interacciones entre tests. | Aviso interno del core de Rust; el archivo final es V3 (`metadata.pactSpecification.version = 3.0.0`) y determinista. |
| L-6 | En `node:test` (Node 20.6) un hook `after` de nivel raíz **no se ejecuta** mientras haya un proceso hijo vivo (el runner espera a que se vacíe el event loop), así que el test del proveedor se bloqueaba (observado). | Setup y teardown dentro del propio test con `t.after`. Recomendación para el resto de suites: no usar `before`/`after` raíz con procesos hijos. |
| L-7 | Gateway y UI no tienen contratos (ver `contract-map.md` §3). | Fuera del mínimo del enunciado; el camino propuesto está documentado. |
| L-8 | `qa-deliverables/00-intake/traceability-matrix.md` sigue marcando CT-01..05 como NOT STARTED y cita `tests/contract/consumer/*.pact.test.js` / `tests/contract/provider/verify.test.js` (los nombres coinciden). | Actualización pendiente para el orquestador (no la hace este especialista). |
