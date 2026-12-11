# Reserva360 — Análisis del enunciado y del repositorio (Fase 1: Intake)

Fecha: 2026-12-10 · Fuentes: `docs/Enunciado_Proyecto_Final_Reserva360.docx` (leído completo), `README.md`, `package.json`, `package-lock.json`, `src/*.js`, `public/*`.
Regla aplicada: el código y el comportamiento observado son la fuente de verdad; las discrepancias con el enunciado/README se documentan, no se resuelven en silencio.

Leyenda de evidencia: **[VERIFICADO]** = observado ejecutando la app (Node v20.6.0, puertos 14001/14002/13000) · **[CÓDIGO]** = deducido leyendo el código, sin ejecutarlo · **[DOC]** = afirmado por el enunciado o el README.

---

## 1. Resumen del enunciado

El objetivo es diseñar e implementar una estrategia de QA (no desarrollar funcionalidad) para una app distribuida con 3 procesos Node/Express:

| Entregable | Mínimo exigido | Peso |
|---|---|---|
| Test Strategy (5.1) | ≥5 riesgos priorizados, niveles, herramientas, ambientes/datos, criterios de entrada, salida, suspensión y reanudación, Quality Gates y métricas | 15 % |
| Integración Booking↔Inventory (5.2) | ≥5 pruebas con comportamientos distintos (+ concurrencia, valorada) | 15 % |
| Contrato Booking (consumidor) → Inventory (proveedor) (5.3) | ≥5 contratos; método, ruta, parámetros, request/response, códigos HTTP y campos obligatorios; ejecutados en el pipeline | 15 % |
| UI E2E (5.4) | ≥5 escenarios; selectores mantenibles, datos controlados, sin esperas fijas | 15 % |
| Rendimiento k6 (5.5) | ≥4 escenarios (smoke, load, stress, spike o soak), thresholds, resultados, análisis y recomendaciones | 20 % |
| CI/CD (5.6) | GitHub Actions en PR→main y push→main; Quality Gates; artifacts; deploy opcional detrás de los gates | 15 % |
| Documentación y demo (6) | README, trazabilidad, evidencia de ejecuciones exitosas **y fallidas**, presentación | 5 % |

---

## 2. Requisitos identificados

### 2.1 Requisitos funcionales de la aplicación (comportamiento que se va a probar)

| ID | Requisito | Fuente | Evidencia |
|---|---|---|---|
| FR-01 | Listar habitaciones con datos iniciales: R101 y R102 disponibles, R103 no disponible | DOC + `src/inventory.js:5-12` | VERIFICADO |
| FR-02 | Detalle de habitación; 404 `ROOM_NOT_FOUND` si no existe | `inventory.js:13-17` | CÓDIGO |
| FR-03 | Consultar disponibilidad → 200 `{roomId, available, checkedAt}`; 404 si no existe | `inventory.js:18-22` | VERIFICADO |
| FR-04 | Reservar habitación en inventario → 200 `{roomId, reserved:true, status:"HELD"}`; 409 `ROOM_UNAVAILABLE`; 404 `ROOM_NOT_FOUND` | `inventory.js:23-29` | VERIFICADO (409) |
| FR-05 | Validar la solicitud de reserva: `customerName` string no vacío tras trim, `roomId` string, `nights` entero 1–30 → si no, 400 `VALIDATION_ERROR` **sin llamar a Inventory** | `booking.js:12-18` | CÓDIGO |
| FR-06 | Orquestar la reserva: GET availability → POST reserve → registrar → 201 `{data:{id:"B000n", customerName, roomId, nights, status:"CONFIRMED", createdAt}}` | `booking.js:20-41` | VERIFICADO |
| FR-07 | Propagar los errores de Inventory (404/409) con su status y cuerpo | `booking.js:23,30` | VERIFICADO |
| FR-08 | Si Inventory no responde → 503 `INVENTORY_SERVICE_UNAVAILABLE` y sin reserva creada | `booking.js:42-44` | VERIFICADO (inventario detenido) |
| FR-09 | Listar reservas `{data:[...]}` | `booking.js:10` | VERIFICADO |
| FR-10 | El gateway sirve la UI estática y enruta `/api/inventory/*` → Inventory y `/api/bookings/*` → Booking; responde 503 `UPSTREAM_UNAVAILABLE` si el servicio upstream está caído; `/api/health` | `src/gateway.js` | VERIFICADO |
| FR-11 | UI: muestra tarjetas con "Disponible"/"No disponible"; el select solo ofrece habitaciones disponibles; al enviar muestra "Reserva B000n confirmada correctamente." y recarga habitaciones y reservas; muestra el mensaje de error de la API | `public/app.js` | CÓDIGO |
| FR-12 | Datos en memoria; se restablecen al reiniciar los procesos | DOC + código | CÓDIGO |

