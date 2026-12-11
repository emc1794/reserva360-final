# Reserva360 — Test Strategy (entregable 5.1)

| Campo | Valor |
|---|---|
| Versión | 1.0 (borrador para aprobación) · 2026-12-10 |
| Fuentes | `docs/Enunciado_Proyecto_Final_Reserva360.docx`, `qa-deliverables/00-intake/assignment-analysis.md`, `qa-deliverables/00-intake/traceability-matrix.md`, `README.md`, `package.json`, `src/*.js`, `public/*` |
| Decisiones del usuario aplicadas | **Q-02 resuelta**: contratos con Pact (consumer-driven; Booking consumidor, Inventory proveedor; verificación contra Inventory real). **Q-03 resuelta**: los defectos reales D-02, D-03, D-04, D-06, D-07 y D-13 se gestionan como **KNOWN DEFECT** (pruebas documentadas con su ID de defecto, no bloquean el pipeline, la app no se corrige). Q-01, Q-04, Q-05 y Q-06 siguen **abiertas** y se tratan como supuestos marcados. |
| IDs reutilizados | FR-xx / NFR-xx / DEL-xx (requisitos), D-xx (hallazgos), R-xx (riesgos), Q-xx (preguntas), INT/CT/UI/PERF/RES/CI (pruebas): definidos en el intake. Esta estrategia **no** redefine el inventario de APIs (intake §4); lo usa como referencia única. |
| Estado de ejecución | Documento escrito antes de implementar las suites (2026-12-10). **Actualizado tras la ejecución:** los resultados reales están en `qa-deliverables/02..07/*-report.md`, la evidencia de GitHub Actions en `06-cicd/evidence/` y el balance en `FINAL-REPORT.md`. Las secciones de diseño se mantienen; se corrigieron IDs, gates y estados que ya no eran ciertos. |
| Normas | El enfoque se inspira en prácticas de ISTQB / ISO/IEC/IEEE 29119 (riesgo, criterios de entrada/salida). **No se declara conformidad** con ninguna norma. |

---

## 1. Propósito, contexto del sistema y objetivos de calidad

### 1.1 Propósito
Definir **qué** se prueba de Reserva360, **a qué nivel**, **con qué herramientas**, **en qué orden de prioridad** y **con qué criterios objetivos** se decide que una versión puede integrarse en `main`. El documento guía a los especialistas (integración, contrato, UI, k6, resiliencia, CI/CD) y es la base de la trazabilidad riesgo → prueba → evidencia → Quality Gate que exige el enunciado (§7).

### 1.2 Contexto
Reserva360 es una aplicación académica distribuida en 3 procesos Node.js/Express (única dependencia de ejecución: `express ^4.21.2`), con estado **en memoria**, **sin autenticación**, sin base de datos y sin pruebas ni pipeline previos (README: "no se incluyen pruebas automatizadas ni pipeline CI/CD"). El objetivo del proyecto es la estrategia y automatización de QA, no desarrollar funcionalidad (enunciado §1).

### 1.3 Objetivos de calidad

| ID | Objetivo | Por qué importa | Cómo se mide |
|---|---|---|---|
| QO-01 | Ninguna reserva confirmada sin que Inventory haya pasado la habitación a no disponible, y ninguna habitación reservada dos veces | Es la regla de negocio central; un fallo aquí produce overbooking | INT-01, INT-02, INT-05, INT-06 en verde |
| QO-02 | Booking e Inventory siguen siendo compatibles en cada cambio | Booking depende de la forma exacta de 2 respuestas de Inventory y reenvía sus errores tal cual (D-08, D-09) | CT-01..05: pact generado + verificación del proveedor en verde |
| QO-03 | Los fallos se comunican de forma controlada (códigos y modelo `{error:{code,message}}`) | El cliente/UI depende de `error.message` para informar al usuario (`public/app.js:9`) | INT-03, INT-04, INT-05, UI-04 |
| QO-04 | Los recorridos críticos de la UI funcionan de punta a punta | Es lo que ve el usuario; la UI depende de gateway + 2 servicios | UI-01..05 en verde |
| QO-05 | Latencia y tasa de error dentro de objetivos de laboratorio bajo la carga esperada | Requisito NFR-01 del enunciado | k6: `http_req_failed < 1 %`, p95 GET < 800 ms, p95 reserva < 1500 ms (load) |
| QO-06 | Ningún cambio llega a `main` si falla una suite obligatoria o el smoke de rendimiento | Requisito 5.6 del enunciado | Workflow que falla (run rojo de evidencia) y bloquea el merge |

---

## 2. Alcance

### 2.1 Dentro de alcance

| Ámbito | Comportamiento incluido | Requisitos |
|---|---|---|
| Inventory API (:4001) | `GET /rooms`, `GET /rooms/:id`, `GET /rooms/:id/availability`, `POST /rooms/:id/reserve`, `GET /health` | FR-01..04 |
| Booking API (:4002) | `POST /bookings` (validación + orquestación + propagación de errores + 503), `GET /bookings`, `GET /health` | FR-05..09 |
| Colaboración Booking → Inventory | Las 2 llamadas reales (`availability` y `reserve`), su orden, sus errores y la concurrencia | FR-06..08, NFR-02, NFR-03 |
| Contrato Booking (consumidor) ↔ Inventory (proveedor) | Solo los 2 endpoints que Booking consume: `GET /rooms/:id/availability` y `POST /rooms/:id/reserve` | NFR-04 |
| Gateway + UI (:3000) | Servido de la UI, proxy `/api/inventory/*` y `/api/bookings/*`, `GET /api/health`, recorridos de usuario | FR-10, FR-11 |
| Rendimiento | Flujo de consulta y de reserva a través de los endpoints existentes, en entorno local/CI efímero | NFR-01 |
| Resiliencia | Caída de Inventory (obligatoria vía INT-05); lentitud de Inventory y recuperación (opcional) | NFR-03 |
| CI/CD | GitHub Actions en PR→`main` y push→`main`, Quality Gates, artifacts | NFR-05, DEL-06 |

### 2.2 Fuera de alcance (y por qué)

| Elemento | Motivo |
|---|---|
| Desarrollo o corrección de funcionalidad de negocio | Enunciado §1; supuesto A-1. Los defectos se documentan como KNOWN DEFECT (Q-03 resuelta, ver §8.3). |
| Pruebas unitarias como entregable | No exigidas por el enunciado; el código no expone funciones (D-17, `listen` al importar). Ver §5.1. |
| Autenticación, autorización, multiusuario | No existen en el sistema. |
| Persistencia, backups, migraciones | Estado en memoria por diseño (FR-12). |
| Pruebas de seguridad formales (pentest, DAST, SAST) | El enunciado no define requisitos de seguridad (NFR-07). D-06 y D-13 se registran como observaciones (§5.7). |
| Compatibilidad cross-browser / móvil, accesibilidad completa | No exigido. La UI se prueba en Chromium; ampliar es una decisión abierta (Q-08). |
| Carga contra entornos compartidos o productivos | Prohibido por el enunciado (§5.5, §10). Solo instancias locales o efímeras de CI. |
| Capacidad productiva real | Los thresholds son "objetivos de laboratorio, no una garantía de capacidad productiva" (enunciado §5.5). |
| Despliegue a un ambiente de demo | Opcional; depende de Q-05. |
| Presentación (DEL-09) | No es automatizable. |

---

## 3. Arquitectura y recorridos críticos (evidencia del repositorio)

### 3.1 Componentes

```
Navegador ──HTTP──► Gateway + UI (src/gateway.js, public/*)  :3000 (PORT)
                       │  /api/inventory/*  ──proxy──►  Inventory API (src/inventory.js) :4001 (INVENTORY_PORT)
                       │  /api/bookings/*   ──proxy──►  Booking API   (src/booking.js)   :4002 (BOOKING_PORT)
                       │                                     │ fetch global (requiere Node ≥ 18; el proyecto exige ≥ 20)
                       │                                     ├─► GET  {INVENTORY_URL}/rooms/:id/availability
                       │                                     └─► POST {INVENTORY_URL}/rooms/:id/reserve
src/dev.js lanza los 3 procesos (no espera readiness ni reinicia hijos, D-15)
```

