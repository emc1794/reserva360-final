# Reserva360: informe final de la auditoría QA independiente

| Campo | Valor |
|---|---|
| Fecha | 2026-12-10 (ejecución de la auditoría: 18:52–18:54, hora local -04:00) |
| Alcance | Todos los entregables QA: `docs/Enunciado_Proyecto_Final_Reserva360.docx` (§5.1–5.6, §6, §8, §9), `README.md`, `package.json`, `src/`, `public/`, `tests/` (integration, contract, ui, resilience, support), `pacts/`, `performance/`, `playwright.config.js`, `.github/workflows/ci.yml` y `qa-deliverables/00..07` con sus logs |
| Método | Revisión escéptica del código y los documentos, contraste de cada cifra con su archivo de evidencia y re-ejecución propia de las suites rápidas con Node 20.6.0 |
| Evidencia de la auditoría | `qa-deliverables/08-review/` (`env.log`, `test-*.log`, `perf-smoke.log`, `perf-smoke-results/`, `actionlint.log`, `summary-exit-codes.log`) |
| Estados usados | PASS · FAIL · NOT RUN · BLOCKED. Nada se marca como ejecutado sin un log que lo respalde |
| **Estado global** | **READY WITH GAPS** |

---

## 1. Resumen ejecutivo y evaluación por criterio de la rúbrica

**Veredicto: READY WITH GAPS.** Las suites técnicas son sólidas y reproducibles. En esta auditoría pasaron sin fallos integración, contrato, UI, resiliencia, k6 smoke y actionlint. Los huecos que impiden un "READY" son de evidencia y de documentación, no de calidad de las pruebas:

1. **No hay evidencia verificada de ejecuciones en GitHub (DEL-08: runs exitosos y fallidos).** Además, el supuesto de partida de los documentos ya no es cierto: el repositorio **sí** tiene un commit (`17a2070`) y un remoto `origin`, y `main` se subió (el reflog registra `update by push`; `git ls-remote origin` → `refs/heads/main = 17a2070`). Ese push a `main` debería haber disparado el workflow **en su versión del commit, que todavía no tiene G8**. El resultado de ese run es desconocido: no hay `gh` CLI y no se consultó la API. Queda en estado **BLOCKED** para la auditoría.
2. **El árbol de trabajo no coincide con lo subido.** G8, `test:resilience`, `tests/resilience/`, la prueba D-18 y varias actualizaciones de documentos están sin commitear (§3). Si se commitea `ci.yml` sin `package.json` y `tests/resilience/`, G8 fallará.
3. **La documentación de trazabilidad está desactualizada en varios puntos.** La matriz, la estrategia, el informe CI/CD y el README contienen afirmaciones ya falsas (§5.2). Además, **SEC-02 (D-13) figura como prueba documentada, pero no existe**.

> **Actualización 2026-12-10 — evidencia DEL-08 obtenida en GitHub Actions** (capturas aportadas por el usuario en `06-cicd/evidence/`):
> - **Run #2 · push a `main` (`be2f50a`) · Success** (10 m 16 s, 7 artifacts): G1, G2, G3, G8, G4, G5, `Quality Gates (G1–G5, G8)` y `Rendimiento extendido (k6)` (load, 7 m 15 s) en verde. Resumen G2: 21 tests, 18 pass, 0 fail. → `06-cicd/evidence/run-2-main-success.png`
> - **Run #3 · PR #1 `demo/failing-gate` → `main` (`06e0e78`) · Failure** (57 s, 4 artifacts): G1 ✅, G2 ✅, G8 ✅, **G3 ❌** (Pact: `$.status` esperado `HELD`, recibido `RESERVED` en CT-04), G4/G5/`perf-extended` omitidos, **`Quality Gates` ❌**. → `06-cicd/evidence/run-3-pr1-failing-gate.png`
> - Con esto el hallazgo **A-01 queda resuelto** en lo relativo a la evidencia. Pendiente solo: capturar el **merge bloqueado** (requiere marcar "Quality Gates (G1–G5, G8)" como required check en la protección de `main`) y **cerrar el PR #1 sin mergear**. El estado de los runs se toma de las capturas; la auditoría no consultó la API de GitHub.

No se encontraron secretos, datos personales reales en el código de pruebas ni métricas inventadas. Las cifras de load, stress, spike, gate-demo y stress-no-think coinciden con sus `summary.json`. La única excepción es la fila del smoke (§5.2, A-10).

### Evaluación cualitativa por criterio (sin nota numérica)

| Criterio (peso) | Evidencia verificada | Valoración | Qué le resta |
|---|---|---|---|
| Test Strategy y riesgos (15 %) | `01-strategy/test-strategy.md`: 11 riesgos con P/I/prioridad/mitigación, niveles justificados, herramientas, entornos y aislamiento, entrada/salida/suspensión/reanudación, gates G1–G7 y métricas | **Alta** | Secciones desactualizadas (dice "ninguna suite existe", Q-01 abierta, sin G8, `webServer`); SEC-02 prometida y no implementada |
| Integración (15 %) | 6 pruebas bloqueantes (21 casos con subtests) sobre procesos reales y proxy espía; los 5 escenarios del enunciado + concurrencia; 3 known defects. Re-ejecución: 18 pass / 0 fail / 3 todo | **Alta** | GET `/rooms/:id` 404 sin prueba; los known defects con `todo` ocultan cualquier fallo, no solo el del defecto |
| Contrato (15 %) | Pact V3 16.4.0: 7 interacciones generadas desde el `booking.js` real; verificación del `inventory.js` real con provider states que comprueban la precondición; demos de ruptura. Re-ejecución: 5/5 + 1/1, pact idéntico byte a byte | **Alta** | Sin broker ni `can-i-deploy` (aceptable); CT-05 usa un stub fuera del pact (documentado) |
| UI (15 %) | Playwright 1.66.0: 12 bloqueantes + 2 known defects (`test.fail`), locators por rol y label, sin XPath ni `waitForTimeout`, una pila nueva por test. Re-ejecución: 14 passed | **Alta** | El informe UI sigue contando 13 pruebas; `retries: 1` en CI puede dejar pasar flaky en verde |
| Rendimiento k6 (20 %) | 4 escenarios ejecutados (smoke, load, stress, spike), thresholds explícitos, métricas pedidas, análisis por fase, cuellos de botella y recomendaciones; interpretación honesta del 409/D-11. Smoke re-ejecutado: PASS | **Alta** | El p95 de la reserva mide sobre todo el camino 409 (el 201 solo tiene n=2, declarado); fila del smoke no respaldada por archivo; sin gráficas (basta con el resumen); soak NOT RUN (opcional) |
| Pipeline CI/CD y gates (15 %) | `ci.yml` con PR y push a `main`, G1–G5 + G8, agregador `quality-gates`, `pipefail`, artifacts `if: always()`, acciones fijadas por SHA (verificados), sin `continue-on-error` ni `|| true`. actionlint: 0 errores. Negativos simulados en local | **Media-alta** | **No hay run verde ni rojo verificado en GitHub (DEL-08)**; G8 sin commitear; protección de rama sin configurar |
| Documentación y demo (5 %) | README con comandos reales; matriz de trazabilidad; informes por capa | **Media** | La primera línea del README contradice el estado actual; matriz desactualizada; presentación (DEL-09) pendiente |