### 2.2 Requisitos no funcionales

| ID | Requisito | Fuente |
|---|---|---|
| NFR-01 | Rendimiento en el escenario de carga: `http_req_failed < 1 %`, p95 de GET < 800 ms, p95 del flujo de reserva < 1500 ms (objetivos de laboratorio) | Enunciado 5.5 |
| NFR-02 | Consistencia ante concurrencia: no deben crearse reservas inconsistentes en un doble intento | Enunciado 5.2 (valorado) |
| NFR-03 | Degradación controlada ante la caída de Inventory | Enunciado 5.2 |
| NFR-04 | Compatibilidad de interfaces entre Booking e Inventory (contratos) | Enunciado 5.3 |
| NFR-05 | Reproducibilidad: Node ≥ 20, instalación reproducible (`npm ci`) y ejecución en CI | Enunciado 5.6, 10 |
| NFR-06 | Calidad de las pruebas: aserciones reales, independencia, selectores mantenibles, sin esperas fijas | Enunciado 5.4, 7, 9 |
| NFR-07 | Seguridad: **el enunciado no define requisitos de seguridad.** Solo exige no usar datos reales ni probar contra producción. Los hallazgos de seguridad (D-06, D-13) se reportan como observaciones, no como requisitos. | — |

### 2.3 Requisitos de entregable
DEL-01 Test Strategy · DEL-02 Integración · DEL-03 Contrato · DEL-04 UI · DEL-05 k6 · DEL-06 CI/CD · DEL-07 README · DEL-08 Evidencia de runs exitosos y fallidos · DEL-09 Presentación (fuera del alcance de la automatización).

---

## 3. Componentes y mapa de servicios

| Componente | Archivo | Puerto (variable de entorno) | Responsabilidad real | Depende de |
|---|---|---|---|---|
| Inventory API | `src/inventory.js` | 4001 (`INVENTORY_PORT`) | Mantener las habitaciones en un array en memoria, consultar disponibilidad y marcar como no disponible (`HELD`) | — |
| Booking API | `src/booking.js` | 4002 (`BOOKING_PORT`) | Validar, orquestar las 2 llamadas a Inventory y guardar reservas en memoria | Inventory (`INVENTORY_URL`, `fetch` global ⇒ Node ≥18) |
| Gateway + UI | `src/gateway.js`, `public/` | 3000 (`PORT`) | Servir los archivos estáticos y hacer de proxy transparente (status + body) | Inventory (`INVENTORY_URL`), Booking (`BOOKING_URL`) |
| Lanzador | `src/dev.js` | — | Lanza los 3 procesos hijo; no espera a que estén listos ni los reinicia | — |

Dependencias de ejecución: `express ^4.21.2` (única dependencia). No hay base de datos, colas, autenticación ni configuración `.env`.

Flujo real: Navegador → `POST /api/bookings/bookings` (gateway) → `POST /bookings` (Booking) → `GET /rooms/:id/availability` + `POST /rooms/:id/reserve` (Inventory). *Discrepancia D-12:* el enunciado dice que "el frontend llama a Booking API", pero en realidad lo hace a través del gateway.

---

## 4. Inventario compartido de APIs (baseline para integración, contrato, UI y k6)

> Este inventario es la referencia única. Ningún especialista debe redefinirlo. Sin autenticación en ningún endpoint.

### Inventory API (proveedor)
| Método y ruta | Request | Respuestas observadas o del código | Efecto lateral |
|---|---|---|---|
| GET `/health` | — | 200 `{service:"inventory-api", status:"UP"}` | — |
| GET `/rooms` | — | 200 `{data: Room[]}` · Room = `{id, name, type, pricePerNight, capacity, available}` | — |
| GET `/rooms/:id` | — | 200 `{data: Room}` · 404 `{error:{code:"ROOM_NOT_FOUND", message}}` | — |
| GET `/rooms/:id/availability` | — | 200 `{roomId, available:boolean, checkedAt:ISO}` (**sin envelope `data`**) · 404 `ROOM_NOT_FOUND` | — |
| POST `/rooms/:id/reserve` | sin body | 200 `{roomId, reserved:true, status:"HELD"}` (**sin `data`**) · 409 `ROOM_UNAVAILABLE` · 404 `ROOM_NOT_FOUND` | `available=false`, **irreversible** sin reiniciar el proceso |