Hechos del código que condicionan la estrategia:

| Hecho | Evidencia | Consecuencia para las pruebas |
|---|---|---|
| Estado en arrays en memoria; `reserve` es irreversible sin reiniciar | `inventory.js:5-9,27`; no hay endpoint de reset (D-11) | Aislamiento por **reinicio de procesos** (§6.3) |
| Solo 2 habitaciones reservables (R101, R102) | `inventory.js:6-8` | Tras 2 reservas todo da 409: condiciona UI y k6 (Q-04) |
| Puertos y URL configurables por variables de entorno | `inventory.js:31`, `booking.js:5,47`, `gateway.js:5-6,33` | Cada suite levanta su propia instancia en puertos dedicados |
| `booking.js`/`inventory.js` no exportan `app` | D-17 | Pruebas a nivel de proceso HTTP real (no in-process) |
| Validación inline en el handler | `booking.js:13-18` | Sin unidad aislable sin refactor (§5.1) |
| Booking reenvía status + body de Inventory si `!ok` | `booking.js:23,30` (D-09) | Los errores del proveedor son parte del contrato público |
| `availability` y `reserve` responden **sin** envelope `data` | `inventory.js:21,28` (D-08) | Los contratos fijan la forma real |
| `fetch` sin timeout | `booking.js:21,28` (D-04) | Riesgo de bloqueo ante Inventory lento (RES-01) |
| Cualquier excepción en la orquestación → 503 | `booking.js:42-44` | Errores del cliente pueden enmascararse como 503 (D-02) |
| `/api/health` del gateway no consulta upstreams | `gateway.js:31` (D-07) | Readiness = health de **los 3** puertos |
| La UI interpola datos con `innerHTML` | `public/app.js:19,31` (D-06) | Observación de seguridad |

### 3.2 Recorridos críticos de negocio

| ID | Recorrido | Pasos reales | Puntos de fallo | Riesgos | Niveles que lo cubren |
|---|---|---|---|---|---|
| J-01 | Consultar habitaciones | UI → `GET /api/health` → `GET /api/inventory/rooms` → tarjetas + `<select>` solo con disponibles | Gateway/Inventory caídos; filtro de disponibles | R-06, R-11 | UI-01, UI-02, PERF |
| J-02 | Reservar habitación disponible | UI → `POST /api/bookings/bookings` → Booking valida → `GET availability` → `POST reserve` → `bookings.push` → 201 → UI recarga | Orden de llamadas, estado inconsistente, refresco UI | R-01, R-02, R-06 | INT-01, CT-01, CT-04, UI-03, UI-05, PERF |
| J-03 | Reserva rechazada (no disponible / inexistente) | Booking → `availability` 200 `available:false` → **409 propio de Booking**; o 404 de Inventory **reenviado** | Mensajes y códigos incorrectos | R-02, R-04 | INT-02, INT-03, CT-02, CT-03, CT-05 |
| J-04 | Solicitud inválida | Booking → 400 `VALIDATION_ERROR` sin llamar a Inventory; en UI, validación nativa HTML5 antes del envío (D-10) | Validación incompleta (D-02, D-03) | R-04 | INT-04, INT-07, UI-04 |
| J-05 | Inventory no disponible | `fetch` lanza → 503 `INVENTORY_SERVICE_UNAVAILABLE`, sin reserva | Reserva fantasma, bloqueo sin timeout (D-04) | R-03 | INT-05, RES-01 |
| J-06 | Doble intento simultáneo | N `POST /bookings` sobre la misma habitación → 1×201 + (N-1)×409 (D-16, VERIFICADO manualmente) | Doble reserva | R-01 | INT-06 |

Matiz relevante para J-03/J-06: con una habitación ya no disponible, el 409 lo **construye Booking** (`booking.js:25`) y no se llama a `reserve`; en una carrera, las N peticiones pueden ver `available:true` y el 409 llega **reenviado desde `reserve`** (`inventory.js:26` → `booking.js:30`). Ambos cuerpos tienen hoy la misma forma, pero vienen de rutas de código distintas: por eso se cubren con INT-02 (ruta propia) e INT-06 + CT-03 (ruta reenviada).

---

## 4. Registro de riesgos

Escala: Probabilidad (P) e Impacto (I) en Baja/Media/Alta. **Prioridad = combinación P×I**: Alta si ambos ≥ Media y al menos uno Alto, o si el defecto ya está confirmado con impacto ≥ Medio; Media si ambos son Medios o uno Alto y otro Bajo; Baja en el resto. La prioridad determina el orden de implementación, la profundidad de prueba y qué suite actúa como gate bloqueante.

| ID | Modo de fallo | P | I | Prioridad | Justificación | Mitigación (nivel) | Verificación (pruebas / evidencia) |
|---|---|---|---|---|---|---|---|
| R-01 | Doble reserva o estado inconsistente entre Booking e Inventory (reserva sin `HELD`, `HELD` sin reserva) | M | A | **Alta** | Rompe la regla de negocio central (overbooking). Hoy correcto por el modelo monohilo (D-16), pero sin red de seguridad; D-05 sin compensación | Integración con aserciones de estado en **ambos** servicios + concurrencia | INT-01, INT-02, INT-05, INT-06: estado de `GET /rooms/:id` y `GET /bookings` antes/después |
| R-02 | Cambio en la forma de respuesta de Inventory que rompe a Booking o a sus clientes (envelope, `available`, `error.code`) | M | A | **Alta** | Booking lee `availability.available` y reenvía los errores tal cual (D-08, D-09); cualquier cambio rompe en silencio | Contrato consumer-driven en cada PR | CT-01..05: pact + verificación del proveedor en el pipeline |
| R-03 | Inventory caído o lento deja a Booking sin respuesta o con reservas fantasma | M | A | **Alta** | No hay timeout (D-04): una caída da 503, pero un cuelgue bloquea la petición indefinidamente | Integración (caída) + resiliencia acotada (latencia) | INT-05 (503 + sin reserva); RES-01 (tiempo máximo observado con un límite en el cliente de prueba) |
| R-04 | Validación incompleta: un error del cliente se reporta como 503 o con un formato no estándar | **A (confirmado)** | M | **Alta** | D-02 VERIFICADO (`roomId:""` → 503); D-03 VERIFICADO (JSON malformado → 400 HTML) | Casos negativos en integración y UI | INT-04 (400 + 0 llamadas a Inventory), INT-07 y INT-08 (KNOWN DEFECT D-02, D-03), UI-04 |
| R-05 | Entorno con Node < 20 hace que Booking devuelva 503 en todas las reservas | **A (confirmado en local)** | A | **Alta** | Node por defecto de la máquina = v12 sin `fetch` (D-01) | Fijar Node 20 en CI (`actions/setup-node`) y localmente (`.nvmrc`, Q-06); comprobación previa | Gate G1: paso `node -v` + readiness; primer test de cada suite falla rápido si Node < 20 |
| R-06 | La UI permite elegir una habitación no disponible o no se refresca tras reservar | B | A | Media | La lógica es simple (`app.js:21`, `app.js:59`), pero un fallo es visible para el usuario y provoca reservas rechazadas | UI E2E | UI-02, UI-05 |
| R-07 | Degradación de latencia o errores bajo carga; contención en 2 habitaciones | M | M | Media | Proceso único por servicio, doble salto de red (gateway → booking → inventory); D-11 hace que la mayoría de reservas sean 409 | k6 smoke, load, stress y spike/soak | PERF-*: resumen JSON, thresholds, análisis |
| R-08 | Pruebas intermitentes o dependientes del orden por el estado compartido en memoria | A | M | Media | Sin reset (D-11); una reserva en un test cambia el resultado del siguiente | Instancia nueva por suite/archivo; datos controlados; sin esperas fijas | Métrica de flakiness (§9); ejecución repetida de cada suite (§8.4) |
| R-09 | XSS almacenado vía `customerName`; bloqueo de habitaciones a través de `POST /api/inventory/rooms/:id/reserve` expuesto por el gateway | M | M | Media (fuera de los mínimos) | D-06 (API verificada, render no verificado), D-13 (código + README). Sin requisito de seguridad en el enunciado | Observación documentada; prueba opcional con payload inocuo | SEC-01, SEC-02 (opcionales, no bloqueantes) |
| R-10 | El pipeline no bloquea ante fallos (gates mal configurados, `continue-on-error`, exit codes ignorados) | M | A | **Alta** | Sin gates reales el resto de la estrategia no protege `main`; el enunciado exige evidencia de runs fallidos | Diseño de gates por exit code; run rojo intencional | CI-01: un run verde y un run rojo por suite obligatoria fallida y por threshold de smoke incumplido |
| R-11 | El gateway enruta mal o enmascara errores del upstream (status/body alterados, 503 `UPSTREAM_UNAVAILABLE`) | B | M | Baja | Proxy transparente verificado manualmente; la UI lo ejercita en todos los recorridos | Cobertura indirecta por UI; prueba directa opcional | UI-01..05 (indirecto); RES-03 opcional (FR-10, hoy sin prueba directa) |

