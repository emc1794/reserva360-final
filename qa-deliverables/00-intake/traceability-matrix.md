# Matriz de trazabilidad — Reserva360

Regenerada el 2026-12-10 a partir de los nombres reales de las pruebas (hallazgo A-03 de `FINAL-REPORT.md`). Une requisito, riesgo, prueba, resultado y Quality Gate, como pide el enunciado §7.
Riesgos R-xx: `01-strategy/test-strategy.md` §4. Defectos D-xx: `assignment-analysis.md` §5. Gates G1–G8: estrategia §8.6 y `.github/workflows/ci.yml`.

**Estados:** PASS = ejecutado y en verde · KD = known defect: la prueba afirma el comportamiento esperado, falla en la aserción del defecto y no bloquea · NOT RUN · N/A.
**Evidencia local:** los logs de cada carpeta `02..07` y `08-review/`. **Evidencia en GitHub:** run #2 verde (push a `main`), run #3 rojo intencional (PR #1) y merge bloqueado (`06-cicd/evidence/`).

## 1. Pruebas

| Test ID | Requisito | Riesgo / defecto | Nivel | Escenario | Artefacto | Gate | Estado |
|---|---|---|---|---|---|---|---|
| INT-01 | FR-06, FR-09 | R-01 | Integración | Reserva exitosa: availability → reserve → 201 `CONFIRMED`; R101 queda no disponible y aparece en el listado | `tests/integration/booking-inventory.int.test.js` | G2 | PASS |
| INT-02 | FR-07, FR-04 | R-01 | Integración | R103 → 409 `ROOM_UNAVAILABLE`, sin reserve ni booking | ídem | G2 | PASS |
| INT-03 | FR-07, FR-03 | R-02 | Integración | Habitación inexistente → 404 `ROOM_NOT_FOUND` reenviado | ídem | G2 | PASS |
| INT-04 | FR-05 | R-04 | Integración | 10 payloads inválidos → 400 `VALIDATION_ERROR` y 0 llamadas a Inventory (proxy espía) | ídem | G2 | PASS |
| INT-05 | FR-08 | R-03 | Integración | Inventory caído (puerto cerrado o proceso detenido) → 503 sin reservas | ídem | G2 | PASS |
| INT-06 | NFR-02 | R-01 | Integración | 5 POST concurrentes sobre R102 → 1×201 y 4×409, 1 reserva | ídem | G2 | PASS |
| INT-10 | FR-02, FR-10 | R-02 | Integración (Gateway → Inventory) | `GET /api/inventory/rooms/R101` → 200 `{data: Room}`; R999 → 404 `ROOM_NOT_FOUND` | `tests/integration/booking-inventory.int.test.js` | G2 | PASS |
| INT-07 | FR-05 | R-04 / D-02 | Integración | `roomId:""` debería dar 400; da 503 | `tests/integration/known-defects.int.test.js` | G2 (no bloquea) | KD |
| INT-08 | FR-05 | R-04 / D-03 | Integración | JSON malformado debería dar error JSON; da HTML 400 | ídem | G2 (no bloquea) | KD |
| INT-09 | FR-10 | R-03 / D-07 | Integración | `/api/health` debería reflejar la caída de Inventory; responde UP | ídem | G2 (no bloquea) | KD |
| SEC-02 | NFR-07 (observación) | R-09 / D-13 | Integración vía gateway | `POST /api/inventory/rooms/R101/reserve` directo bloquea R101 sin reserva | ídem | G2 (no bloquea) | KD |
| CT-01 | NFR-04, FR-03 | R-02 | Contrato | GET availability → 200 `{roomId, available, checkedAt}` | `tests/contract/consumer/booking-inventory.pact.test.js`, `tests/contract/provider/verify.test.js`, `pacts/` | G3 | PASS |
| CT-02 | NFR-04, FR-03 | R-02 | Contrato | GET availability inexistente → 404 `{error:{code,message}}` | ídem | G3 | PASS |
| CT-03a | NFR-04 | R-02 | Contrato | GET availability previa a una carrera (R102 disponible) | ídem | G3 | PASS |
| CT-03 | NFR-04, FR-04 | R-02 | Contrato | POST reserve tras carrera → 409 `ROOM_UNAVAILABLE` | ídem | G3 | PASS |
| CT-04 | NFR-04, FR-04 | R-02 | Contrato | POST reserve → 200 `{roomId, reserved:true, status:"HELD"}` | ídem | G3 | PASS (local y run #2); **FAIL intencional en run #3** (`RESERVED` ≠ `HELD`) |
| CT-05 | NFR-04 | R-02 | Contrato | POST reserve inexistente → 404 con estructura de error estable | ídem | G3 | PASS |
| CT-06 | NFR-04, FR-03 | R-02 | Contrato | GET availability con `available:false` (R103) | ídem | G3 | PASS |
| UI-01 | FR-01, FR-11 | R-06 | UI E2E | Carga, 3 tarjetas, "Servicios operativos" | `tests/ui/reserva.spec.js` | G4 | PASS |
| UI-02 | FR-11 | R-06 | UI E2E | R103 "No disponible" y fuera del select | ídem | G4 | PASS |
| UI-03 | FR-06, FR-11 | R-06 | UI E2E | Reserva válida → "Reserva Bxxxx confirmada correctamente." | ídem | G4 | PASS |
| UI-04 (×5) | FR-05, FR-11 | R-04 | UI E2E | Validación nativa (nombre vacío o de 1 carácter, sin habitación, 0 y 31 noches) sin POST | ídem | G4 | PASS |
| UI-05 | FR-11, FR-09 | R-06 | UI E2E | Tras reservar: "No disponible", fuera del select, fila en el listado | ídem | G4 | PASS |
| UI-06 | FR-11, FR-07 | R-06 | UI E2E | Habitación agotada entre carga y envío → mensaje de error, el formulario se conserva | `tests/ui/reserva-errors.spec.js` | G4 | PASS |
| UI-07 | FR-10, FR-11 | R-03 | UI E2E | Inventory caído al cargar → "Servicio no disponible" | ídem | G4 | PASS |
| UI-08 | FR-08, FR-11 | R-03 | UI E2E | Inventory cae tras cargar → "No fue posible comunicarse con Inventario" | ídem | G4 | PASS |
| SEC-01 | NFR-07 (observación) | R-09 / D-06 | UI E2E | `customerName` con HTML debería mostrarse como texto; se interpreta | `tests/ui/known-defects.spec.js` | G4 (no bloquea) | KD |
| D-18 | FR-11 | R-06 / D-18 | UI E2E | Tras un 409, la UI debería mostrar la habitación no disponible; no se refresca | ídem | G4 (no bloquea) | KD |
| RES-01 | NFR-03 | R-03 | Resiliencia | Inventory lento (+300 ms por llamada): la reserva se completa | `tests/resilience/dependency-faults.res.test.js` | G8 | PASS |
| RES-02a | NFR-03 | R-03 / D-04 | Resiliencia | Inventory colgado: Booking debería responder en un tiempo acotado; no responde | ídem | G8 (no bloquea) | KD |
| RES-02b | NFR-03 | R-03 | Resiliencia | Con Inventory colgado, Booking sigue vivo y sin reservas | ídem | G8 | PASS |
| RES-02c | NFR-03, FR-10 | R-03 / D-04 | Resiliencia | Booking colgado detrás del gateway: el gateway tampoco responde | ídem | G8 (no bloquea) | KD |
| RES-03a..e | NFR-03, FR-07 | R-03 / D-09 | Resiliencia | 500 JSON (passthrough), 502 no JSON (503), conexión cortada (1 intento), fallo transitorio | ídem | G8 | PASS |
| RES-04a | NFR-03 | R-03 | Resiliencia | Inventory cae y se recupera sin reiniciar Booking | `tests/resilience/recovery.res.test.js` | G8 | PASS |
| RES-04b | FR-10, NFR-03 | R-03 | Resiliencia | Booking cae tras el gateway → 503 `UPSTREAM_UNAVAILABLE` y recuperación | ídem | G8 | PASS |
| RES-04c | NFR-02 | R-01 / D-19 | Resiliencia | Reinicio aislado de Inventory permite una 2ª reserva de R101 | ídem | G8 (no bloquea) | KD |
| RES-05a | NFR-03 | R-01 | Resiliencia | Respuesta de reserve perdida → 503 sin reintento ciego | `tests/resilience/consistency.res.test.js` | G8 | PASS |
| RES-05b | NFR-02 | R-01 / D-05 | Resiliencia | La habitación queda HELD sin reserva (sin compensación) | ídem | G8 (no bloquea) | KD |
| RES-06a/b | NFR-02 | R-01 | Resiliencia | Doble envío o reintento del cliente: sin duplicados, el 2º recibe 409 | ídem | G8 | PASS |
| PERF-SMOKE | NFR-01 | R-07 | Rendimiento | 1 VU, 1 min, 9 thresholds | `performance/scenarios/smoke.js` | G5 | PASS (local, auditoría y run #2) |
| PERF-LOAD | NFR-01 | R-07 | Rendimiento | Hasta 20 VUs, 7 min, thresholds del enunciado | `performance/scenarios/load.js` | `perf-extended` (no gate) | PASS (especialista y run #2, 7 m 15 s) |
| PERF-STRESS | NFR-01 | R-07 | Rendimiento | Escalones 10→60 VUs, 8,5 min | `performance/scenarios/stress.js` | bajo demanda | PASS (especialista; no re-ejecutado en la auditoría) |
| PERF-SPIKE | NFR-01 | R-07 | Rendimiento | 5→40→5 VUs, 4 min | `performance/scenarios/spike.js` | bajo demanda | PASS (especialista; no re-ejecutado en la auditoría) |
| PERF-SOAK | NFR-01 | R-07 | Rendimiento | 10 VUs, 15 min (931,8 s): sin degradación ni crecimiento relevante de memoria | `performance/scenarios/soak.js` | bajo demanda | PASS (local, 2026-12-10, 6/6 thresholds) |
| PERF-BOOKING-FULL | NFR-01 | R-07 | Rendimiento | 30 stacks frescos × 2 reservas 201 = 60 muestras; p95 49,3 ms < 1500 ms | `performance/booking-full-latency.js` | — (manual) | PASS (local, 2026-12-11) |
| G1 | NFR-05 | R-05 / D-01 | CI | `npm ci`, `node --check`, 3 health UP | `.github/workflows/ci.yml` (`validate`) | G1 | PASS (runs #2 y #3) |
| CI-01 | DEL-06, DEL-08 | R-10 | CI/CD | PR y push a `main`; gates; artifacts; un run verde, uno rojo y el merge bloqueado | `.github/workflows/ci.yml` | `quality-gates` (G1–G5, G8) | PASS: run #2 Success, run #3 Failure esperado y merge bloqueado |
| DOC-01 | DEL-01 | todos | Estrategia | Test Strategy (§5.1) | `qa-deliverables/01-strategy/test-strategy.md` | — | Entregado |
| DOC-02 | DEL-07 | — | Documentación | README con instrucciones y enlaces; informe final | `README.md`, `qa-deliverables/FINAL-REPORT.md` | — | Entregado |
| DEL-09 | DEL-09 | — | Presentación | Demostración técnica | — | — | N/A (responsabilidad del equipo) |

## 2. Cobertura inversa (requisito → pruebas)

| Requisito | Cubierto por | Hueco |
|---|---|---|
| FR-01 Listar habitaciones | UI-01, PERF-* | — |
| FR-02 Detalle / 404 | INT-10 (200 y 404 vía gateway); lectura de estado en INT-01/02 | — |
| FR-03 Disponibilidad | CT-01, CT-02, CT-06, INT-03, PERF-* | — |
| FR-04 Reservar en inventario | INT-01, INT-02, CT-03, CT-04, CT-05 | — |
| FR-05 Validación | INT-04, UI-04, INT-07 (KD), INT-08 (KD) | — |
| FR-06 Orquestación | INT-01, UI-03, PERF-* | — |
| FR-07 Propagación de errores | INT-02, INT-03, RES-03a/d, UI-06 | — |
| FR-08 Fallo de Inventory | INT-05, RES-04a, UI-08 | — |
| FR-09 Listar reservas | INT-01, UI-05 | — |
| FR-10 Gateway | RES-04b (503 `UPSTREAM_UNAVAILABLE`), INT-09 (KD), UI-07, RES-02c (KD), SEC-02 (KD) | — |
| FR-11 UI | UI-01..08, D-18 (KD) | — |
| FR-12 Memoria y reinicio | Aislamiento por stack fresco (estrategia §6.3); RES-04c (KD D-19) | — |
| NFR-01 Rendimiento | PERF-SMOKE/LOAD/STRESS/SPIKE/SOAK, PERF-BOOKING-FULL (camino 201) | — |
| NFR-02 Concurrencia y consistencia | INT-06, RES-05b (KD), RES-06a/b, RES-04c (KD) | — |
| NFR-03 Degradación controlada | INT-05, RES-01..05 | Timeout inexistente (D-04, KD) |
| NFR-04 Contratos | CT-01..06 + CT-03a | — |
| NFR-05 Reproducibilidad | G1, CI-01, `.nvmrc` | — |
| NFR-06 Calidad de las pruebas | Auditoría `FINAL-REPORT.md` | — |
| NFR-07 Seguridad (observaciones) | SEC-01 (KD), SEC-02 (KD) | Fuera de los mínimos del enunciado |