Endpoints que Booking consume (alcance de los contratos): **solo** `GET /rooms/:id/availability` y `POST /rooms/:id/reserve`.

### Booking API
| Método y ruta | Request | Respuestas |
|---|---|---|
| GET `/health` | — | 200 `{service:"booking-api", status:"UP"}` |
| GET `/bookings` | — | 200 `{data: Booking[]}` |
| POST `/bookings` | `{customerName:string, roomId:string, nights:int 1-30}` | 201 `{data: Booking}` · 400 `VALIDATION_ERROR` · 404/409 reenviados desde Inventory · 503 `INVENTORY_SERVICE_UNAVAILABLE` |

Modelo de error común: `{error:{code:string, message:string}}`. **Excepciones:** el JSON malformado devuelve una página HTML 400 de Express (D-03), y una ruta inexistente devuelve una página HTML 404 de Express.

### Gateway (:3000)
Rutas documentadas en el README: `GET /api/inventory/rooms`, `/rooms/:id`, `/rooms/:id/availability`, `POST /api/inventory/rooms/:id/reserve`, `GET|POST /api/bookings/bookings`, `GET /api/health`.
Comportamiento real adicional [VERIFICADO]: hace proxy de **cualquier** subruta (`/api/inventory/health` → 200), `/api/inventory` y `/api/bookings` sin subruta → HTML 404, upstream caído → 503 `UPSTREAM_UNAVAILABLE`. `/api/health` solo informa del propio gateway.

### Arranque y health
- `npm start` (`node src/dev.js`) → puertos 3000/4001/4002.
- Procesos individuales: `npm run start:inventory|start:booking|start:gateway` con las variables de entorno de la tabla de la sección 3. **Permite levantar instancias aisladas en otros puertos** (verificado con 14001/14002/13000).
- Readiness: hacer polling de `GET /health` (4001, 4002) y `GET /api/health` (3000).

---

## 5. Hallazgos y discrepancias (defectos candidatos)