Orden de implementación derivado: R-05 (prerrequisito de todo) → R-01/R-03/R-04 (integración) → R-02 (contrato) → R-10 (pipeline) → R-06 (UI) → R-07 (k6) → R-08 transversal → R-09/R-11 opcionales.

---

## 5. Enfoque por nivel de prueba

Distinción de niveles aplicada:
- **Integración**: comprueba el **comportamiento** de la colaboración real Booking ↔ Inventory a través de la frontera HTTP (estado, efectos laterales, orden y número de llamadas, manejo de fallos). Procesos reales, sin mocks del proveedor.
- **Contrato**: comprueba la **compatibilidad** de la interfaz (método, ruta, parámetros, estructura de request/response, códigos HTTP, campos obligatorios y tipos) entre lo que el consumidor espera y lo que el proveedor entrega, cada lado por separado. No valida reglas de negocio de punta a punta.
- **UI/E2E**: recorridos de usuario en el navegador sobre el sistema completo (UI + gateway + 2 servicios).
- **Rendimiento**: latencia, throughput y tasa de error bajo un modelo de carga.
- **Resiliencia**: comportamiento ante fallos o degradación de dependencias, de forma acotada.

### 5.1 Unitarias

| Aspecto | Decisión |
|---|---|
| Qué | Nada como entregable obligatorio. La única lógica candidata es la validación de `POST /bookings` (`booking.js:13-14`) y el formato del ID `B0001`. |
| Por qué | El enunciado no exige unitarias; la lógica está inline en handlers y los módulos ejecutan `listen` al importarse (D-17). Extraerla exige modificar código de negocio (contra A-1). Las reglas de validación se cubren por completo y de forma barata en integración (INT-04, INT-07), en < 1 s por caso. |
| Escenarios (solo si en el futuro se aprobara un refactor; hoy descartado por Q-03) | `validateBooking`: `nights` 0/1/30/31/2.5/"2"; `customerName` `"  "`; `roomId` ausente o `""`. |
| Herramienta | `node:test` (incluido en Node 20). |
| Criterio de aceptación | No aplica salvo aprobación de refactor; en ese caso, 100 % de las ramas de validación cubiertas. |

### 5.2 Integración (mínimo 5; se proponen 5 obligatorias + 2 valoradas/extra)

| Aspecto | Detalle |
|---|---|
| Qué | La colaboración Booking → Inventory con **procesos reales** en puertos dedicados, llamando a Booking directamente (:puerto de Booking), y verificando el estado resultante en **ambos** servicios. |
| Por qué | Cubre R-01, R-03, R-04 (alta prioridad) y los 5 comportamientos exigidos en el enunciado §5.2. Es el nivel más barato que observa efectos laterales reales entre servicios. |
| Cómo se observa "sin invocar Inventory" | Proxy espía HTTP entre Booking e Inventory (`INVENTORY_URL` → proxy → Inventory) que cuenta peticiones por método y ruta (`tests/support/spy-proxy.js`, propuesto). Permite además inyectar latencia para RES-01. |
| Herramienta | **`node:test` + `fetch` nativo + `child_process`** (cero dependencias nuevas, viene con Node 20). Alternativa válida: Jest + `jest-junit`. Supertest **no** aporta valor: no hay `app` exportada (D-17). Nota: el reporter JUnit de `node:test` no existe en Node 20.6.0 (verificado: solo `dot`, `spec`, `tap`); si se necesita JUnit en CI, fijar una versión 20.x que lo incluya o usar Jest (decisión del especialista, Q-09). |

Escenarios:

| ID | Comportamiento | Datos | Aserciones obligatorias |
|---|---|---|---|
| INT-01 | Reserva exitosa | R101, `nights:2` | 201; `data.status="CONFIRMED"`; `data.id` cumple `^B\d{4}$`; Inventory `GET /rooms/R101` → `available:false`; `GET /bookings` contiene la reserva; espía: 1 `GET availability` y luego 1 `POST reserve` |
| INT-02 | Habitación no disponible | R103 (no disponible en datos iniciales) | 409 `error.code="ROOM_UNAVAILABLE"`; `GET /bookings` sin cambios; espía: 0 `POST reserve` |
| INT-03 | Habitación inexistente | `roomId:"R999"` | 404 `error.code="ROOM_NOT_FOUND"` (reenviado); sin reserva; 0 `POST reserve` |
| INT-04 | Datos inválidos | al menos: `nights:0`, `nights:31`, `nights:2.5`, `customerName:"   "`, sin `roomId` | 400 `error.code="VALIDATION_ERROR"`; **espía: 0 peticiones a Inventory**; sin reserva |
| INT-05 | Inventory caído | Booking apuntando a un puerto sin proceso (o Inventory detenido) | 503 `error.code="INVENTORY_SERVICE_UNAVAILABLE"`; `GET /bookings` sin nuevas reservas |
| INT-06 (valorado) | Doble intento concurrente | N=5 `POST` simultáneos sobre R102 | Exactamente 1×201 y 4×409; `GET /bookings` con 1 reserva para R102; R102 `available:false` |
| INT-07 (extra, KNOWN DEFECT D-02) | `roomId:""` | — | **Esperado** 400 `VALIDATION_ERROR`; **observado** 503. Marcada como known defect (§8.3) |
| INT-08 (extra, KNOWN DEFECT D-03) | Body JSON malformado (`{"customerName":`) con `content-type: application/json` | — | **Esperado** 400 con modelo `{error:{code:"VALIDATION_ERROR"}}`; **observado** 400 con página HTML de Express. Marcada como known defect |
| INT-09 (extra, KNOWN DEFECT D-07) | Gateway `/api/health` con Inventory detenido | — | **Esperado**: el health refleja la caída del upstream; **observado** `status:"UP"`. Marcada como known defect |

Criterio de aceptación del nivel: ≥ 5 pruebas con comportamientos distintos, 100 % en verde (excluidos defectos conocidos declarados), cada prueba con su propia instancia o con datos que no colisionen, sin `sleep` fijos (readiness por polling de `/health` con timeout), duración de la suite < 60 s en CI (para mantener el feedback del PR por debajo de ~10 min).

### 5.3 Contrato (mínimo 5) — Booking (consumidor) → Inventory (proveedor)

| Aspecto | Detalle |
|---|---|
| Qué | Solo las 2 interacciones que Booking consume: `GET /rooms/{id}/availability` y `POST /rooms/{id}/reserve` (intake §4). |
| Por qué | R-02 (alta): Booking depende de `available` y de la forma del error, y la reenvía a sus clientes (D-09). Un contrato detecta la incompatibilidad **antes** de desplegar cualquiera de los dos lados, y de forma independiente (sin levantar ambos a la vez). |
| Herramienta (**decidida, Q-02**) | **Pact JS (`@pact-foundation/pact`, especificación V3)**: consumer-driven, genera un pact versionable y verifica al proveedor real (`inventory.js` en ejecución) por separado, con *provider states*. Se descartó OpenAPI 3 + JSON Schema porque no está dirigida por el consumidor: validaría lo que Inventory ofrece, no lo que Booking necesita. |
| Lado consumidor | El código real de Booking (`booking.js`) se lanza como proceso con `INVENTORY_URL` apuntando al mock server de Pact; el test llama a `POST /bookings` y Pact verifica que Booking emite exactamente las peticiones esperadas. Así el pact refleja lo que Booking **realmente** envía, sin refactorizar. |
| Lado proveedor | Verificación del pact contra `inventory.js` real. Los provider states se satisfacen **reiniciando** el proceso de Inventory (datos iniciales conocidos), ya que no hay endpoint de reset. |
| Matchers | Tipos (`boolean`, `string`), regex ISO-8601 para `checkedAt`, valores exactos para `reserved:true`, `status:"HELD"` y `error.code`. Nada de `like({})` genérico: el enunciado rechaza "validar solo que devuelve algún JSON". |

