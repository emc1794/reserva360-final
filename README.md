# Reserva360 – Aplicación base del proyecto final

Aplicación académica funcional. La aplicación base se entregó sin pruebas ni pipeline. Este repositorio añade la estrategia de QA, las suites automatizadas (integración, contrato Pact, UI Playwright, resiliencia y rendimiento k6) y un pipeline de GitHub Actions con Quality Gates. Ver [Pruebas y CI](#pruebas-y-ci) y [Entregables QA](#entregables-qa).

## Arquitectura
- Frontend + Gateway: `http://localhost:3000`
- Inventory API: `http://localhost:4001`
- Booking API: `http://localhost:4002`
- Booking API consume Inventory API para comprobar y reservar la habitación.
- Gateway enruta las llamadas del navegador a los dos servicios.

## Requisitos
- Node.js 20 o superior
- npm

## Ejecución
```bash
npm install
npm start
```
Abrir http://localhost:3000

El comando inicia los tres procesos. Detener con Ctrl+C.

## Endpoints

### Inventory API (puerto 4001)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/rooms` | Lista habitaciones |
| GET | `/rooms/:id` | Detalle; 404 si no existe |
| GET | `/rooms/:id/availability` | Disponibilidad |
| POST | `/rooms/:id/reserve` | Marca habitación como no disponible; 409 si ya no está disponible |

### Booking API (puerto 4002)
| Método | Endpoint | Comportamiento |
|---|---|---|
| GET | `/health` | Estado del servicio |
| GET | `/bookings` | Lista reservas |
| POST | `/bookings` | Valida datos, consulta Inventory y solicita reservar |

Ejemplo de creación:
```json
{
  "customerName": "Ana Pérez",
  "roomId": "R101",
  "nights": 2
}
```
Respuesta exitosa: HTTP 201 con `data` y una reserva `CONFIRMED`.
Errores esperados: HTTP 400 `VALIDATION_ERROR`; HTTP 404 `ROOM_NOT_FOUND`; HTTP 409 `ROOM_UNAVAILABLE`; HTTP 503 `INVENTORY_SERVICE_UNAVAILABLE`.

### Gateway (puerto 3000)
- `GET /api/inventory/rooms`
- `GET /api/inventory/rooms/:id`
- `GET /api/inventory/rooms/:id/availability`
- `POST /api/inventory/rooms/:id/reserve`
- `GET /api/bookings/bookings`
- `POST /api/bookings/bookings`
- `GET /api/health`

## Datos iniciales
- R101 – Suite Andina – disponible
- R102 – Habitación Ejecutiva – disponible
- R103 – Habitación Familiar – no disponible

Los datos son en memoria y se reinician al reiniciar los procesos. La aplicación es una base de laboratorio, no un sistema productivo.

## Responsabilidad del equipo
El equipo debe crear desde cero:
1. Test Strategy.
2. Al menos 5 pruebas de integración.
3. Al menos 5 pruebas de contrato entre Booking API e Inventory API.
4. Al menos 5 pruebas UI.
5. Suite de rendimiento k6 con escenarios, thresholds e informe.
6. Pipeline CI/CD con Quality Gates y evidencias.

Se permite usar Playwright, Pact, Jest/Vitest, Supertest, k6 y GitHub Actions, u otras herramientas justificadas.

## Pruebas y CI
Requiere Node.js 20 (validado con 20.6.0, fijado en `.nvmrc`: ejecutar `nvm use`; con versiones anteriores Booking responde 503). Para rendimiento hace falta [k6](https://grafana.com/docs/k6/latest/set-up/install-k6/) (validado con v2.4.0).

```bash
npm ci
npm run test:integration          # integración Booking ↔ Inventory (node:test)
npm run test:contract             # contrato Pact: consumer (genera pacts/) y provider (verifica)
npx playwright install chromium   # una vez
npm run test:ui                   # UI/E2E con Playwright (Chromium)
npm run test:resilience           # resiliencia: fallos inyectados en local (timeouts, errores, recuperación); RES_TIME_SCALE=2 en máquinas lentas
npm run perf:smoke                # k6 smoke (1 min); también perf:load, perf:stress, perf:spike, perf:soak
npm run perf:booking-full         # latencia del camino completo de reserva (201) con 30 stacks frescos
```

Pipeline: `.github/workflows/ci.yml` (GitHub Actions) se ejecuta en `pull_request` y `push` a `main` y con `workflow_dispatch`, y aplica los Quality Gates G1–G5 y G8 (resiliencia). Detalle en `qa-deliverables/06-cicd/cicd-report.md`.

## Entregables QA
| Entregable | Ubicación |
|---|---|
| Análisis del enunciado, inventario de APIs y defectos (D-01..D-19) | [`qa-deliverables/00-intake/assignment-analysis.md`](qa-deliverables/00-intake/assignment-analysis.md) |
| Matriz de trazabilidad (requisito → riesgo → prueba → gate → estado) | [`qa-deliverables/00-intake/traceability-matrix.md`](qa-deliverables/00-intake/traceability-matrix.md) |
| Test Strategy (enunciado §5.1) | [`qa-deliverables/01-strategy/test-strategy.md`](qa-deliverables/01-strategy/test-strategy.md) |
| Pruebas de integración | [`qa-deliverables/02-integration/integration-report.md`](qa-deliverables/02-integration/integration-report.md) · `tests/integration/` |
| Pruebas de contrato (Pact) | [`qa-deliverables/03-contract/contract-report.md`](qa-deliverables/03-contract/contract-report.md) · `tests/contract/` · `pacts/` |
| Pruebas UI/E2E (Playwright) | [`qa-deliverables/04-ui/ui-report.md`](qa-deliverables/04-ui/ui-report.md) · `tests/ui/` |
| Rendimiento (k6): scripts, resultados y análisis | [`qa-deliverables/05-performance/performance-report.md`](qa-deliverables/05-performance/performance-report.md) · `performance/` |
| CI/CD, Quality Gates y evidencia de runs verde y rojo | [`qa-deliverables/06-cicd/cicd-report.md`](qa-deliverables/06-cicd/cicd-report.md) · `qa-deliverables/06-cicd/evidence/` |
| Resiliencia | [`qa-deliverables/07-resilience/resilience-report.md`](qa-deliverables/07-resilience/resilience-report.md) · `tests/resilience/` |
| Auditoría final y estado de cobertura | [`qa-deliverables/FINAL-REPORT.md`](qa-deliverables/FINAL-REPORT.md) |
| Presentación / demostración técnica | Responsabilidad del equipo (no automatizable) |

Los defectos reales de la aplicación no se corrigieron: se documentan como **known defects** con una prueba que afirma el comportamiento esperado y no bloquea el pipeline (ver la estrategia §8.3).