| ID | Hallazgo | Evidencia | Impacto en QA |
|---|---|---|---|
| D-01 | El `node` por defecto de la máquina es **v12.22.9** (`typeof fetch === "undefined"`). Booking cae en el `catch` ⇒ **toda reserva devolvería 503**. Hay v20.6.0 disponible en nvm. | VERIFICADO (versión/fetch); efecto sobre Booking deducido del CÓDIGO | Riesgo de entorno crítico: hay que fijar Node 20 en local, CI y README (`.nvmrc`/`engines`) |
| D-02 | `roomId: ""` pasa la validación ⇒ Inventory devuelve un 404 HTML ⇒ `.json()` lanza ⇒ **503 `INVENTORY_SERVICE_UNAVAILABLE`** en lugar de 400 | VERIFICADO | Defecto funcional: un error del cliente se reporta como caída del servicio (y además llama a Inventory) |
| D-03 | JSON malformado ⇒ 400 HTML de Express, no el modelo `VALIDATION_ERROR` | VERIFICADO | Inconsistencia del modelo de error |
| D-04 | `fetch` **sin timeout** en Booking→Inventory y también en Gateway→servicios: si la dependencia se cuelga (sin caerse), la petición queda bloqueada indefinidamente | **VERIFICADO** 2026-12-10 (RES-02a Booking, RES-02c gateway) | KNOWN DEFECT; resiliencia y rendimiento |
| D-05 | Sin compensación: si `reserve` se aplica pero su respuesta se pierde, Booking responde 503 y la habitación queda `HELD` sin reserva; el reintento del cliente recibe 409 | **VERIFICADO** 2026-12-10 (RES-05b) | KNOWN DEFECT; inconsistencia entre servicios |
| D-06 | **XSS almacenado**: `customerName` se interpola con `innerHTML` (`public/app.js:31`); la API acepta `<b>x</b>` | **VERIFICADO** en API y en navegador (SEC-01, Playwright, 2026-12-10) | Seguridad (observación; no es un requisito del enunciado) |
| D-07 | `/api/health` responde UP aunque Inventory esté caído | VERIFICADO | El healthcheck no sirve como readiness del sistema completo |
| D-08 | Envelope inconsistente: `/rooms` y `/rooms/:id` usan `{data}`; `availability` y `reserve` no | VERIFICADO | Los contratos deben reflejar la forma real, no la "ideal" |
| D-09 | Booking reenvía status y body de Inventory tal cual (passthrough) | CÓDIGO + VERIFICADO (404) | Acoplamiento: cualquier error del proveedor llega al cliente; es justo lo que deben fijar los contratos |
| D-10 | La UI exige `minlength=2` pero la API acepta 1 carácter; la UI usa validación nativa HTML5 (mensaje del navegador, que depende del locale) | CÓDIGO | UI-04 debe comprobar `validity`/`validationMessage` o el mensaje de la API, no un texto fijo del navegador |
| D-11 | No hay endpoint de reset/release; solo 2 habitaciones reservables ⇒ tras 2 reservas todo da 409 | VERIFICADO | Aislamiento por reinicio de procesos/puertos; el flujo de reserva en k6 generará sobre todo 409 (ver Q-04) |
| D-12 | El enunciado dice "el frontend llama a Booking API"; en realidad va a través del gateway | CÓDIGO | Solo documental |
| D-13 | El gateway expone públicamente `POST /api/inventory/rooms/:id/reserve`: se puede bloquear una habitación sin crear reserva | CÓDIGO + README | Riesgo de integridad y seguridad (observación) |
| D-14 | **RESUELTO 2026-12-10** (repo con commits y remoto `origin/main`, `.github/` y scripts de test creados). Estado inicial: repositorio git **sin commits ni remoto**; no existe `.github/`; no hay scripts de test; `.idea/` no está en `.gitignore`; `.gitignore` ignora `artifacts/` y `.claude` | VERIFICADO | El CI requiere un repositorio en GitHub (Q-01); evitar `artifacts/` como carpeta de reportes versionados |
| D-15 | `dev.js` no espera readiness ni reinicia hijos; si un hijo muere, el resto sigue | CÓDIGO | CI/UI necesitan esperar el health de los 3 puertos |
| D-16 | Concurrencia: 5 POST simultáneos sobre R102 ⇒ 1×201 + 4×409 y 1 sola reserva | VERIFICADO | Comportamiento correcto hoy (Node es monohilo y `reserve` es atómico); conviene fijarlo con una prueba de regresión |
| D-17 | `booking.js` e `inventory.js` no exportan `app` y ejecutan `listen` al importarse | CÓDIGO | Las pruebas deben levantar procesos reales (no hace falta Supertest in-process ni refactorizar) |
| D-18 | Tras un error de reserva (p. ej. 409 porque otro cliente la tomó), la UI no recarga habitaciones: la habitación sigue "Disponible" y seleccionable hasta recargar la página (`public/app.js` solo llama a `loadRooms` tras éxito) | **VERIFICADO** 2026-12-10 (UI known defect D-18) | KNOWN DEFECT (UX/consistencia), registrado a petición del usuario |
| D-19 | Estado en memoria no coordinado: si se reinicia **solo** Inventory, las habitaciones vuelven a estar disponibles mientras Booking conserva sus reservas ⇒ se puede confirmar una 2ª reserva de la misma habitación | **VERIFICADO** 2026-12-10 (RES-04c) | KNOWN DEFECT; limitación de la arquitectura en memoria (FR-12) |

---

## 6. Riesgos de calidad priorizados