| ID | Interacción | Provider state | Respuesta contratada |
|---|---|---|---|
| CT-01 | `GET /rooms/R101/availability` | R101 existe y está disponible | 200 `{roomId:string, available:boolean, checkedAt:ISO-8601}` (sin envelope `data`, D-08) |
| CT-02 | `GET /rooms/R999/availability` | R999 no existe | 404 `{error:{code:"ROOM_NOT_FOUND", message:string}}` |
| CT-03 | `POST /rooms/R103/reserve` | R103 existe y no está disponible | 409 `{error:{code:"ROOM_UNAVAILABLE", message:string}}` |
| CT-04 | `POST /rooms/R101/reserve` (sin body) | R101 disponible (instancia nueva) | 200 `{roomId:"R101", reserved:true, status:"HELD"}` |
| CT-05 | `POST /rooms/R999/reserve` | R999 no existe | 404 con estructura de error estable: `error` objeto con `code` y `message` string |

Nota de diseño: Booking hoy solo **lee** `available` de la respuesta de disponibilidad, pero el enunciado exige campos obligatorios; se contratan `roomId`, `available` y `checkedAt` y se documenta en el pact que `roomId`/`checkedAt` se incluyen por requisito del enunciado, no por consumo actual. CT-03 cubre la ruta del 409 que llega por carrera (J-06), aunque en el flujo secuencial Booking construye su propio 409.

Criterio de aceptación: 5 interacciones en el pact; generación del consumidor y verificación del proveedor en verde; ambos pasos ejecutados en el pipeline como jobs que fallan el workflow (gate G3); el pact se publica como artifact. Prueba de sensibilidad esperada: cambiar un campo del proveedor (p. ej. renombrar `available`) debe hacer fallar la verificación (evidencia del run rojo).

### 5.4 UI / E2E (mínimo 5)

| Aspecto | Detalle |
|---|---|
| Qué | Recorridos J-01..J-04 desde el navegador contra gateway + servicios reales. |
| Por qué | R-06 y QO-04: el único nivel que valida la integración UI ↔ gateway ↔ servicios y la experiencia visible (mensajes, refresco). Se limita a los flujos críticos (pirámide: pocos, de alto valor). |
| Herramienta | **`@playwright/test`** (Chromium): esperas automáticas (cumple "sin esperas fijas"), locators por rol/label, una fixture que levanta un stack fresco por prueba (no se usa `webServer` global, porque los datos en memoria no se pueden reiniciar), trace/video/screenshot en fallo, reporte HTML. |
| Selectores | Por rol y label accesibles existentes: `getByLabel('Nombre del huésped')`, `getByLabel('Habitación')`, `getByLabel('Noches')`, `getByRole('button', {name:'Confirmar reserva'})`, `getByRole('status')` (`#message` tiene `role="status"`). IDs (`#room-list`, `#booking-list`, `#system-status`) solo donde no hay rol. Sin selectores por clase CSS ni XPath posicional. |
| Datos | Stack nuevo por ejecución con datos iniciales. Las pruebas que reservan usan habitaciones distintas (UI-03 → R101, UI-05 → R102) o se ejecutan en serie con un stack por worker/archivo, para no depender del orden (R-08). Nombres sintéticos ("QA Tester"). |

| ID | Escenario | Aserciones |
|---|---|---|
| UI-01 | La pantalla carga y muestra las habitaciones | `#system-status` = "Servicios operativos"; 3 tarjetas; R101 y R102 con "Disponible" |
| UI-02 | La habitación no disponible no se puede seleccionar | Tarjeta R103 con "No disponible"; el select "Habitación" **no** tiene opción `R103` |
| UI-03 | Reserva válida con confirmación | Mensaje de estado con regex `^Reserva B\d{4} confirmada correctamente\.$` |
| UI-04 | Solicitud incompleta muestra validación | Con el nombre vacío o sin habitación: `validity.valid === false` en el campo (validación nativa HTML5, D-10) y **ninguna** petición `POST /api/bookings/bookings` (comprobada con `page.on('request')`). No se compara el texto del navegador (depende del locale) |
| UI-05 | Tras reservar: habitación no disponible y reserva listada | La tarjeta pasa a "No disponible"; la opción desaparece del select; `#booking-list` contiene una fila con el ID, el nombre y la habitación |

Criterio de aceptación: ≥ 5 escenarios en verde en CI; 0 `waitForTimeout`; trace en el primer reintento y reporte HTML como artifact; tasa de flaky = 0 en 3 ejecuciones consecutivas antes de declarar la suite estable.

### 5.5 Rendimiento (k6, mínimo 4 escenarios)

| Aspecto | Detalle |
|---|---|
| Qué | Flujo de **consulta** (`GET /api/inventory/rooms`, `GET /api/inventory/rooms/:id/availability`) y flujo de **reserva** (`POST /api/bookings/bookings`) a través del gateway :3000, que es el camino real del navegador. Métricas separadas por tag (`flow:query` / `flow:booking`, `endpoint:<nombre>`). |
| Por qué | NFR-01, R-07. Medir a través del gateway incluye el salto extra real; si se observa degradación, se aísla repitiendo contra :4001/:4002 directamente (diagnóstico, no gate). |
| Herramienta | **k6** (disponible localmente, v2.4.0): thresholds declarativos que hacen fallar el proceso (exit code distinto de 0) → integrable como gate; `handleSummary` para JSON/HTML. |
| Restricción de datos (D-11, Q-04) | Solo 2 reservas pueden tener éxito por arranque. Propuesta por defecto: (a) el stack se arranca **de cero antes de cada ejecución** k6; (b) para `POST /bookings`, 201 y 409 se declaran esperados (`http.expectedStatuses(201, 409)`) para que `http_req_failed` mida errores reales (4xx inesperados, 5xx, timeouts) y no contención de negocio; (c) métricas personalizadas `booking_confirmed` y `booking_conflict` y un `check` que exige que 409 tenga `error.code="ROOM_UNAVAILABLE"`. **Limitación a declarar en el informe**: con habitaciones agotadas, Booking responde 409 tras **1** llamada a Inventory (no llama a `reserve`), por lo que el p95 del "flujo de reserva" mide sobre todo la ruta de rechazo, más corta que la de éxito. |
| Entorno | Runner local o de GitHub (efímero). **Nunca** contra servicios compartidos. Se registran CPU, núcleos, versión de Node y de k6 con cada resultado. |

| ID | Carga | Duración | Propósito | Thresholds (gate) | Dónde se ejecuta |
|---|---|---|---|---|---|
| PERF-SMOKE | 1 VU | 1 min | Verificar script y endpoints | `http_req_failed<0.01`; `checks>0.99`; `http_req_duration{flow:query}` p95<800 ms; `http_req_duration{flow:booking}` p95<1500 ms | Cada PR y push (gate G5) |
| PERF-LOAD | Rampa 0→20 VUs, meseta, rampa de bajada | 5–8 min | Carga esperada y estabilidad | Los del enunciado: `http_req_failed<1 %`, p95 GET<800 ms, p95 reserva<1500 ms; `checks>99 %` | Push a `main` o programado |
| PERF-STRESS | Escalones 10→20→40→60 VUs | 8–10 min | Punto de degradación (codo de p95 / aparición de errores) | Thresholds **informativos** (`abortOnFail:false`); se reporta el escalón donde p95 o `http_req_failed` superan el objetivo | Bajo demanda (`workflow_dispatch`) |
| PERF-SPIKE | Base 5 VUs → pico 40 VUs → base | 3–5 min | Reacción y recuperación ante picos | `http_req_failed<5 %` durante el pico; p95 vuelve al nivel base tras el pico | Bajo demanda |
| PERF-SOAK (alternativa) | 10 VUs constantes | 15 min | Degradación acumulativa (el array de reservas crece sin límite) | Igual que load; deriva de p95 entre el primer y el último tercio < 20 % | Bajo demanda |