---

## 2. Matriz de cobertura requisito → artefacto → estado (con evidencia)

### 2.1 Requisitos del enunciado

| Req. | Exigencia | Artefacto | Estado | Evidencia |
|---|---|---|---|---|
| 5.1 | Estrategia: sistema, alcance, ≥5 riesgos, niveles, herramientas, entornos y datos, criterios, gates y métricas | `qa-deliverables/01-strategy/test-strategy.md` | **Cumple** (desactualizada, ver A-04) | §1–§11; 11 riesgos (§4); criterios §8.1–8.3; gates §8.6; métricas §9 |
| 5.2-1 | Reserva exitosa | `tests/integration/booking-inventory.int.test.js` INT-01 | **PASS** | `08-review/test-integration.log` |
| 5.2-2 | Habitación no disponible | INT-02 (409, 0 `reserve`, 0 reservas) | **PASS** | idem |
| 5.2-3 | Habitación inexistente | INT-03 (404 propagado) | **PASS** | idem |
| 5.2-4 | Datos inválidos sin llamar a Inventory | INT-04 (10 casos; espía = 0 llamadas) | **PASS** | idem |
| 5.2-5 | Fallo de Inventory sin reserva | INT-05a/b (503 + 0 reservas) | **PASS** | idem |
| 5.2-extra | Concurrencia o doble intento | INT-06 (5 POST → 1×201 + 4×409); RES-06a/b | **PASS** | idem + `test-resilience.log` |
| 5.3-1 | Disponibilidad 200 | CT-01 (+CT-03a, CT-06) | **PASS** | `08-review/test-contract.log`, `pacts/booking-api-inventory-api.json` |
| 5.3-2 | Inexistente 404 + estructura | CT-02 | **PASS** | idem |
| 5.3-3 | Conflicto 409 | CT-03 (carrera real; provider state reserva R102 por la API) | **PASS** | idem |
| 5.3-4 | Reserva de inventario 200 | CT-04 (valores exactos `reserved:true`, `status:"HELD"`) | **PASS** | idem |
| 5.3-5 | Error estable del proveedor | CT-05 (`POST reserve` R999 → 404 `{error:{code,message}}`) | **PASS** | idem |
| 5.3-req | Método, ruta, parámetros, request/response, códigos, campos obligatorios | Matchers por tipo, regex y valor exacto; `Content-Type`; sin body de petición | **Cumple** | pact: matchingRules sobre `roomId`, `available`, `checkedAt`, `error.message`; código exacto |
| 5.3-CI | Contratos en el pipeline | job `contract` (G3) + comprobación de deriva de `pacts/` | **PASS en GitHub** (run #2 verde; run #3 rojo por G3) | `ci.yml:155-200`; actionlint PASS; `06-cicd/evidence/` |
| 5.4-1 | Carga y habitaciones disponibles | UI-01 | **PASS** | `08-review/test-ui.log` |
| 5.4-2 | La no disponible no se puede seleccionar | UI-02 | **PASS** | idem |
| 5.4-3 | Reserva válida con confirmación | UI-03 | **PASS** | idem |
| 5.4-4 | Validación comprensible | UI-04 ×5 (`validity` + 0 POST + control positivo) | **PASS** | idem |
| 5.4-5 | La habitación sale de disponibles y la reserva aparece listada | UI-05 | **PASS** | idem |
| 5.5 | ≥4 escenarios con thresholds y las métricas `http_req_duration`, `http_req_failed`, `http_reqs`, `checks`; consulta y reserva por separado | `performance/scenarios/*.js`, `lib/*.js` | **Smoke PASS (re-ejecutado)**; load, stress y spike **PASS, ejecutados por el especialista y no re-ejecutados en la auditoría**; soak **NOT RUN** | `08-review/perf-smoke.log`; `performance/results/{load,stress,spike}/summary.json` (cifras coinciden, §4) |
| 5.5-análisis | Interpretación, cuellos de botella, recomendaciones, separar errores funcionales, saturación y entorno | `05-performance/performance-report.md` §3–§7 | **Cumple** | Limitación Q-04 declarada (§3) |
| 5.6-a | Checkout + Node | todos los jobs | **Implementado** | `ci.yml` |
| 5.6-b | Instalación reproducible + validación/build | G1 `npm ci` + `node --check` + `npm start` y readiness | **Implementado** | `ci.yml:53-112` |
| 5.6-c/d/e | Integración, contrato, UI | G2, G3, G4 | **Implementado** | idem |
| 5.6-f | Falla si cae una suite o el threshold del smoke | `pipefail` + exit 99 de k6 + `quality-gates` | **Implementado**; demostrado en local (N1, N3, gate-demo) y **en GitHub** (run #3: G3 rojo ⇒ `quality-gates` rojo) | `06-cicd/local-run/negative-checks.log`, `performance/results/smoke-gate-demo/run-meta.json` (exit 99) |
| 5.6-g | Artifacts | `upload-artifact` con `if: always()` en los 7 jobs con suites | **Implementado** | `ci.yml` |
| 5.6-h | Despliegue opcional tras los gates | — | **NOT RUN / fuera de alcance (Q-05)** | `cicd-report.md` §7 (diseño propuesto) |
| §6 DEL-01 | Repositorio Git | `origin/main` = `17a2070` | **Parcial**: lo subido no incluye resiliencia, G8 ni D-18 | `git status`, `git ls-remote origin` |
| §6 DEL-02..05 | Estrategia, suites, k6 y reporte | ver arriba | **Cumple** | — |
| §6 DEL-06 | Workflow(s) | `.github/workflows/ci.yml` | **Implementado** | actionlint PASS |
| §6 DEL-08 | Evidencia de runs exitosos y fallidos | Runs #2 (Success, push a `main`) y #3 (Failure, PR #1) | **PASS** (evidencia por capturas, incluido el merge bloqueado) | `06-cicd/evidence/*.png` |
| §6 DEL-07 | README | `README.md` | **Parcial** (A-05) | — |
| §6 DEL-09 | Presentación o demo | — | **NOT RUN** (no automatizable; responsabilidad humana) | — |

### 2.2 Requisitos funcionales y no funcionales derivados (intake)

| Req. | Cubierto por (bloqueante) | Known defect o diagnóstico | Estado |
|---|---|---|---|
| FR-01 listado | UI-01, k6 `rooms_list` | — | PASS |
| FR-02 `GET /rooms/:id` y 404 | Solo como helper de estado (INT, provider states, RES-04b vía gateway) | — | **Hueco: el 404 de `/rooms/:id` no tiene prueba** |
| FR-03 disponibilidad | CT-01/02/06, k6 `availability` | — | PASS |
| FR-04 reserve en inventario | INT-01/02/06, CT-03/04/05 | — | PASS |
| FR-05 validación | INT-04, UI-04 | INT-07 (D-02), INT-08 (D-03) | PASS + KD |
| FR-06 orquestación | INT-01 (orden de llamadas), UI-03, k6 | — | PASS |
| FR-07 propagación de errores | INT-02/03, CT-02/03/05, RES-03a/d | — | PASS |
| FR-08 503 si cae Inventory | INT-05, RES-03b/c, RES-04a, UI-08 | RES-02a (D-04) | PASS + KD |
| FR-09 listado de reservas | INT-01/06, UI-05 | — | PASS |
| FR-10 gateway, 503 `UPSTREAM_UNAVAILABLE` | **RES-04b** (código y status, bloqueante en G8); UI-07 (mensaje) | INT-09 (D-07), RES-02c (D-04) | PASS. **La matriz lo marca como hueco por error** (A-03) |
| FR-11 UI | UI-01..08 | SEC-01 (D-06), D-18 | PASS + KD |
| FR-12 estado en memoria | Aislamiento con una pila por test | RES-04c (D-19) | PASS + KD |
| NFR-01 rendimiento | PERF-SMOKE/LOAD/STRESS/SPIKE | — | PASS (load contra los objetivos del enunciado) |
| NFR-02 concurrencia | INT-06, k6 `booking_confirmed<=2` | — | PASS |
| NFR-03 degradación controlada | INT-05, RES-* | D-04, D-05 | PASS + KD |
| NFR-04 compatibilidad | CT-01..06 | — | PASS |
| NFR-05 reproducibilidad | `npm ci`, Node 20.6.0 fijado en CI | sin `.nvmrc` (Q-06) | Parcial |
| NFR-06 calidad de las pruebas | Esta auditoría | — | Cumple, con las observaciones A-06 y A-07 |

### 2.3 Riesgos R-01..R-11

| Riesgo | Pruebas | ¿Sin prueba? |
|---|---|---|
| R-01 doble reserva / inconsistencia | INT-01/02/05/06, RES-05a/06a/06b, consistencia en el teardown de k6; KD RES-04c, RES-05b | No |
| R-02 cambio de forma del proveedor | CT-01..06 + demos de ruptura | No |
| R-03 Inventory caído o lento | INT-05, RES-01..04; KD RES-02a/c | No |
| R-04 validación incompleta | INT-04, UI-04; KD INT-07/08 | No |
| R-05 Node < 20 | `assertSupportedNode()` en todas las suites; Node fijado en CI | Sin `.nvmrc` (mitigación local parcial) |
| R-06 UI permite una habitación no disponible o no se refresca | UI-02, UI-05, UI-06; KD D-18 | No |
| R-07 degradación bajo carga | PERF-* | No |
| R-08 pruebas no aisladas o flaky | Pila nueva por test; repeticiones documentadas (5×, 3×) | No (riesgo residual A-07) |
| R-09 XSS y reserva directa por el gateway | SEC-01 (D-06) | **D-13 / SEC-02 sin prueba** |
| R-10 pipeline que no bloquea | Negativos N1, N1b, N2, N3 en local; actionlint | **Sin run rojo real en GitHub** |
| R-11 el gateway enmascara errores | RES-04b, UI-07; KD INT-09, RES-02c | No |

---

## 3. Artefactos creados y cambiados

### 3.1 Entregables del proyecto (estado en git)

| Estado git | Rutas |
|---|---|
| **Commiteados y subidos** (`17a2070`, 103 archivos) | `.github/workflows/ci.yml` (sin G8), `package.json`/`package-lock.json` (sin `test:resilience`), `pacts/`, `performance/**`, `playwright.config.js`, `tests/{integration,contract,support,ui}/**`, `qa-deliverables/00..06/**`, `README.md`, `docs/` |
| **Modificados sin commitear** | `.github/workflows/ci.yml` (+ job `resilience`/G8, `quality-gates` renombrado), `README.md`, `package.json` (+ `test:resilience`), `qa-deliverables/00-intake/{assignment-analysis,traceability-matrix}.md`, `01-strategy/test-strategy.md`, `04-ui/ui-report.md`, `06-cicd/cicd-report.md`, `tests/ui/known-defects.spec.js` (+ D-18) |
| **Sin seguimiento** | `tests/resilience/**`, `qa-deliverables/07-resilience/**`, `qa-deliverables/08-review/**`, `qa-deliverables/FINAL-REPORT.md` |
| Ignorados (correcto) | `node_modules/`, `playwright-report/`, `test-results/`, `.idea/`, `.claude/` |

### 3.2 Archivos que creó o tocó esta auditoría

| Ruta | Acción |
|---|---|
| `qa-deliverables/FINAL-REPORT.md` | Creado (este informe) |
| `qa-deliverables/08-review/*` | Creados: logs de la ejecución y copia de los resultados del smoke de la auditoría |
| `performance/results/smoke/*` | `perf:smoke` los sobrescribió y después se **restauraron byte a byte** al estado previo a la auditoría (`diff -r` sin diferencias). Los resultados de la auditoría están en `08-review/perf-smoke-results/` |
| `pacts/booking-api-inventory-api.json` | Regenerado por `test:contract`; sha256 idéntico antes y después (`294abe6e…501e`) |
| `playwright-report/`, `test-results/` | Regenerados por `test:ui` (ignorados por git) |

No se modificó código de pruebas, `src/`, `public/`, el pipeline ni otros informes. No se hizo commit ni push.

---

## 4. Comandos ejecutados en la auditoría

Entorno (`08-review/env.log`): Node v20.6.0, npm 9.8.1, k6 v2.4.0 (dd9395906d), Playwright 1.66.0, Pact 16.4.0, Docker 29.1.3. `PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH`. Ejecución secuencial, sin otras suites en paralelo.

| # | Comando | Estado | Salida resumida | Log |
|---|---|---|---|---|
| 1 | `npm run test:integration` | **PASS** (exit 0, 2 s) | tests 21 · pass 18 · fail 0 · todo 3 (D-02, D-03, D-07). Los 3 `todo` fallan en la aserción del defecto (503≠400; `text/html`; `UP` con Inventory caído), no por otra causa | `08-review/test-integration.log` |
| 2 | `npm run test:contract` | **PASS** (exit 0, 3 s) | consumer 5/5; provider 1/1 (7 interacciones verificadas); pact sha256 sin cambios | `08-review/test-contract.log` |
| 3 | `npm run test:ui` | **PASS** (exit 0, 4 s) | 14 passed (12 bloqueantes + SEC-01 y D-18 como fallo esperado). `error-context.md` confirma que fallan en la aserción del defecto (`#qa-xss-probe` count=1; R101 sigue "Disponible") | `08-review/test-ui.log`, `test-results/ui/*/error-context.md` |
| 4 | `npm run test:resilience` | **PASS** (exit 0, 7 s) | tests 16 · pass 12 · fail 0 · todo 4 (RES-02a, RES-02c: D-04; RES-04c: D-19; RES-05b: D-05), cada uno con la aserción esperada | `08-review/test-resilience.log` |
| 5 | `npm run perf:smoke` | **PASS** (exit 0, 62 s) | 50 req (0,83 req/s), `http_req_failed` 0 %, checks 107/107, GET p95 6,0 ms, POST p95 35,7 ms, 201/409/inesperados = 2/4/0, 9/9 thresholds PASS | `08-review/perf-smoke.log`, `08-review/perf-smoke-results/` |
| 6 | `docker run --rm --user $(id -u):$(id -g) -v $PWD:/repo:ro -w /repo rhysd/actionlint:1.7.12 -no-color .github/workflows/ci.yml` | **PASS** (exit 0, sin salida) | 0 errores sobre la versión **actual** del workflow (con G8). La única evidencia anterior, `06-cicd/local-run/actionlint.log`, es de las 18:29 y anterior a G8 (`ci.yml` cambió a las 18:49) | `08-review/actionlint.log` |
| 7 | `git ls-remote https://github.com/<action> refs/tags/<tag>` para las 4 acciones fijadas | **PASS** | checkout v7.0.1, setup-node v7.2.0, upload-artifact v7.0.2 y setup-k6-action v1.3.0: SHA = tag (MATCH) | salida de consola (no persistida) |
| 8 | `git status`, `git log`, `git ls-remote origin` | Informativo | `main` = `origin/main` = `17a2070`, subido; 9 archivos modificados y 2 directorios sin seguimiento | — |
| 9 | `ps` tras las suites | **PASS** | 0 procesos `src/(inventory\|booking\|gateway).js` huérfanos | — |
| — | `npm ci` | NOT RUN | Se usó el `node_modules` existente; las versiones del lockfile coinciden con las instaladas (Pact 16.4.0, Playwright 1.66.0) | — |
| — | `npm run perf:load` / `perf:stress` / `perf:spike` | NOT RUN en la auditoría; **ejecutados por el especialista, no re-ejecutados en la auditoría** | Archivos presentes; cifras del informe = `summary.json`: load 5512 req, 0 %, GET p95 2,35, POST p95 4,58, 8/8 thresholds, exit 0 · stress 11930 req, 6/6, exit 0 · spike 2802 req, 7/7, exit 0 · gate-demo exit 99 · stress-no-think 1 369 520 req, exit 0 | `performance/results/*/summary.json`, `run-meta.json` |
| — | `npm run perf:soak` | **NOT RUN** (ni el especialista ni la auditoría) | Script entregado como opcional | — |
| — | Ejecución del workflow en GitHub Actions | **PASS / FAIL esperado** (ejecutado por el usuario, no por la auditoría) | Run #2 `be2f50a` en `main`: Success, todos los jobs verdes. Run #3 PR #1 `demo/failing-gate`: Failure, solo G3 rojo + `quality-gates` rojo | `06-cicd/evidence/` |

---

## 5. Defectos de la aplicación y hallazgos de la auditoría

### 5.1 Defectos de la aplicación (D-xx)

Los IDs son coherentes en `assignment-analysis.md`, en la estrategia §8.3 y en el código de las pruebas, salvo las etiquetas indicadas en A-08.

| ID | Descripción | Sev. | Prueba | Estado en la auditoría |
|---|---|---|---|---|
| D-01 | Node por defecto v12 sin `fetch` ⇒ todas las reservas dan 503 | Entorno (S1 si ocurre) | `assertSupportedNode()`; Node fijado en CI | Mitigado (sin `.nvmrc`) |
| D-02 | `roomId:""` → 503 en vez de 400 | S3 | INT-07 (todo) | Reproducido |
| D-03 | JSON malformado → 400 HTML | S4 | INT-08 (todo) | Reproducido |
| D-04 | `fetch` sin timeout (Booking→Inventory y gateway→servicios) | S2 | RES-02a, RES-02c (todo) | Reproducido (aborta a 2 s) |
| D-05 | Sin compensación: queda `HELD` sin reserva | S2 | RES-05b (todo) | Reproducido |
| D-06 | XSS almacenado vía `innerHTML` | S2 | SEC-01 (`test.fail`) | Reproducido en el navegador |
| D-07 | `/api/health` en UP con un upstream caído | S3 | INT-09 (todo) | Reproducido |
| D-08 | Envelope inconsistente (`data` sí/no) | S4 (observación) | Fijado por el contrato | Caracterizado |
| D-09 | Passthrough de errores de Inventory | Diseño | RES-03a, CT-02/03/05 | Caracterizado |
| D-10 | `minlength=2` en la UI frente a 1 carácter en la API | S4 | UI-04 (solo el lado UI) | Sin prueba de la discrepancia en la API |
| D-11 | Sin reset; solo 2 habitaciones reservables | Limitación | Aislamiento por pila; Q-04 | Asumido |
| D-12 | El enunciado dice "frontend → Booking"; en realidad pasa por el gateway | Documental | — | — |
| D-13 | `POST /api/inventory/rooms/:id/reserve` expuesto por el gateway | S2 | **SEC-02: NO EXISTE** | **Sin prueba** (A-02) |
| D-14 | "Repo sin commits ni remoto" | — | — | **Obsoleto**: el repo tiene commit y remoto (A-01) |
| D-15 | `dev.js` sin readiness | Código | G1 hace readiness | Mitigado |
| D-16 | Concurrencia correcta (1×201) | Comportamiento correcto | INT-06, k6 | PASS |
| D-17 | Módulos sin `export` | Testabilidad | Procesos reales | — |
| D-18 | La UI no se refresca tras un error de reserva | S3 | `known-defects.spec.js` D-18 (`test.fail`) | Reproducido. Primera evidencia persistida: `08-review/test-ui.log` |
| D-19 | Un reinicio aislado de Inventory permite doble reserva | S3 | RES-04c (todo) | Reproducido |

### 5.2 Hallazgos de la auditoría sobre los entregables

| ID | Sev. | Hallazgo | Evidencia (archivo:línea) |
|---|---|---|---|
| A-01 | **High** | **DEL-08 sin evidencia y documentos con un estado del repo falso.** Los documentos dicen "sin commits ni remoto" y "rama master", pero hay commit `17a2070` subido a `origin/main`. El run de ese push (pipeline sin G8, con `perf-extended`/load) no está verificado ni documentado. No existe evidencia de un run rojo real | `cicd-report.md:11,185,201` (L-7 "rama master"); `traceability-matrix.md:32`; `test-strategy.md:271,323,476`; `assignment-analysis.md:129` (D-14) |
| A-02 | **High** | **El árbol de trabajo diverge de lo subido.** G8 (`ci.yml:284-321`), `package.json` `test:resilience`, `tests/resilience/`, la prueba D-18 y 6 documentos no están commiteados. Commitear `ci.yml` sin el script y la suite rompería G8. El check requerido cambió de nombre ("Quality Gates (G1–G5, G8)") | `git status`; `cicd-report.md:210` |
| A-03 | Medium | **Matriz de trazabilidad desactualizada o incorrecta**: cabecera "el resto sigue en NOT STARTED" (l.3); artefacto `booking-inventory.test.js` en lugar de `.int.test.js` (l.10, también en `test-strategy.md:334`); UI "con webServer" (l.22, no se usa); RES "D-18 candidato" en lugar de D-19 (l.31); CI-01 "sin remoto ni push" (l.32); DOC-01/DOC-02 NOT STARTED (l.33-34) aunque existen; FR-10 "503 sin prueba" (l.49), cuando RES-04b lo cubre de forma bloqueante; faltan filas para INT-08/09, UI-06..08, SEC-01, D-18, CT-03a/CT-06, RES-02a..06b y G8; no hay columna de Quality Gate (el enunciado §7 pide trazabilidad riesgo→caso→resultado→QG) | `qa-deliverables/00-intake/traceability-matrix.md` |
| A-04 | Medium | **SEC-02 (D-13) prometida y no implementada.** La estrategia la lista como "prueba documentada" known defect y `contract-map.md` dice que D-13 está "cubierto en `tests/integration/`". No existe ninguna prueba que llame a `POST /api/inventory/rooms/:id/reserve` | `test-strategy.md:259,400`; `contract-map.md:293`; búsqueda `grep SEC-02\|D-13 tests/` sin resultados |
| A-05 | Medium | **Documentos que contradicen el estado actual**: README "no se incluyen pruebas automatizadas ni pipeline" (`README.md:3`) y sin enlaces a la estrategia, los informes ni la presentación; estrategia "Ninguna suite existe todavía: NOT RUN" (`test-strategy.md:9`), §8.6 sin G8 (l.424-434), §5.4 `webServer` (l.207), §6.4 "repo remoto no existe" (l.323); `assignment-analysis.md:121` D-06 "render no verificado" (ya verificado por SEC-01); informe de rendimiento "Integración en CI: NOT RUN: no se creó `.github/`" (`performance-report.md:248`); informe CI/CD §2, §5 y §9 sin G8 y con "13 passed" (l.165) | archivos citados |
| A-06 | Medium | **Los mecanismos de known defect ocultan fallos ajenos al defecto.** `test.fail()` cuenta **cualquier** fallo como esperado (por ejemplo, si la pila no arranca), y `{todo}` de `node:test` no cambia el exit code ante ningún fallo. Además, si el defecto se corrige, un `todo` que pasa no avisa: la afirmación "retirar la marca cuando pase" depende de la revisión humana. Esta auditoría comprobó a mano que hoy los 9 KD fallan en la aserción correcta | `tests/ui/known-defects.spec.js:10-28,30-52`; `tests/integration/known-defects.int.test.js`; `tests/resilience/*.res.test.js` |
| A-07 | Low | **Riesgo de flakiness por tiempos** en resiliencia: `elapsedMs < 1000` (`dependency-faults.res.test.js:149`, `recovery.res.test.js:31,58`), `>= 600` (`dependency-faults.res.test.js:44`), aborto a 400 ms frente a un retardo de 800 ms (`consistency.res.test.js:69-71`). En local hay margen amplio (~20 ms observados), pero los runners compartidos de GitHub no se han medido. `retries: 1` en CI (`playwright.config.js:18`) deja pasar un test flaky como verde (se reporta como "flaky", sin romper el gate). La ventana de carrera de `getFreePort()` está documentada | archivos citados |
| A-08 | Low | **Etiquetas D-xx incoherentes**: RES-04c figura como "TODO D-18 (candidato)" en `resilience-report.md:83` y la matriz cuenta "4 known defects: D-04×2, D-05, D-18 candidato" (`traceability-matrix.md:31`). Correcto: **D-19**; D-18 es el defecto de UI | archivos citados |
| A-09 | Low | **Incoherencias de política en la estrategia**: §8.4 S2 "bloquea salvo KD (D-04, D-06, D-13)" omite D-05, que ya es `todo` (`test-strategy.md:411`); los IDs RES de §5.6 (RES-01..03) no coinciden con los implementados (RES-01..06 con sufijos) | `test-strategy.md:243-252,411` |
| A-10 | Low | **La fila del smoke en el informe de rendimiento no está respaldada por ningún archivo**: el informe da 63 s, 0,83 req/s, GET p95 6,0, POST p95 48,0 y flow p95 52; el archivo commiteado (`performance/results/smoke/`, run 22:27Z de la simulación CI) da 61,3 s, 0,85, 5,5, 46,7 y 50. Los recuentos (52 req, 111 checks, 2/4/0) sí coinciden. El informe CI/CD ya avisa de la sobrescritura (§9) | `performance-report.md:83`; `performance/results/smoke/run-meta.json` |
| A-11 | Low | **El informe UI cuenta 13 pruebas y no persiste ninguna ejecución con 14** (tras añadir D-18). El "verificado que falla en la aserción" de D-18 no tenía log hasta esta auditoría | `ui-report.md:15,41,81-85,125`; `04-ui/ui-run.log` |
| A-12 | Low | **FR-02**: el 404 de `GET /rooms/:id` no tiene ninguna prueba (brecha aceptada en la estrategia §7, pero no cerrada) | — |
| A-13 | Low | El p95 del "flujo de reserva" del enunciado se mide en la práctica sobre el camino 409 (n=687 frente a n=2 para el 201 en load). Está declarado con honestidad (`performance-report.md:63`), pero el objetivo de 1500 ms no tiene validez estadística para una reserva completa | `performance/results/load/summary.json` |
| A-14 | Low | `perf-extended` solo depende de `perf-smoke`: en un push lanza load (~7,5 min) aunque `resilience` o `quality-gates` fallen | `ci.yml:343-347` |
| A-15 | Low | Contradicción interna en el informe de integración: "añadido a `package.json` con aprobación" (l.18) frente a "no se tocó `package.json`" (l.111) | `integration-report.md` |
| A-16 | Info | Duplicación aceptable entre niveles: INT-05b/RES-04a (caída de Inventory), INT-06/RES-06a/k6 (no doble reserva), INT-09/RES-04b (health D-07), CT-02/03 frente a INT-02/03 (passthrough). Aporta poco coste y cada nivel añade algo, pero conviene no ampliarla | — |
| A-17 | Info | Sin `.nvmrc` (Q-06); Node 20 sin soporte desde 04/2026 y fijado en 20.6.0 (documentado en `cicd-report.md` L-2); CT-05 usa un stub fuera del pact que simula un estado imposible en el proveedor real (documentado, L-4) | — |

Sin hallazgos de severidad Critical. Búsquedas sin resultados: secretos o tokens, `continue-on-error`/`|| true` en steps, XPath, `waitForTimeout`, `test.only`, TODO/FIXME pendientes, datos personales reales en las pruebas (solo nombres sintéticos "QA Tester" y similares).

---

## 6. Cómo reproducir cada capa

```bash
cd Reserva360
export PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH   # Node 20 obligatorio (el node del sistema es v12, D-01)
npm ci
npx playwright install chromium        # una vez (CI: --with-deps)

npm run test:integration   # G2 · esperado: 21 tests, 18 pass, 0 fail, 3 todo, exit 0 (~2 s)
npm run test:contract      # G3 · consumer 5/5 + provider 1/1; regenera pacts/ (debe quedar sin diff: git status -- pacts/)
npm run test:ui            # G4 · 14 passed (2 expected failures: SEC-01, D-18); reporte: npx playwright show-report
npm run test:resilience    # G8 · 16 tests, 12 pass, 0 fail, 4 todo (~7 s)
npm run perf:smoke         # G5 · ~62 s; exit 0 = thresholds OK; 99 = threshold incumplido. SOBRESCRIBE performance/results/smoke/
npm run perf:load          # ~7,5 min · perf:stress ~9 min · perf:spike ~4,5 min · perf:soak ~16 min (opcional)
REQUEST_TIMEOUT=1ms node performance/run-local.js smoke --out-dir smoke-gate-demo   # demo de gate rojo (exit 99)
docker run --rm --user $(id -u):$(id -g) -v $PWD:/repo:ro -w /repo rhysd/actionlint:1.7.12 -no-color .github/workflows/ci.yml
```

Pipeline: push o PR a `main` → Actions → workflow "CI". `workflow_dispatch` admite `perf_scenario` = load, stress, spike, soak o none. Para sensibilidad: `INT_SRC_DIR=<copia mutada de src>` (ver los informes 02, 03, 04 y 07).

---

## 7. Qué requiere aprobación humana

| Decisión | Por qué no la toma la automatización |
|---|---|
| **Commit y push del trabajo pendiente** (todo lo de §3.1 "sin commitear" y "sin seguimiento", en un solo commit o PR) | Escritura en el repositorio remoto |
| **Revisar el run de Actions del commit `17a2070`** y documentar su resultado | Requiere acceso a GitHub |
| **Generar la evidencia DEL-08**: un run verde y un run rojo intencional (rama `demo/failing-gate`, PR sin mergear) | Crea ramas y PRs |
| **Protección de `main`**: exigir PR y el check requerido "Quality Gates (G1–G5, G8)" | Configuración del repositorio |
| **Despliegue (G7 / Q-05)**: destino, entorno con revisores, secretos y OIDC | Fuera de alcance; requiere un destino real |
| **Thresholds provisionales**: smoke = objetivos de load; stress = 2× y 5 % de errores; spike = 5 % de errores y recuperación | Son objetivos de laboratorio sin línea base en GitHub |
| **Reglas de negocio y supuestos**: 409 como respuesta esperada en k6 (Q-04); gateway como punto de medida (Q-07); solo Chromium (Q-08); sin JUnit para `node:test` (Q-09); no corregir D-02..D-19 y tratarlos como KD (Q-03 ampliada con D-05, D-18 y D-19) | Decisión de producto y académica |
| **Versión de runtime**: mantener Node 20.6.0 (EOL) o migrar a Node 22 + Pact 17 | Riesgo de compatibilidad |
| **Presentación técnica (DEL-09)** | No automatizable |

**Estado de las preguntas abiertas (Q-01..Q-09):**

| Q | Estado real según la evidencia |
|---|---|
| Q-01 remoto y push | **Resuelta de hecho**: existe `origin` en GitHub y hubo push. Los documentos la siguen marcando como ABIERTA. Falta autorizar el push del trabajo pendiente y generar DEL-08 |
| Q-02 herramienta de contrato | Resuelta (Pact) |
| Q-03 known defects | Resuelta; la lista creció con D-05, D-18 y D-19 por decisión del usuario, según los documentos |
| Q-04 409 en k6 | **Abierta** (se aplica como supuesto) |
| Q-05 despliegue | **Abierta** (fuera de alcance) |
| Q-06 `.nvmrc` y devDependencies | **Parcial**: devDependencies y scripts añadidos con aprobación; `.nvmrc` pendiente |
| Q-07 gateway o directo en k6 | **Abierta** (se aplica el gateway como supuesto) |
| Q-08 navegadores | **Abierta** (solo Chromium como supuesto) |
| Q-09 JUnit para `node:test` | **Decidida de facto** (no; logs spec + job summary); falta confirmación |

---

## 8. Correcciones pendientes priorizadas

| Prio | Archivo | Acción concreta |
|---|---|---|
| **P1** | Repo / GitHub (humano) | Commitear **juntos** `ci.yml`, `package.json`, `tests/resilience/`, `tests/ui/known-defects.spec.js`, `qa-deliverables/07-resilience/`, `08-review/`, `FINAL-REPORT.md` y los documentos modificados; push a una rama y PR a `main` |
| **P1** | GitHub Actions (humano) | Revisar el run del push de `17a2070`; comprobar que el PR anterior pasa los 7 gates; descargar los artifacts |
| **P1** | Rama `demo/failing-gate` (humano) | Provocar un rojo (p. ej. `"HELD"`→`"RESERVED"` en una copia o en el expected de un test), capturar G2/G3 en rojo, `quality-gates` en rojo y el merge bloqueado; cerrar sin mergear |
| **P1** | `qa-deliverables/06-cicd/cicd-report.md` | Sustituir "NOT RUN, sin commits ni remoto" (l.11, L-1, L-7) por enlaces y IDs de los runs verde y rojo; integrar G8 en §2, §5 y §9; actualizar "13 passed" a 14 |
| **P1** | `qa-deliverables/00-intake/traceability-matrix.md` | Corregir A-03 (cabecera, nombre del archivo de integración, `webServer`, D-18→D-19, CI-01, DOC-01/02, FR-10); añadir las filas que faltan y una columna "Gate" (G1–G8) |
| **P2** | `tests/integration/` o `tests/ui/known-defects.spec.js` + `test-strategy.md` | Implementar **SEC-02 (D-13)** como known defect (`POST /api/inventory/rooms/R101/reserve` vía gateway → R101 `available:false` sin reserva) **o** retirar la afirmación de `test-strategy.md:259,400` y `contract-map.md:293` |
| **P2** | `README.md` | Quitar o actualizar la l.3; añadir una sección "Entregables QA" con enlaces a la estrategia, la matriz, los informes 02–07 y este informe; mencionar la presentación |
| **P2** | `qa-deliverables/01-strategy/test-strategy.md` | Actualizar l.9 (estado de ejecución), Q-01 (l.476), §6.4 (l.323), §5.4 (`webServer`), §8.6 (añadir G8), §8.4 (D-05 entre los KD), §5.6 (mapear a RES-01..06), nombre del archivo de integración en §7 |
| **P2** | `qa-deliverables/00-intake/assignment-analysis.md` | D-06 → VERIFICADO (SEC-01); D-14 → obsoleto o resuelto; añadir Q-07..Q-09 y R-11 o una referencia a la estrategia |
| **P2** | `qa-deliverables/07-resilience/resilience-report.md:83` | "TODO D-18 (candidato)" → "TODO D-19" |
| **P2** | `qa-deliverables/04-ui/ui-report.md` | Recuentos a 14 (§1, §3, §6), incluir D-18 en §1 y añadir un log de ejecución con 14 pruebas (puede citarse `08-review/test-ui.log`) |
| **P2** | `qa-deliverables/05-performance/performance-report.md` | Fila del smoke (l.83): usar los valores del archivo vigente o regenerar y conservar el run; l.248 "Integración en CI" → implementado (G5) |
| **P3** | `tests/integration/` | Añadir una prueba directa de `GET /rooms/R999` → 404 `ROOM_NOT_FOUND` (FR-02) |
| **P3** | `.nvmrc` | Añadir `20.6.0` (Q-06), con aprobación |
| **P3** | `tests/resilience/*.res.test.js` | Hacer configurables (variable de entorno) las cotas de tiempo, o subirlas, si aparecen falsos rojos en GitHub; vigilar la tasa de flaky de Playwright en los runs de CI |
| **P3** | Known defects | Añadir a la revisión de cada entrega un paso que confirme que cada KD falla en su aserción (como hizo esta auditoría), o separar el setup en un test bloqueante previo |
| **P3** | `.github/workflows/ci.yml:345` | `perf-extended: needs: [perf-smoke, quality-gates]` para no lanzar load si falla otro gate |
| **P3** | `performance/` | Medir el camino 201 con validez estadística (inventario configurable o reset solo para pruebas, rec. 7 del informe); gráficas opcionales a partir de `summary-export.json`/`resources.csv`; ejecutar el soak si se quiere cubrir la degradación acumulativa |
| **P3** | `integration-report.md:111` | Eliminar la contradicción sobre `package.json` |

---

## 9. Checklist de revisión humana

- [x] He revisado `git status` y el commit incluye `tests/resilience/`, `package.json` (`test:resilience`), `ci.yml` (G8) y la prueba D-18 a la vez.
- [x] El run de Actions del commit `17a2070` está revisado y su resultado documentado.
- [x] Hay un run **verde** completo (G1–G5, G8 y `quality-gates`): run #2 (artifacts: 7; descarga pendiente de confirmar).
- [x] Hay un run **rojo** intencional capturado como evidencia DEL-08: run #3, PR #1.
- [x] Captura del **merge bloqueado** en PR #1 (`06-cicd/evidence/pr-1-merge-blocked.png`; check "Quality Gates (G1–G5, G8)" marcado como *Required*, botón de merge deshabilitado).
- [ ] PR #1 cerrado sin mergear.
- [x] La protección de `main` exige el check "Quality Gates (G1–G5, G8)" (visible como *Required* en PR #1).
- [ ] Acepto los supuestos Q-04 (409 esperado), Q-07 (gateway), Q-08 (Chromium) y Q-09 (sin JUnit en `node:test`).
- [ ] Acepto no corregir D-02..D-07, D-13, D-18 y D-19 y su tratamiento como known defects.
- [ ] Decidido: SEC-02/D-13 se implementa o se retira de la estrategia.
- [ ] La matriz de trazabilidad, la estrategia, el README y los informes 04, 05, 06 y 07 están actualizados según §8.
- [ ] Los thresholds provisionales (smoke, stress, spike) están aprobados como objetivos de laboratorio.
- [ ] Decidido: despliegue (G7) fuera de alcance, o destino y aprobación definidos.
- [ ] Presentación técnica (DEL-09) preparada; cada integrante sabe explicar la arquitectura, la estrategia, las pruebas y el pipeline (enunciado §7).
- [ ] He leído `qa-deliverables/08-review/` y las cifras de este informe coinciden con los logs.

---

## 10. Correcciones aplicadas tras la auditoría (2026-12-10)

Aplicadas por el orquestador a petición del usuario (todas las P2 y las P1 documentales). Sin cambios en `src/`, `public/` ni `.github/`.

| Hallazgo | Corrección | Archivo(s) |
|---|---|---|
| A-01 / DEL-08 | Evidencia registrada: run #2 Success, run #3 Failure intencional (G3) y **merge bloqueado** con el check *Required* | `06-cicd/evidence/*.png`, `06-cicd/cicd-report.md` (anexos), §1 de este informe |
| A-03 | Matriz **regenerada** desde los nombres reales de las pruebas: filas de INT-07..09, SEC-01/02, D-18, CT-03a/06, UI-06..08, RES-01..06, G1 y CI-01; columna **Gate**; DOC-01/02 entregados; FR-10 cubierto por RES-04b; D-19 en lugar de "D-18 candidato" | `00-intake/traceability-matrix.md` |
| A-04 | **SEC-02 (D-13) implementada** como known defect: falla en la aserción del defecto (`status 200`) | `tests/integration/known-defects.int.test.js`; `02-integration/integration-report.md` (anexo) |
| A-05 | README: línea 3 actualizada y nueva sección "Entregables QA" con enlaces. Estrategia: estado de ejecución, fixture en lugar de `webServer`, §5.6 con RES-01..06, G8 en §8.6, Q-01 resuelta, repositorio remoto existente. Análisis inicial: D-06 verificado, D-14 resuelto, Q-01 resuelta, Q-06 parcial. Rendimiento: CI implementado y ejecutado. CI/CD: G8 en el diagrama y en las tablas de §2 y §5, L-1/L-7/L-8 resueltas, nombre del check requerido | `README.md`, `01-strategy/test-strategy.md`, `00-intake/assignment-analysis.md`, `05-performance/performance-report.md`, `06-cicd/cicd-report.md` |
| A-08 | `TODO D-18 (candidato)` → `TODO D-19` | `07-resilience/resilience-report.md` |
| A-09 | §8.4: D-05 incluido entre los known defects; §5.6 alineada con RES-01..06 | `01-strategy/test-strategy.md` |
| A-10 | Fila del smoke actualizada con los valores del archivo vigente (nota ¹ con los valores de la primera ejecución) | `05-performance/performance-report.md` |
| A-11 | Ejecución con 14 pruebas registrada y log regenerado | `04-ui/ui-report.md`, `04-ui/ui-run.log` |
| A-15 | Contradicción sobre `package.json` resuelta | `02-integration/integration-report.md` |

**Re-ejecución tras las correcciones (rama `main`, Node 20.6.0)** — logs en `08-review/post-fixes/`:

| Comando | Estado | Resultado |
|---|---|---|
| `npm run test:integration` | PASS | 22 tests: 18 pass, 0 fail, 4 KD (D-02, D-03, D-07, D-13) |
| `npm run test:contract` | PASS | consumer 5/5, provider 1/1; `pacts/` sin cambios |
| `npm run test:resilience` | PASS | 16 tests: 12 pass, 0 fail, 4 KD (D-04×2, D-05, D-19) |
| `npm run test:ui` | PASS | 14 passed (incluye SEC-01 y D-18 como fallo esperado) |

`perf:smoke` y actionlint no se repitieron: no cambió ningún archivo que les afecte.

**Siguen abiertas (P3, opcionales):** prueba del 404 de `GET /rooms/:id` (FR-02, A-12); `.nvmrc` (A-17); cotas de tiempo configurables en resiliencia (A-07); `perf-extended` dependiente de `quality-gates` (A-14); medición estadística del camino 201 y soak (A-13); limitación del mecanismo de known defects (A-06, mitigada con la verificación manual de cada KD). Preguntas Q-04, Q-05, Q-07 y Q-08 se mantienen como supuestos declarados; Q-09 decidida de hecho (sin JUnit en `node:test`).

**Valoración actualizada del orquestador:** con la evidencia DEL-08 completa y la documentación alineada, los huecos que motivaban "READY WITH GAPS" quedan cerrados. Lo pendiente es P3 opcional y la presentación (DEL-09).

---

## 11. Correcciones P3 aplicadas (2026-12-10/11)

| Hallazgo | Corrección | Evidencia |
|---|---|---|
| A-12 FR-02 | **INT-10**: `GET /api/inventory/rooms/R101` → 200 `{data: Room}` con claves y tipos; R999 → 404 `ROOM_NOT_FOUND`. Integración Gateway → Inventory, que es el consumidor real de ese endpoint. Bloqueante (G2) | `tests/integration/booking-inventory.int.test.js`; `02-integration/integration-report.md` (anexo) |
| A-17 / Q-06 | `.nvmrc` = `20.6.0`, alineado con `NODE_VERSION` del workflow | `.nvmrc`, `ci.yml:45`, README |
| A-07 | Cotas de tiempo de resiliencia escalables con `RES_TIME_SCALE` (1–10, por defecto 1), conservando la relación retardo/aborto | `tests/resilience/support/res-stack.js`; probado con escala 1 y 2, y con un valor inválido |
| A-14 | `perf-extended` con `needs: [perf-smoke, quality-gates]`: no se lanza el load si falla cualquier gate | `ci.yml`; actionlint 0 errores |
| A-13 | **Soak ejecutado** (931,8 s, 6/6 thresholds, sin degradación: RSS +3 a +5 MB). **Camino 201 medido con validez estadística** sin modificar la app: 30 stacks frescos, n = 60, p95 49,3 ms < 1500 ms; distribución bimodal (frío ~41 ms / caliente ~9 ms) | `performance/results/soak/`, `performance/results/booking-full/`, `performance/booking-full-latency.js` (`npm run perf:booking-full`); `05-performance/performance-report.md` (anexo) |
| A-06 | Procedimiento de verificación de known defects: precondiciones, diagnóstico, revisión en cada entrega y retirada de la marca cuando el defecto se corrija | `01-strategy/test-strategy.md` §8.3 |

**Ejecución final (rama `main`, Node 20.6.0)**, logs en `08-review/post-p3/`:

| Comando | Estado | Resultado |
|---|---|---|
| `npm run test:integration` | PASS | 23 tests: 19 pass, 0 fail, 4 KD |
| `npm run test:contract` | PASS | consumer 5/5, provider 1/1; `pacts/` sin cambios |
| `npm run test:resilience` | PASS | 16 tests: 12 pass, 0 fail, 4 KD |
| `npm run test:ui` | PASS | 14 passed (SEC-01 y D-18 como fallo esperado) |
| `npm run perf:soak` | PASS | k6 exit 0, 6/6 thresholds |
| `npm run perf:booking-full` | PASS | n = 60, p95 49,3 ms |
| actionlint 1.7.12 | PASS | 0 errores |

**No ejecutado en GitHub todavía:** los cambios de `ci.yml` (`perf-extended`) e INT-10 se validarán con el próximo push.

**Lo único que no se resuelve:** Q-04, Q-05, Q-07 y Q-08 se mantienen como supuestos declarados; el despliegue sigue fuera de alcance; la presentación (DEL-09) es del equipo.
