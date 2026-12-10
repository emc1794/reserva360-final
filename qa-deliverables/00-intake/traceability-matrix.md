# Matriz de trazabilidad — Reserva360

Estado: actualizado 2026-12-10 tras las fases de integración y contrato; el resto sigue en NOT STARTED. Las rutas de artefacto son propuestas, salvo las ya implementadas.
Riesgos (R-xx) y defectos (D-xx): ver `assignment-analysis.md`.

## Pruebas obligatorias

| Test ID | Requisito | Riesgo | Nivel | Escenario (comportamiento real esperado) | Especialista | Artefacto propuesto | Evidencia de aceptación | Dependencias | Estado |
|---|---|---|---|---|---|---|---|---|---|
| INT-01 | FR-06 | R-01 | Integración | POST /bookings R101 → 201 CONFIRMED; Inventory pasa a `available:false`; GET /bookings la contiene | qa-integration-testing | `tests/integration/booking-inventory.test.js` | Reporte JUnit + aserciones de estado en ambos servicios | Inventario API (sección 4) | PASS (2026-12-10, verificado) |
| INT-02 | FR-07, FR-04 | R-01 | Integración | R103 → 409 `ROOM_UNAVAILABLE`; ninguna reserva creada | qa-integration-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| INT-03 | FR-07, FR-02/03 | R-02 | Integración | roomId inexistente → 404 `ROOM_NOT_FOUND` propagado; sin reserva | qa-integration-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| INT-04 | FR-05 | R-04 | Integración | Payload inválido → 400 `VALIDATION_ERROR` y **0 llamadas a Inventory** (proxy espía real entre servicios) | qa-integration-testing | idem + `tests/support/spy-proxy.js` | Contador de llamadas = 0 | idem | PASS (2026-12-10, verificado) |
| INT-05 | FR-08 | R-03 | Integración | Inventory caído → 503 `INVENTORY_SERVICE_UNAVAILABLE`; GET /bookings sin nuevas reservas | qa-integration-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| INT-06 (valorado) | NFR-02 | R-01 | Integración | N POST simultáneos sobre la misma habitación → exactamente 1×201, resto 409, 1 reserva (comportamiento ya verificado manualmente, D-16) | qa-integration-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| INT-07 (extra) | FR-05 | R-04 | Integración | `roomId:""` → se espera 400; **hoy da 503** (D-02) | qa-integration-testing | idem | Falla o known defect según Q-03 | Q-03 | KNOWN DEFECT D-02 (todo, no bloquea) |
| CT-01 | NFR-04, FR-03 | R-02 | Contrato | GET /rooms/{id}/availability → 200 `{roomId, available:boolean, checkedAt}` | qa-contract-testing | `tests/contract/consumer/*.pact.test.js`, `tests/contract/provider/verify.test.js`, `pacts/` | Pact generado + verificación del proveedor en verde | Q-02, inventario API | PASS (2026-12-10, verificado) |
| CT-02 | NFR-04, FR-03 | R-02 | Contrato | GET availability de una habitación inexistente → 404 `{error:{code:"ROOM_NOT_FOUND", message}}` | qa-contract-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| CT-03 | NFR-04, FR-04 | R-02 | Contrato | POST /rooms/{id}/reserve de una habitación no disponible → 409 `ROOM_UNAVAILABLE` | qa-contract-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| CT-04 | NFR-04, FR-04 | R-02 | Contrato | POST /rooms/{id}/reserve → 200 `{roomId, reserved:true, status:"HELD"}` (provider state: habitación disponible ⇒ instancia fresca) | qa-contract-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| CT-05 | NFR-04 | R-02 | Contrato | Estructura estable de error del proveedor (`error.code` y `error.message` string) — p. ej. POST reserve de una habitación inexistente → 404 | qa-contract-testing | idem | idem | idem | PASS (2026-12-10, verificado) |
| UI-01 | FR-01, FR-11 | R-06 | UI E2E | La página carga, muestra 3 tarjetas y el estado "Servicios operativos" | qa-ui-e2e-playwright | `tests/ui/*.spec.js`, `playwright.config.js` | Reporte HTML de Playwright + trace | Servidores aislados con webServer | PASS (2026-12-10, verificado) |
| UI-02 | FR-11 | R-06 | UI E2E | R103 aparece como "No disponible" y **no es una opción** del select "Habitación" | qa-ui-e2e-playwright | idem | idem | idem | PASS (2026-12-10, verificado) |
| UI-03 | FR-06, FR-11 | R-06 | UI E2E | Reserva válida → mensaje `Reserva B\d{4} confirmada correctamente.` | qa-ui-e2e-playwright | idem | idem | idem | PASS (2026-12-10, verificado) |
| UI-04 | FR-05, FR-11 | R-04 | UI E2E | Formulario incompleto → validación (nativa HTML5: `validity`, D-10) y sin POST enviado | qa-ui-e2e-playwright | idem | idem | idem | PASS (2026-12-10, verificado) |
| UI-05 | FR-11, FR-09 | R-06 | UI E2E | Tras reservar, la habitación pasa a "No disponible", desaparece del select y la fila aparece en "Reservas registradas" | qa-ui-e2e-playwright | idem | idem | idem | PASS (2026-12-10, verificado) |
| PERF-SMOKE | NFR-01 | R-07 | Rendimiento | 1 VU, 1 min; GET rooms/availability + reserva con tags separados | qa-performance-k6 | `performance/scenarios/*.js`, `performance/results/` | Resumen JSON + thresholds | Q-04 | PASS (2026-12-10, verificado) |
| PERF-LOAD | NFR-01 | R-07 | Rendimiento | Rampa hasta 20 VUs, 5–8 min; thresholds del enunciado | qa-performance-k6 | idem | idem + análisis | Q-04 | PASS (2026-12-10, ejecutado por el especialista; resultados en performance/results/) |
| PERF-STRESS | NFR-01 | R-07 | Rendimiento | Escalones de 40–60 VUs, 8–10 min; punto de degradación | qa-performance-k6 | idem | idem | Q-04 | PASS (2026-12-10, ejecutado por el especialista; resultados en performance/results/) |
| PERF-SPIKE/SOAK | NFR-01 | R-07 | Rendimiento | Pico a 40 VUs (3–5 min) o 10 VUs durante 15 min | qa-performance-k6 | idem | idem | Q-04 | PASS spike (2026-12-10); soak NOT RUN |
| RES-01 (opcional) | NFR-03 | R-03 | Resiliencia | Inventory lento o colgado → evidenciar la ausencia de timeout (D-04) de forma acotada | qa-resilience-testing | `tests/resilience/*` | Tiempo máximo observado y sin reserva fantasma | INT harness | PASS RES-01..06 (12 pass, 4 known defects: D-04×2, D-05, D-18 candidato), 2026-12-10, verificado |
| CI-01 | DEL-06 | R-10 | CI/CD | PR→main y push→main: checkout, Node 20, `npm ci`, integración, contrato, UI, smoke k6, artifacts | qa-cicd-pipeline | `.github/workflows/ci.yml` | Run verde + run rojo intencional | Q-01, todos los scripts reales | IMPLEMENTADO; comandos PASS en local; run en GitHub NOT RUN (Q-01: sin remoto ni push) |
| DOC-01 | DEL-01 | todos | Estrategia | Test Strategy completa (5.1) | qa-test-strategy | `qa-deliverables/01-strategy/test-strategy.md` | Revisión | Este intake | NOT STARTED |
| DOC-02 | DEL-07/08 | — | Documentación | README de QA + FINAL-REPORT | orquestador + qa-deliverables-review | `README.md` (sección QA), `qa-deliverables/FINAL-REPORT.md` | Comandos reproducidos | Todo | NOT STARTED |

## Cobertura de requisitos (inversa)

| Requisito | Cubierto por |
|---|---|
| FR-01 | UI-01, PERF-* |
| FR-02 | INT-03 (indirecto) — *sin prueba directa de GET /rooms/:id; se propone añadir una INT/API extra* |
| FR-03 | CT-01, CT-02, PERF-* |
| FR-04 | INT-01, INT-02, CT-03, CT-04, CT-05 |
| FR-05 | INT-04, INT-07, UI-04 |
| FR-06 | INT-01, UI-03, PERF-* |
| FR-07 | INT-02, INT-03 |
| FR-08 | INT-05, RES-01 |
| FR-09 | INT-01, UI-05 |
| FR-10 | UI-* (indirecto) — *503 `UPSTREAM_UNAVAILABLE` sin prueba propuesta todavía* |
| FR-11 | UI-01..05 |
| FR-12 | Estrategia de aislamiento (DOC-01) |
| NFR-01 | PERF-* |
| NFR-02 | INT-06 |
| NFR-03 | INT-05, RES-01 |
| NFR-04 | CT-01..05 |
| NFR-05 | CI-01 |
| NFR-06 | Revisión final (qa-deliverables-review) |