Justificación de los thresholds: los de load y smoke son los objetivos de laboratorio del enunciado. El smoke reutiliza los mismos límites porque con 1 VU cualquier incumplimiento indica un defecto funcional o de entorno, no saturación. El margen del 5 % en el spike y del 20 % en el soak son **propuestas** razonables para un proceso Node único sin caché y deben recalibrarse con la primera ejecución real (hoy no hay línea base). VUs ajustables según la capacidad del runner, como permite el enunciado.

Criterio de aceptación: 4 escenarios implementados; smoke como gate en el pipeline; resultados (resumen JSON y texto) por escenario; informe que distingue errores funcionales (409 esperados, 4xx inesperados), saturación (latencia creciente con VUs) y límites del entorno (CPU del runner); recomendaciones (p. ej. timeout en Booking, D-04).

### 5.6 Resiliencia (opcional, acotada)

| ID | Qué | Por qué | Escenario | Herramienta | Criterio de aceptación |
|---|---|---|---|---|---|
| INT-05 (obligatoria) | Caída de Inventory | R-03, enunciado §5.2 | Conexión rechazada | Harness de integración | 503 controlado y 0 reservas nuevas |
| RES-01 | Inventory lento | R-03 | Proxy de fallos añade latencia (300 ms) a cada llamada | `node:test` + proxy de fallos | La reserva se completa y su latencia refleja la dependencia |
| RES-02a/b/c | Inventory o Booking colgados | D-04: sin timeout (Booking y gateway) | Proxy que acepta y no responde; el cliente de prueba aborta a 2 s | ídem | **KNOWN DEFECT D-04** (02a, 02c); 02b: Booking sigue vivo y sin reservas |
| RES-03a..e | Errores de Inventory (500 JSON, 500 no JSON, conexión cortada) | D-09 passthrough | Proxy devuelve el error | ídem | Passthrough o 503 rápido, 1 sola llamada (sin reintento), 0 reservas |
| RES-04a/b/c | Caída y recuperación (Inventory; Booking detrás del gateway; reinicio aislado de Inventory) | R-03, FR-10 | Parar y volver a arrancar en el mismo puerto | ídem | Recuperación sin reinicios; 503 `UPSTREAM_UNAVAILABLE` en el gateway; 04c **KNOWN DEFECT D-19** |
| RES-05a/b | Respuesta de `reserve` perdida tras aplicarse | D-05 | Proxy reenvía y corta la respuesta | ídem | 05a: 503 sin reintento ciego; 05b **KNOWN DEFECT D-05** (habitación HELD sin reserva) |
| RES-06a/b | Doble envío / reintento del cliente | Idempotencia inexistente | Dos POST idénticos; cliente que aborta y reintenta | ídem | Sin duplicados; el reintento recibe 409 (caracterización) |

Implementado en `tests/resilience/` (`npm run test:resilience`, gate G8); detalle y resultados en `qa-deliverables/07-resilience/resilience-report.md`. Las pruebas son acotadas: timeouts explícitos en el cliente de prueba, sin inyección de fallos en infraestructura compartida, y procesos limpiados en `after`.

### 5.7 Seguridad (observaciones, no bloqueante)

| ID | Qué | Por qué | Escenario | Criterio |
|---|---|---|---|---|
| SEC-01 (KNOWN DEFECT D-06) | XSS almacenado | `innerHTML` con `customerName` | Reserva vía API con un payload **inocuo** (`<b>qa</b>`) y afirmar en Playwright que `#booking-list` lo muestra como texto (sin elemento `<b>`) | Prueba anotada como known defect; no afecta a los gates (NFR-07, §8.3) |
| SEC-02 (KNOWN DEFECT D-13) | Reserva directa a través del gateway | `POST /api/inventory/rooms/:id/reserve` es público | `POST /api/inventory/rooms/R101/reserve` sin pasar por Booking y comprobar que R101 queda `available:false` sin reserva en `GET /api/bookings/bookings` (documenta la exposición). **Implementada** en `tests/integration/known-defects.int.test.js` (2026-12-10) | Prueba anotada como known defect; no bloquea (§8.3) |

Nunca se usan datos reales ni payloads dañinos.

### 5.8 CI/CD (detalle en el especialista qa-cicd-pipeline)

| Aspecto | Detalle |
|---|---|
| Qué | Workflow de GitHub Actions en `pull_request` → `main` y `push` → `main`; workflows o jobs adicionales para load (push a `main`/programado) y stress/spike/soak (`workflow_dispatch`). |
| Por qué | R-10, QO-06, DEL-06. Automatiza la decisión de calidad. |
| Pasos | checkout → `actions/setup-node` Node 20 con caché npm → `npm ci` → validación (`node --check` de `src/*.js` y `public/app.js` + arranque con readiness de los 3 health) → integración → contrato (consumidor → proveedor) → UI (instalar Chromium) → k6 smoke → artifacts (`if: always()`) → deploy opcional (`needs:` todos los gates, solo en `main`). |
| Herramienta | GitHub Actions; k6 mediante la acción oficial o el binario; Playwright con `npx playwright install --with-deps chromium`. |
| Criterio de aceptación | Un run verde y al menos un run rojo de evidencia (suite obligatoria fallida y/o threshold de smoke incumplido) con el merge bloqueado; reportes descargables. **Cumplido:** run #2 verde (push a `main`), run #3 rojo (PR #1, G3) y merge bloqueado por el check requerido; capturas en `06-cicd/evidence/`. |

---

## 6. Datos de prueba, entornos, dependencias y aislamiento

### 6.1 Entornos

| Entorno | Uso | Configuración |
|---|---|---|
| Local de desarrollo | Ejecución manual y depuración | `nvm use 20` (**obligatorio**: el Node por defecto es v12, D-01), `npm ci`, `npm start` (3000/4001/4002) |
| Instancias aisladas de prueba | Integración, contrato, UI, k6 | Cada suite arranca sus procesos con `INVENTORY_PORT`, `BOOKING_PORT`, `PORT`, `INVENTORY_URL`, `BOOKING_URL` en puertos dedicados (verificado con 14001/14002/13000) |
| CI (GitHub Actions, `ubuntu-latest`) | Gates | Node 20 fijado por `setup-node`; stack efímero por job |
| Demo (opcional) | Despliegue tras los gates | Pendiente de Q-05 |

Plan de puertos propuesto (evita colisiones con `npm start` y entre suites en paralelo):

| Suite | Inventory | Booking | Gateway |
|---|---|---|---|
| Integración | 14001 (+ proxy espía 14011) | 14002 | — |
| Contrato (proveedor) | 15001 | — (consumidor: mock de Pact en un puerto fijo, p. ej. 15011) | — |
| UI | 16001 | 16002 | 16000 |
| k6 | 17001 | 17002 | 17000 |

Alternativa equivalente: obtener puertos libres dinámicamente por archivo de test. Lo importante es que **ninguna suite comparta proceso con otra**.

### 6.2 Datos de prueba

| Dato | Origen | Uso |
|---|---|---|
| R101 (disponible), R102 (disponible), R103 (no disponible) | Semilla en memoria (`inventory.js:5-9`) | Casos felices y de conflicto |
| R999 | Inexistente por construcción | 404 |
| `customerName` sintético ("QA Tester", "Ana Prueba") | Generado por las pruebas | Nunca datos reales (enunciado §10) |
| Payloads inválidos | Tabla en INT-04 | Validación |
| IDs `B0001…` | Contador en memoria por proceso | Se afirman por regex, no por valor exacto (el orden puede variar) |

### 6.3 Aislamiento y restablecimiento