| ID | Riesgo | P | I | Prioridad | Mitigación (nivel) |
|---|---|---|---|---|---|
| R-01 | Doble reserva o estado inconsistente entre Booking e Inventory (D-05, D-16) | M | A | **Alta** | INT concurrencia + INT de no persistencia ante fallo |
| R-02 | Cambio de forma en la respuesta de Inventory que rompe a Booking (envelope sin `data`, passthrough) (D-08, D-09) | M | A | **Alta** | Contratos CT-01..05 en CI |
| R-03 | Caída o lentitud de Inventory que deja Booking sin respuesta o con reservas fantasma (D-04) | M | A | **Alta** | INT-05 (caída), resiliencia (latencia, timeout) |
| R-04 | Validación incompleta: error del cliente reportado como 503 (D-02, D-03) | A (confirmado) | M | **Alta** | INT-04 + casos negativos extra |
| R-05 | Entorno con Node < 20 rompe Booking en silencio (D-01) | A (confirmado en local) | A | **Alta** | Fijar Node 20 en CI y documentarlo; smoke previo |
| R-06 | La UI permite seleccionar una habitación no disponible o no se refresca tras reservar | B | A | Media | UI-02, UI-05 |
| R-07 | Degradación de latencia o errores bajo carga y contención por las 2 habitaciones (D-11) | M | M | Media | k6 smoke, load, stress y spike/soak |
| R-08 | Pruebas no aisladas por el estado en memoria compartido ⇒ resultados intermitentes (D-11) | A | M | Media | Una instancia por suite/test en puertos dedicados; reinicio entre suites |
| R-09 | XSS por `innerHTML` y reserva directa a través del gateway (D-06, D-13) | M | M | Media (fuera de los mínimos) | Documentar; UI opcional con payload sintético inocuo |
| R-10 | El pipeline no bloquea ante fallos (gates mal configurados) | M | A | Alta | Run fallido intencional como evidencia (DEL-08) |

---

## 7. Pruebas existentes vs. faltantes

**Existentes: ninguna.** No hay directorios de test, dependencias de test, scripts `test*`, configuraciones de Playwright/Pact/k6 ni workflows CI. El README lo confirma ("no se incluyen pruebas automatizadas ni pipeline CI/CD").

**Faltantes: todas las suites del enunciado (ver la matriz de trazabilidad).** Herramientas disponibles en la máquina: Node v20.6.0 (nvm; v12 por defecto), **k6 v2.4.0**, Docker. Ni Playwright ni Pact están instalados.

---

## 8. Supuestos y preguntas abiertas

Supuestos (se aplican si no se indica lo contrario):
- A-1 No se modifica el código de negocio (`src/`, `public/`). Los defectos D-xx se documentan y, cuando procede, se cubren con pruebas que fallan o se marcan como "known defect" (decisión en Q-03).
- A-2 Las pruebas levantan procesos reales con puertos dedicados mediante variables de entorno (sin reset endpoint).
- A-3 Herramientas propuestas: `node:test` o Jest + `fetch` nativo (integración), Pact JS (contrato), `@playwright/test` (UI), k6 (rendimiento) y GitHub Actions.

**OPEN QUESTIONS**
- Q-01 **RESUELTA**: el usuario creó el remoto e hizo commit y push; runs de GitHub Actions #2 (verde) y #3 (rojo intencional) en `06-cicd/evidence/`.
- Q-02 Herramienta de contratos: ¿**Pact** (recomendado: consumer-driven, verificación del proveedor separada) u OpenAPI + JSON Schema?
- Q-03 Ante defectos reales (D-02, D-03), ¿preferís pruebas que fallen (y por tanto bloqueen el pipeline) o pruebas marcadas como "known defect" con un ticket documentado? ¿Se permite corregir la app?
- Q-04 k6 y el flujo de reserva: con solo 2 habitaciones, ¿aceptáis tratar el 409 como respuesta esperada (`expectedStatuses`) en la contención, o preferís un escenario de reserva acotado que reinicie el inventario entre iteraciones o runs?
- Q-05 ¿El despliegue a un ambiente de demo está dentro del alcance? Es opcional y requiere destino y aprobación.
- Q-06 **Parcial**: devDependencies (Pact 16.4.0, Playwright 1.66.0) y scripts añadidos con aprobación; `.nvmrc` pendiente.
- Q-07..Q-09 y el riesgo R-11 se añadieron en la estrategia (`01-strategy/test-strategy.md` §4 y §10.2). Estado de todas las preguntas: `FINAL-REPORT.md` §7.

---

## 9. Baseline del repositorio y comandos

```bash
nvm use 20            # obligatorio: el node por defecto es v12 (D-01)
npm ci                # el lockfile v3 existe
npm start             # 3000/4001/4002
# instancias aisladas (verificado):
INVENTORY_PORT=14001 node src/inventory.js
BOOKING_PORT=14002 INVENTORY_URL=http://localhost:14001 node src/booking.js
PORT=13000 INVENTORY_URL=http://localhost:14001 BOOKING_URL=http://localhost:14002 node src/gateway.js
```
Estado de las pruebas: **NOT RUN** (no existen).