- **Mecanismo único: reinicio del proceso** (no hay endpoint de reset, D-11). Granularidad: por archivo de test o por test cuando el test consume una habitación disponible.
- Readiness: polling de `GET /health` (Inventory, Booking) y `GET /api/health` (gateway) con timeout (p. ej. 15 s), nunca `sleep` fijo. `/api/health` por sí solo no basta (D-07).
- Limpieza: matar los procesos hijos en `after`/`globalTeardown` aunque el test falle, para no dejar puertos ocupados.
- Las pruebas de solo lectura (UI-01, UI-02, CT-01, CT-02, CT-03, CT-05) pueden compartir instancia; las que mutan (INT-01, INT-06, UI-03, UI-05, CT-04) necesitan estado conocido.
- k6: stack recién arrancado antes de cada escenario; los resultados no son comparables si no se reinicia.

### 6.4 Dependencias

| Dependencia | Estado | Riesgo |
|---|---|---|
| Node 20 | Disponible en nvm (v20.6.0); por defecto v12 | R-05 |
| `express` | Única dependencia de ejecución | — |
| Playwright, Pact | **No instalados** (intake §7); se añadirían como devDependencies (Q-06) | Tamaño de la descarga de navegadores en CI |
| k6 | v2.4.0 local; en CI se instala con la acción oficial | Diferencias de versión local/CI (registrar la versión) |
| Repositorio remoto GitHub | Existe (`origin`, rama `main`); D-14 resuelto | CI-01 ejecutado en GitHub |

---

## 7. Matriz de cobertura (requisito → riesgo → nivel → artefacto → evidencia)

Rutas de artefactos **propuestas** (intake, pendientes de aprobación).

| Requisito | Riesgo | Nivel | Pruebas | Artefacto propuesto | Evidencia esperada |
|---|---|---|---|---|---|
| FR-01 Listado inicial | R-06 | UI, Rendimiento | UI-01, PERF-* | `tests/ui/*.spec.js`, `performance/scenarios/*.js` | Reporte HTML de Playwright; resumen k6 `endpoint:rooms` |
| FR-02 Detalle / 404 | R-01 | Integración (como verificación de estado) | INT-01, INT-02 (lectura de `GET /rooms/:id` para afirmar estado) | `tests/integration/booking-inventory.int.test.js` | Aserciones de estado; **sin prueba dedicada del 404 de `/rooms/:id`** (brecha menor aceptada) |
| FR-03 Disponibilidad | R-02 | Contrato, Rendimiento | CT-01, CT-02, PERF-* | `tests/contract/consumer/*`, `tests/contract/provider/*`, `pacts/` | Pact + verificación del proveedor |
| FR-04 Reserva en inventario | R-01, R-02 | Integración, Contrato | INT-01, INT-02, INT-06, CT-03, CT-04, CT-05 | idem | JUnit/TAP + pact |
| FR-05 Validación | R-04 | Integración, UI | INT-04, INT-07, INT-08, UI-04 | integración + UI | Contador del espía = 0; `validity` falso; INT-07/INT-08 como KNOWN DEFECT (D-02, D-03) |
| FR-06 Orquestación | R-01 | Integración, UI, Rendimiento | INT-01, UI-03, PERF-* | idem | Orden de llamadas del espía; mensaje de confirmación; p95 `flow:booking` |
| FR-07 Propagación de errores | R-02 | Integración, Contrato | INT-02, INT-03, CT-02, CT-05 | idem | Códigos y `error.code` |
| FR-08 503 si Inventory cae | R-03 | Integración, Resiliencia | INT-05, RES-01, RES-02 | integración + `tests/resilience/*` | 503 + 0 reservas; tiempo observado en RES-01 |
| FR-09 Listado de reservas | R-01 | Integración, UI | INT-01, INT-06, UI-05 | idem | Contenido de `GET /bookings`; fila en `#booking-list` |
| FR-10 Gateway | R-11, R-09 | UI (indirecto), Integración, Resiliencia | UI-01..05, INT-09 (KD D-07), SEC-02 (KD D-13), RES-03 (opcional) | idem | 503 `UPSTREAM_UNAVAILABLE` (si se implementa RES-03); known defects reportados con su ID |
| FR-11 Comportamiento de la UI | R-06 | UI | UI-01..05 | `tests/ui/*.spec.js`, `playwright.config.js` | Reporte HTML + traces |
| FR-12 Estado en memoria | R-08 | Transversal | Estrategia §6.3 | harness de arranque | Suites repetibles; flaky = 0 |
| NFR-01 Rendimiento | R-07 | Rendimiento | PERF-SMOKE/LOAD/STRESS/SPIKE o SOAK | `performance/scenarios/*`, `performance/results/` | Resumen JSON, thresholds, informe de análisis |
| NFR-02 Concurrencia | R-01 | Integración | INT-06 | integración | 1×201, (N-1)×409, 1 reserva |
| NFR-03 Degradación controlada | R-03 | Integración, Resiliencia | INT-05, RES-01..03 | idem | Respuesta controlada y estado consistente |
| NFR-04 Compatibilidad | R-02 | Contrato | CT-01..05 | `pacts/*.json` | Verificación del proveedor en el pipeline |
| NFR-05 Reproducibilidad | R-05, R-10 | CI/CD | CI-01 | `.github/workflows/ci.yml` | Run verde + run rojo; `node -v` en el log |
| NFR-06 Calidad de las pruebas | R-08 | Revisión | Revisión final | `qa-deliverables/FINAL-REPORT.md` | 0 esperas fijas; aserciones reales; flaky = 0 |
| NFR-07 Seguridad (observación) | R-09 | UI, Integración | SEC-01 (KD D-06), SEC-02 (KD D-13) | idem | Resultado de known defect en el informe |

Cobertura de riesgos de prioridad Alta: R-01, R-02, R-03, R-04, R-05 y R-10 tienen al menos una prueba obligatoria y bloqueante → 100 % planificado.

---

## 8. Criterios de entrada/salida, suspensión/reanudación, severidad, regresión y Quality Gates

### 8.1 Criterios de entrada (para empezar a ejecutar una suite)
1. `node -v` ≥ 20 en la shell o el runner (R-05).
2. `npm ci` termina sin errores con el lockfile existente.
3. Los procesos necesarios responden `status:"UP"` en sus health dentro del timeout de readiness.
4. Puertos de la suite libres; estado de datos = semilla inicial (procesos recién arrancados).
5. Para el contrato: dependencias de Pact instaladas (herramienta decidida en Q-02). Para CI: repositorio remoto disponible (Q-01, abierta).
6. Inventario de APIs del intake §4 vigente (si cambia el código, se actualiza antes que las pruebas).

### 8.2 Criterios de salida (para dar por terminada la fase y entregar)
1. Mínimos del enunciado implementados y ejecutados: ≥ 5 INT, ≥ 5 CT, ≥ 5 UI, ≥ 4 escenarios k6.
2. 100 % de las pruebas obligatorias en verde, excepto los defectos conocidos declarados explícitamente (§8.3) con su ID D-xx.
3. Thresholds del smoke cumplidos en CI; load ejecutado al menos una vez con resultado analizado (cumplimiento o incumplimiento explicado).
4. 100 % de los riesgos de prioridad Alta con al menos una prueba ejecutada y trazada.
5. Evidencia de al menos un run verde y uno rojo del pipeline (DEL-08); artifacts publicados.
6. Ningún defecto S1 abierto; todo defecto S2–S4 abierto figura en el registro de KNOWN DEFECTS (§8.3) con su prueba documentada.
7. Matriz de trazabilidad actualizada con el estado real (PASS/FAIL/NOT RUN) y README con comandos reproducidos.

### 8.3 Suspensión y reanudación

| Criterio de suspensión | Acción | Criterio de reanudación |
|---|---|---|
| Node < 20 detectado (todas las reservas → 503) | Detener la ejecución; los resultados no son válidos | `node -v` ≥ 20 y smoke de integración (INT-01) en verde |
| Los servicios no alcanzan readiness en el timeout | Suspender la suite; revisar puertos y logs | Health de los 3 servicios en UP |
| > 20 % de una suite falla por causas de entorno (puertos, instalación, navegador) | Suspender; no abrir defectos de producto | Causa corregida y suite completa reejecutada |
| Una prueba es flaky (resultados distintos sin cambios de código) | Ponerla en cuarentena (excluida del gate y listada en el informe) con un plazo para corregirla | 3 ejecuciones consecutivas en verde |
| Una prueba de carga se dirige a un entorno compartido o productivo | Abortar de inmediato | Solo con un objetivo local o efímero confirmado |
| Defecto S1 que bloquea el flujo principal | Suspender UI y rendimiento (no aportan información) | Defecto corregido o declarado como known defect con un rodeo |

Se considera umbral de suspensión el 20 % porque por debajo los fallos suelen ser aislados e investigables uno a uno; por encima, la causa más probable es común (entorno) y seguir ejecutando solo genera ruido.

#### Política de KNOWN DEFECTS (Q-03 resuelta)
Decisión del usuario: los defectos reales **no se corrigen** en la app; cada uno tiene una prueba documentada que afirma el comportamiento **esperado**, anotada con su ID de defecto, que se ejecuta y se reporta pero **no bloquea** el pipeline. Mecanismo aceptado (a elegir por cada especialista según su herramienta): `test.fail()` / `test.fixme()` de Playwright con anotación `{type:'known-defect', description:'D-xx'}`; en `node:test`, `{ todo: 'KNOWN DEFECT D-xx' }` (se ejecuta y el fallo no cambia el exit code); o una suite separada `known-defects` en un job con `continue-on-error: true` **solo** para ese job (nunca en los gates). Si un defecto se corrige en el futuro, la prueba pasará: se retira la marca y pasa a ser bloqueante. Las pruebas de comportamiento correcto ya verificado (INT-01..06, CT-01..05, UI-01..05) **sí** bloquean.

| Defecto | Severidad | Prueba documentada | Comportamiento esperado vs observado | Nivel |
|---|---|---|---|---|
| D-02 `roomId:""` → 503 | S3 | INT-07 | 400 `VALIDATION_ERROR` sin llamar a Inventory vs 503 `INVENTORY_SERVICE_UNAVAILABLE` (VERIFICADO) | Integración |
| D-03 JSON malformado → 400 HTML | S4 | INT-08 | 400 con `{error:{code,message}}` vs página HTML de Express (VERIFICADO) | Integración |
| D-04 sin timeout (Booking→Inventory y Gateway→servicios) | S2 | RES-02a, RES-02c | Respuesta controlada (p. ej. 503/504) en un tiempo acotado vs petición colgada (VERIFICADO 2026-12-10) | Resiliencia |
| D-05 sin compensación tras `reserve` aplicado | S2 | RES-05b | Habitación liberada o reconciliada vs `HELD` sin reserva y reintento con 409 (VERIFICADO; añadido 2026-12-10 por decisión del usuario) | Resiliencia |
| D-06 XSS por `innerHTML` | S2 | SEC-01 | `customerName` mostrado como texto vs interpretado como HTML (VERIFICADO en navegador por SEC-01, 2026-12-10) | UI |
| D-07 `/api/health` UP con upstream caído | S3 | INT-09 | Health que refleja upstreams vs `UP` siempre (VERIFICADO) | Integración |
| D-13 reserve expuesto en el gateway | S2 | SEC-02 | La UI pública no debería poder bloquear habitaciones sin reserva vs `POST /api/inventory/rooms/:id/reserve` accesible: 200 `HELD` y R101 bloqueada sin reserva (VERIFICADO 2026-12-10) | Integración/API vía gateway |
| D-18 UI no se refresca tras un error de reserva | S3 | `tests/ui/known-defects.spec.js` (D-18) | Habitación mostrada "No disponible" y fuera del select vs sigue "Disponible" (VERIFICADO; añadido 2026-12-10) | UI |
| D-19 reinicio aislado de Inventory ⇒ doble reserva | S3 | RES-04c | 409 y una sola reserva vs 2ª reserva confirmada (VERIFICADO; limitación de la arquitectura en memoria; añadido 2026-12-10) | Resiliencia |

Las pruebas de known defects cuentan en las métricas (§9) en una categoría propia y aparecen en el informe final con su ID.

**Verificación de los known defects (FINAL-REPORT A-06).** `test.fail()` de Playwright acepta *cualquier* fallo y `{ todo }` de `node:test` no cambia el exit code ante ningún fallo, así que un KD podría "fallar como se espera" por un motivo ajeno (p. ej. la pila no arranca). Mitigación acordada, sin tocar las herramientas:
1. **Precondiciones afirmadas dentro de cada KD antes de la aserción del defecto** (p. ej. SEC-02 comprueba que R101 está disponible antes de llamar al gateway; D-18 comprueba el 201 del otro cliente y el mensaje de error).
2. **Diagnóstico del comportamiento observado** en cada KD (`t.diagnostic()` en `node:test`, mensaje de la aserción en Playwright), visible en los logs que el pipeline publica como artifacts.
3. **Revisión en cada entrega:** confirmar en los logs (`ci-logs/`, `08-review/`) que cada KD falla en la aserción de su defecto. Comando local: `node --test --test-reporter=tap tests/integration/ tests/resilience/ | grep -A3 "# TODO"` y `npx playwright test tests/ui/known-defects.spec.js --reporter=json`, revisando el campo `error.message`.
4. **Cuando un defecto se corrija:** en Playwright la prueba pasa a "unexpectedly passed" (rojo, avisa sola); en `node:test` un `todo` que pasa no avisa, por lo que la revisión del punto 3 debe buscar KD que ya no fallan y retirarles la marca.

### 8.4 Severidad de defectos

| Severidad | Definición | Ejemplos en Reserva360 | Bloquea merge |
|---|---|---|---|
| S1 Crítica | El flujo principal no funciona o hay corrupción de datos de negocio | Doble reserva; reserva confirmada sin `HELD`; todas las reservas devuelven 503 (D-01 en un entorno con Node < 20) | Sí |
| S2 Alta | Fallo de una regla importante o de la resiliencia, con rodeo | D-04 (sin timeout), D-05 (sin compensación), D-06 (XSS), D-13 (reserva directa) | Sí, salvo los registrados como KNOWN DEFECT (D-04, D-05, D-06, D-13 por decisión Q-03) |
| S3 Media | Respuesta incorrecta, pero controlada, en casos secundarios | D-02 (`roomId:""` → 503), D-07 (health engañoso) | No (KNOWN DEFECT) |
| S4 Baja | Inconsistencia cosmética o de formato | D-03 (400 HTML, KNOWN DEFECT), D-08 (envelope inconsistente), D-10 (`minlength` solo en la UI) | No |

### 8.5 Política de regresión
- **Cada PR y push a `main`**: integración, contrato (consumidor + proveedor), UI y k6 smoke, completos. Son baratos (objetivo < 10 min en total) y el sistema es pequeño; no se justifica la selección por impacto.
- **Push a `main` o programado**: además, k6 load.
- **Bajo demanda o antes de la entrega**: stress, spike/soak y resiliencia opcional.
- Todo defecto corregido recibe una prueba de regresión en el nivel más bajo que lo detecte (p. ej. D-02 → integración, no UI).
- Un cambio en un endpoint de Inventory consumido por Booking exige actualizar el pact **en el mismo PR**.

### 8.6 Quality Gates

| Gate | Condición de paso | Mecanismo | Riesgos | Por qué así |
|---|---|---|---|---|
| G1 Build y entorno | Node 20, `npm ci` ok, `node --check` ok, los 3 health UP | Exit code del paso | R-05 | Detecta D-01 y errores de sintaxis antes de gastar tiempo en suites |
| G2 Integración | 100 % de las obligatorias en verde; las pruebas KNOWN DEFECT (INT-07/08/09, SEC-02) se ejecutan y reportan pero no cuentan para el gate | Exit code del runner de tests | R-01, R-03, R-04 | Reglas de negocio críticas: tolerancia cero |
| G3 Contrato | Pact generado (7 interacciones: CT-01..06 + CT-03a) **y** verificación del proveedor en verde | Exit code de ambos jobs | R-02 | La incompatibilidad no debe llegar a `main` |
| G4 UI | 100 % en verde; reintentos máx. 1 en CI; los tests marcados como flaky se reportan | Exit code de Playwright | R-06 | 1 reintento absorbe ruido del runner sin ocultar fallos sistemáticos (se mide la tasa de flaky) |
| G5 Rendimiento smoke | Thresholds de PERF-SMOKE cumplidos | Exit code de k6 (thresholds incumplidos → distinto de 0) | R-07 | Exigido por el enunciado §5.6 |
| G8 Resiliencia | 100 % de las pruebas no marcadas en verde; KNOWN DEFECT D-04, D-05 y D-19 como `todo` | Exit code de `npm run test:resilience`; incluido en `quality-gates` | R-01, R-03 | Añadido por decisión del usuario: ~7 s y estable en 3 ejecuciones |
| G6 Evidencias | Reportes subidos como artifacts incluso si falla algo | `if: always()` en la subida | R-10 | Diagnosticar runs rojos |
| G7 Deploy (opcional) | Solo en `main` y con `needs:` G1–G5 en verde | Dependencias de jobs | R-10 | El enunciado exige desplegar "únicamente después de superar los controles" |

Prohibido en jobs que son gates (G1–G5, G8): `continue-on-error: true` (solo admitido en el job separado de known defects), `|| true` y aserciones que solo imprimen (enunciado §7).

---

## 9. Métricas de calidad

| Métrica | Definición | Objetivo | Fuente | Justificación |
|---|---|---|---|---|
| Cobertura de riesgos | % de riesgos Altos con ≥ 1 prueba ejecutada en verde (o known defect documentado) | 100 % Altos; ≥ 80 % Medios | Matriz de trazabilidad | La estrategia está basada en riesgo |
| Cobertura de requisitos | % de FR/NFR con ≥ 1 prueba ejecutada | ≥ 90 % (brechas aceptadas: FR-02 404 directo; FR-10 si no se hace RES-03) | Matriz §7 | Mide los huecos de forma explícita |
| Tasa de éxito por suite | pasadas / ejecutadas, por suite y por run | 100 % en las obligatorias | Reportes JUnit/TAP, Playwright, k6 | Los gates son de tolerancia cero |
| Tasa de flaky | tests que pasan solo al reintentar / total, en las últimas N ejecuciones | 0 % (cuarentena si > 0) | Reporte de Playwright (`flaky`), reejecuciones | R-08 |
| Defectos por nivel | Defectos detectados en INT / CT / UI / PERF / revisión | Informativa | Registro de defectos | Muestra si la pirámide detecta en el nivel más bajo posible |
| Defectos escapados | Defectos encontrados en la demo, la revisión manual o tras el merge en `main` que una suite debería haber detectado | 0 | Registro de defectos + revisión final | Mide la eficacia de los gates |
| Latencia por endpoint | p50, p90, p95, p99 de `http_req_duration` por tag (`flow`, `endpoint`) | p95 GET < 800 ms, p95 reserva < 1500 ms (load) | Resumen k6 | Percentiles y no la media: la cola es lo que nota el usuario |
| Tasa de error HTTP | `http_req_failed` (409 de contención excluido como esperado) | < 1 % (load) | k6 | Enunciado §5.5 |
| Checks | `checks` (status + forma del cuerpo) | > 99 % | k6 | Asegura que una respuesta rápida también sea correcta |
| Throughput | `http_reqs` (req/s) por escenario | Informativa; se informa el máximo sostenible en stress | k6 | Contexto de los percentiles |
| Reservas confirmadas vs conflictos | `booking_confirmed`, `booking_conflict` | confirmadas ≤ 2 por arranque (las disponibles) | Métricas personalizadas k6 | Detecta overbooking bajo carga (R-01) |
| Indicadores de fiabilidad del pipeline | Duración de PR, % de runs rojos por causa (producto / prueba / entorno), tiempo hasta volver a verde | PR < 10 min; causas de entorno < 10 % de los rojos | Historial de GitHub Actions | Un pipeline lento o ruidoso se ignora |

Los objetivos sin línea base (duración de PR, márgenes de spike/soak) son **propuestas** que se recalibran con las primeras ejecuciones reales.

---

## 10. Supuestos y preguntas abiertas

### 10.1 Supuestos (vigentes salvo indicación en contra)
- A-1 No se modifica el código de negocio (`src/`, `public/`). Los defectos se documentan como KNOWN DEFECT (decisión Q-03).
- A-2 Las pruebas levantan procesos reales en puertos dedicados mediante variables de entorno.
- A-3 Herramientas: `node:test` (o Jest) + `fetch` nativo para integración; Pact JS para contrato (decidido, Q-02); `@playwright/test` (Chromium) para UI; k6 para rendimiento; GitHub Actions para CI/CD.
- A-4 Las pruebas de carga se ejecutan solo contra instancias locales o efímeras de CI.
- **[SUPUESTO — Q-04 abierta]** A-5 En k6 se trata el 409 como respuesta esperada en reservas, con métricas separadas y stack reiniciado por ejecución (§5.5).
- **[SUPUESTO — Q-01 abierta]** A-7 Existirá un repositorio remoto en GitHub; hasta entonces el workflow se prepara pero no hay evidencia de runs.
- **[SUPUESTO — Q-05 abierta]** A-8 El despliegue a demo queda fuera de alcance (G7 no se implementa) hasta tener destino y aprobación.
- **[SUPUESTO — Q-06 abierta]** A-9 Las suites necesitarán `.nvmrc` y devDependencies/scripts `test:*` en `package.json`; esta estrategia **no** los añade, requieren aprobación.
- A-6 Los VUs y duraciones son una referencia académica y se ajustarán a la capacidad del runner, declarándolo en el informe.

### 10.2 Preguntas abiertas / decisiones no resueltas

| ID | Pregunta | Impacto si no se decide | Propuesta por defecto |
|---|---|---|---|
| Q-01 (**RESUELTA**) | ¿Hay un repositorio remoto en GitHub y se autorizan commits/push? | — | El usuario creó el remoto e hizo commit y push; runs #2 y #3 ejecutados (`06-cicd/evidence/`) |
| Q-02 | ~~¿Pact u OpenAPI/JSON Schema?~~ **RESUELTA** | — | Pact (consumer-driven; verificación contra Inventory real) |
| Q-03 | ~~¿Pruebas que fallan, known defects o corrección?~~ **RESUELTA** | — | KNOWN DEFECT no bloqueante con ID D-xx; la app no se corrige (§8.3) |
| Q-04 (**ABIERTA**) | ¿Se acepta el 409 como respuesta esperada en k6, o un escenario acotado con reinicio del inventario? | Interpretación de `http_req_failed` y del p95 de reserva | 409 esperado + métricas separadas + reinicio por ejecución |
| Q-05 (**ABIERTA**) | ¿El despliegue a demo entra en el alcance? | G7 | Fuera de alcance hasta tener destino y aprobación |
| Q-06 (**ABIERTA**) | ¿Se pueden añadir `.nvmrc` y devDependencies de test a `package.json`? | Reproducibilidad (R-05) | Sí, solo devDependencies y scripts `test:*` |
| Q-07 (nueva) | ¿k6 contra el gateway (camino real) o directo a los servicios? | Comparabilidad de los resultados | Gateway como medida oficial; directo solo para diagnóstico |
| Q-08 (nueva) | ¿Se requiere más de un navegador en UI? | Tiempo de CI | Solo Chromium |
| Q-09 (nueva) | ¿Formato JUnit obligatorio para integración? `node:test` en Node 20.6.0 no tiene reporter JUnit | Visualización de los resultados en CI | Fijar Node 20.x LTS reciente en CI o usar Jest + `jest-junit`; TAP/spec como mínimo |

---

## 11. Trazabilidad con el enunciado §5.1

| Exigencia del enunciado | Sección |
|---|---|
| Descripción del sistema, arquitectura, alcance y fuera de alcance | §1, §2, §3 |
| ≥ 5 riesgos priorizados con probabilidad, impacto, mitigación y prioridad | §4 (11 riesgos) |
| Enfoque por nivel (integración, contrato, UI, rendimiento) y justificación | §5.2–§5.5 (+ unitarias, resiliencia, seguridad y CI/CD en §5.1, §5.6–§5.8) |
| Herramientas y justificación técnica | §5 (fila "Herramienta" de cada nivel), §10.1 A-3 |
| Ambientes, configuración, datos y aislamiento/restablecimiento | §6 |
| Criterios de entrada, salida, suspensión y reanudación | §8.1–§8.3 |
| Quality Gates y métricas | §8.6, §9 |
