# Informe CI/CD (GitHub Actions) — Reserva360 (entregable DEL-06)

| Campo | Valor |
|---|---|
| Fecha | 2026-12-10 |
| Workflow | [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) (único fichero) |
| Fuentes | `package.json`, `package-lock.json`, `playwright.config.js`, `performance/run-local.js`, `tests/support/*`; estrategia §5.1, §5.8, §8.3, §8.5, §8.6; informes 02–05 |
| Validación estática | actionlint 1.7.12 + shellcheck 0.11.0 (Docker, repo montado en solo lectura): **0 errores** · `yaml.safe_load`: OK ([`local-run/actionlint.log`](local-run/actionlint.log)) |
| Simulación local de los jobs | **PASS** en todos los pasos con Node 20.6.0 y k6 v2.4.0 ([`local-run/results.txt`](local-run/results.txt), logs en [`local-run/ci-logs/`](local-run/ci-logs/)) |
| Comprobaciones negativas | Un fallo real hace fallar el gate; un pact que deriva hace fallar G3; el job agregador falla si algún gate no está en verde ([`local-run/negative-checks.log`](local-run/negative-checks.log)) |
| **Ejecución en GitHub** | **Ejecutado por el usuario** (2026-12-10): run #2 Success en `main` y run #3 Failure intencional en PR #1 (G3), con el merge bloqueado por el check requerido. Ver anexos al final y `evidence/`. Sin deploy |

---

## 1. Qué hay en el repositorio (lo que el pipeline puede ejecutar)

| Elemento | Situación real | Consecuencia en el pipeline |
|---|---|---|
| Scripts de test y rendimiento | `test:integration`, `test:contract:consumer`, `test:contract:provider`, `test:contract`, `test:ui`, `perf:smoke`, `perf:load`, `perf:stress`, `perf:spike`, `perf:soak` | Se usan **tal cual**. No se creó ni se cambió ningún script |
| Scripts de arranque | `start` (lanza los 3 procesos con `src/dev.js`), `start:gateway`, `start:inventory`, `start:booking` | `npm start` se usa en G1 para comprobar el arranque y que los 3 health responden UP |
| Build, lint y pruebas unitarias | **No existen.** La app es Node/Express en CommonJS y no se transpila. La estrategia (§5.1) descarta las unitarias porque la lógica está dentro de los handlers y extraerla exige tocar el código de negocio | No hay job de build ni de unitarias. Así se evita un job vacío que daría un verde engañoso. G1 hace las veces de "build": `npm ci` reproducible + `node --check` sobre `src/*.js` y `public/app.js` + arranque con readiness |
| Lockfile | `package-lock.json` v3, válido (`npm ci` funciona en local) | Se usa `npm ci` y la caché de npm de `actions/setup-node`, con clave sobre el lockfile |
| Runtime | `engines.node >=20`. Validado en local con 20.6.0. `@pact-foundation/pact` fijado en 16.4.0 (17.x exige Node 22; 16.5 falla por ESM en 20.6). `@playwright/test` 1.66.0 exacto | `NODE_VERSION: "20.6.0"` (ver §3) |
| Variables de entorno que leen los scripts | `CI` (playwright.config.js: `forbidOnly`, `retries: 1`, `workers: 2`), `PACT_DO_NOT_TRACK`, `PACT_LOG_LEVEL`, `CONTRACT_PACT_DIR`, `INT_READY_TIMEOUT_MS`, `INT_SRC_DIR`, `K6_BIN`, `THINK_TIME_SCALE`, `BOOKING_EVERY`, `REQUEST_TIMEOUT` | Solo se define `PACT_DO_NOT_TRACK=true`, que ya es el valor por defecto en `contract-config.js` y se deja explícito. GitHub define `CI=true` por sí mismo. No se inventa ninguna otra variable |

## 2. Jobs, dependencias y diagrama

```
                    ┌──────────────────────┐
 PR / push / manual │ validate  (G1)       │ npm ci · node --check · npm start + 3 health UP
                    └─────────┬────────────┘
                 ┌────────────┴─────────────┬──────────────────────────┐
        ┌────────▼─────────┐      ┌─────────▼──────────┐   ┌───────────▼──────────┐
        │ integration (G2) │      │ contract (G3)      │   │ resilience (G8)      │ test:resilience
        └────────┬─────────┘      └─────────┬──────────┘   └───────────┬──────────┘
                 │                          │          (va directo a quality-gates)
                 └────────────┬─────────────┘
                    ┌─────────▼────────────┐
                    │ ui (G4)              │ playwright install --with-deps chromium · test:ui
                    └─────────┬────────────┘
                    ┌─────────▼────────────┐
                    │ perf-smoke (G5)      │ setup k6 2.4.0 · perf:smoke (exit 99 = threshold incumplido)
                    └───┬──────────────┬───┘
     ┌──────────────────▼───┐    ┌─────▼──────────────────────────────────────────────┐
     │ quality-gates        │    │ perf-extended (solo push a main: load;             │
     │ if: always()         │    │  workflow_dispatch: load|stress|spike|soak|none)   │
     │ falla si G1–G5/G8≠ok │    └────────────────────────────────────────────────────┘
     └──────────────────────┘
     (G7 deploy: NO implementado, ver §7)
```

| Job | `needs` | Timeout | Comandos (todos existentes) | Gate | Duración esperada* |
|---|---|---|---|---|---|
| `validate` | — | 10 min | `npm ci`; `node --check src/*.js public/app.js`; `npm start` en segundo plano con `setsid` + sondeo de `:4001/health`, `:4002/health` y `:3000/api/health` (30 s cada uno); parada del grupo de procesos con `trap` | G1 | ~1 min |
| `integration` | validate | 10 min | `npm run test:integration` | G2 | ~1 min |
| `contract` | validate | 10 min | `npm run test:contract:consumer` → `npm run test:contract:provider` → `git status --porcelain -- pacts/` vacío | G3 | ~1 min |
| `resilience` | validate | 5 min | `npm run test:resilience` | G8 | ~30 s |
| `ui` | integration, contract | 20 min | `npx playwright install --with-deps chromium`; `npm run test:ui` | G4 | ~2–3 min |
| `perf-smoke` | ui | 10 min | `grafana/setup-k6-action` (k6 2.4.0); `npm run perf:smoke` | G5 | ~2 min |
| `quality-gates` | validate, integration, contract, ui, perf-smoke, resilience (`if: always()`) | 5 min | `jq` sobre `toJSON(needs)`: falla si algún resultado ≠ `success` (también `skipped` o `cancelled`) | Agregado G1–G5, G8 | segundos |
| `perf-extended` | perf-smoke | 40 min | `npm run perf:load` (push) o `npm run perf:<input>` (dispatch) | Señal post-merge (§4) | load ~7,5 min · stress ~9 · spike ~4,5 · soak ~16 |

\* Estimación a partir de los tiempos locales (`local-run/results.txt`) más la instalación en un runner limpio. No se ha medido en GitHub.

**Por qué integración y contrato van en paralelo.** Cada job de GitHub corre en su propia VM. Además, las dos suites levantan sus procesos en puertos libres que asigna el SO (`listen(0)`) y una instancia nueva por escenario. No comparten estado mutable, ni servicios, ni ficheros: el pact solo lo escribe `contract`. El paralelismo es seguro y recorta el tiempo total.

**Por qué UI y smoke van en serie después.** Es la pirámide aplicada como *fail fast*. Si falla un nivel bajo (más barato y con mejor diagnóstico), no se gastan minutos en instalar Chromium ni en arrancar k6, porque UI y rendimiento no aportan información sobre un flujo ya roto (estrategia §8.3: "Defecto S1 → suspender UI y rendimiento"). Smoke va al final porque mide latencias y no debe competir por CPU con otro job del mismo runner. Aquí no compite (cada job tiene VM propia), pero así sigue el orden de la estrategia §5.8.

**Consumer y provider en un mismo job.** El provider necesita el pact recién generado. Partirlo en dos jobs obligaría a un segundo `npm ci` y a pasar el pact por artifact a cambio de ~3 s de ejecución. El informe de contratos (§8) admite las dos formas. Los dos pasos son independientes, cada uno con su exit code y su log.

## 3. Decisiones técnicas

| Tema | Decisión | Justificación |
|---|---|---|
| Versión de Node | `NODE_VERSION: "20.6.0"`, exacta | Es la versión con la que se validaron en local **todas** las suites (informes 02–05 y esta simulación). Fijarla da paridad local↔CI. Con `'20'`, el runner resolvería la última 20.x (20.20.x según la documentación oficial), que no se ha probado con Pact 16.4.0. Se respeta `engines >=20`. **Limitación:** Node 20 está fuera de soporte desde abril de 2026. Ruta de actualización recomendada: pasar a Node 22 LTS junto con `@pact-foundation/pact` 17.x en un PR propio, cambiando solo `NODE_VERSION` y el pin de Pact |
| JUnit para `node:test` (Q-09) | **No se usa.** Los logs spec se publican como artifacts y el resumen (`tests/pass/fail/todo`) va a la *job summary* | Verificado en el CHANGELOG oficial de Node 20: el reporter `junit` se añadió en **v20.8.0** (commit 17a05b141d, PR #49614), así que no existe en 20.6.0. Además, `npm run test:integration -- --test-reporter=junit` **no es compatible**: npm añade el flag detrás de la ruta posicional y Node lo trata como un patrón de fichero de test. Se probó en local: `Could not find '.../--test-reporter=tap'`. Para tener JUnit habría que cambiar el script o subir Node a ≥ 20.8, y las dos cosas quedan fuera del alcance. Playwright sí genera `test-results/ui-junit.xml` |
| Shell | `defaults.run.shell: bash` | Con `shell: bash` explícito, GitHub ejecuta `bash --noprofile --norc -eo pipefail`. Sin él, usa `bash -e` **sin pipefail** y `npm run x \| tee log` daría verde aunque fallen los tests. Demostrado en local (N1b en `negative-checks.log`: exit 0 con 1 test real fallido) |
| Acciones | Fijadas por **SHA de commit**, con el tag en un comentario: `actions/checkout@3d3c42e…` (v7.0.1), `actions/setup-node@8fccf15…` (v7.2.0), `actions/upload-artifact@cf430e0…` (v7.0.2), `grafana/setup-k6-action@c47136d…` (v1.3.0) | SHA y tags comprobados con `git ls-remote` contra GitHub el 2026-12-10, y entradas revisadas en el `action.yml` de cada uno. Ninguna de las v7 rompe este uso: checkout v7 solo restringe `pull_request_target`/`workflow_run` y setup-node v7 solo elimina el `NODE_AUTH_TOKEN` ficticio. Fijar por SHA protege contra tags movidos |
| k6 | `grafana/setup-k6-action` v1.3.0 con `k6-version: 2.4.0` | Es la acción oficial de Grafana; su entrada es `k6-version`. Se revisó su `dist/index.js`: descarga `https://github.com/grafana/k6/releases/download/v<ver>/k6-v<ver>-linux-amd64.tar.gz`. Ese asset para v2.4.0 responde HTTP 200 y el tag `v2.4.0` existe (commit dd9395906d, el mismo que `k6 version` en local). `run-local.js` busca `k6` en el PATH (`K6_BIN` por defecto), que es donde lo deja la acción. **Verificado de forma estática; no ejecutado en GitHub** |
| Playwright | `npx playwright install --with-deps chromium` después de `npm ci` | Instala la build de Chromium que corresponde a la 1.66.0 del lockfile, solo Chromium (Q-08). Los navegadores no se cachean, como recomienda Playwright: `--with-deps` necesita `apt` en cualquier caso |
| Caché | `actions/setup-node` con `cache: npm` (clave = hash de `package-lock.json`) | Cachea `~/.npm` y no `node_modules`, así que `npm ci` sigue siendo reproducible |
| Seguridad | `permissions: contents: read` a nivel de workflow; `persist-credentials: false`; sin `secrets`; sin `pull_request_target`; las entradas de `workflow_dispatch` pasan por `env` y una lista permitida (`case`), nunca interpoladas en el script | Mínimo privilegio y nada de inyección por expresiones |
| Concurrencia | `group: workflow + (nº de PR o ref)`, `cancel-in-progress` solo en `pull_request` | En un PR, un push nuevo cancela el run obsoleto. En `main` no se cancela nada, para no perder runs de referencia |
| Runner | `ubuntu-24.04` (no `ubuntu-latest`) | Evita cambios silenciosos de imagen. Playwright 1.66 soporta `--with-deps` en 24.04 |

## 4. Triggers y política de rendimiento

| Evento | validate → integration ∥ contract → ui → perf-smoke → quality-gates | perf-extended |
|---|---|---|
| `pull_request` a `main` | Sí (gates bloqueantes del merge) | **No** |
| `push` a `main` | Sí | `perf:load` |
| `workflow_dispatch` (cualquier rama) | Sí | `perf_scenario`: `load` (por defecto), `stress`, `spike`, `soak` o `none` |

Justificación (estrategia §8.5):
- **smoke (1 min) en PR y push, bloqueante (G5).** Es barato y detecta regresiones graves de latencia o errores antes del merge. El exit 99 de k6 (threshold incumplido) se propaga y el job falla. Esto ya se demostró con `REQUEST_TIMEOUT=1ms` en el informe 05 (`performance/results/smoke-gate-demo/`).
- **load (~7,5 min) solo en push a `main` o bajo demanda.** Añadirlo a cada PR multiplicaría el tiempo de feedback (objetivo < 10 min, §8.5). Se ejecuta tras el merge como verificación del objetivo del enunciado (NFR-01). Si falla, el run de `main` queda rojo, pero no bloquea merges: es una señal post-merge para abrir un defecto o revertir.
- **stress, spike y soak solo con `workflow_dispatch`.** Duran entre 4,5 y 16 min, buscan límites (no criterios de aceptación de cada cambio) y en runners compartidos de GitHub sus números son ruidosos (CPU variable): sirven como diagnóstico, no como gate. Siempre van contra el stack efímero del propio runner (`run-local.js` usa 127.0.0.1), nunca contra un entorno compartido (§8.3).
- `perf-extended` depende de `perf-smoke`: si el smoke falla, no tiene sentido lanzar carga.

## 5. Quality Gates (mapeo con la estrategia §8.6)

| Gate | Implementación en `ci.yml` | Falla cuando | Known defects |
|---|---|---|---|
| **G1** Build y entorno | Job `validate`: setup-node 20.6.0, `npm ci`, `node --check`, `npm start` + 3 health `"status":"UP"` | Lockfile inválido, error de sintaxis, servicio que no arranca o no responde en 30 s (D-01 y D-15 cubiertos) | — |
| **G2** Integración | Job `integration`: exit code de `npm run test:integration` | Cualquier test no-`todo` falla (demostrado: N1 → exit 1) | INT-07/08/09 y SEC-02 son `{ todo: 'KNOWN DEFECT D-xx' }`: se ejecutan, salen en el log y la summary como `todo` y no cambian el exit code |
| **G3** Contrato | Job `contract`: consumer y provider por separado + comprobación de que `pacts/` coincide con el commit | Falla el consumer, falla la verificación del provider, o el pact regenerado difiere del versionado o aparece un pact nuevo sin versionar (demostrado: N2) | — |
| **G4** UI | Job `ui`: exit code de `npm run test:ui` con `CI=true` (1 reintento, `forbidOnly`) | Algún test falla tras 1 reintento o se ha dejado un `test.only` | SEC-01 (D-06, `tests/ui/known-defects.spec.js`) con `test.fail()`: si "fallan como se espera", pasan. Si el defecto se corrige, el test **falla** y obliga a quitar la marca (política §8.3) |
| **G5** Rendimiento smoke | Job `perf-smoke`: exit code propagado por `run-local.js` (0 / 99 / 107 / 108 / 2) | Threshold incumplido (99), stack no fresco (107/108) o k6 ausente (2) | — |
| **G8** Resiliencia | Job `resilience`: exit code de `npm run test:resilience` | Cualquier test no-`todo` falla | RES-02a/02c (D-04), RES-05b (D-05), RES-04c (D-19) como `todo` |
| **G6** Evidencias | `actions/upload-artifact` con `if: always()` en todos los jobs que ejecutan suites (§6) | — (no es bloqueante; garantiza el diagnóstico de los runs rojos) | — |
| **G7** Deploy | **No implementado** (Q-05). El job `quality-gates` es el punto de enganche (§7) | — | — |
| Agregado | Job `quality-gates` (`if: always()`): un solo check que se puede marcar como *required* en la protección de `main` | Algún job G1–G5 o G8 no es `success`, incluido `skipped` porque falló uno anterior (demostrado: N3) | — |

Cumplimiento de la prohibición §8.6: el workflow no tiene `continue-on-error`, ni `|| true`, ni pasos que solo impriman. Lo comprueba `grep -nE 'continue-on-error|\|\| *true' .github/workflows/ci.yml`, que solo encuentra la línea 12, el comentario de cabecera que enuncia la prohibición; ningún step los usa. No hace falta un job separado de known defects, porque cada suite ya los aísla con su propio mecanismo y el exit code sigue reflejando los fallos reales.

## 6. Artifacts (retención 14 días)

| Artifact | Contenido | Job |
|---|---|---|
| `g1-validate-logs` | `ci-logs/app-start.log` | validate |
| `g2-integration-logs` | `ci-logs/integration.log` (salida spec con los `todo` de known defects) | integration |
| `g3-contract-pacts-and-logs` | `pacts/booking-api-inventory-api.json`, `ci-logs/contract-consumer.log`, `ci-logs/contract-provider.log` | contract |
| `g4-ui-playwright` | `playwright-report/` (HTML), `test-results/ui-junit.xml`, `test-results/ui/` (trazas, capturas y vídeos de los fallos), `ci-logs/ui.log` | ui |
| `g5-perf-smoke` | `performance/results/smoke/` (`summary.md/json`, `summary-export.json`, `k6-output.log`, `resources.csv`, `run-meta.json`), `ci-logs/perf-smoke.log` | perf-smoke |
| `perf-<escenario>` | `performance/results/<escenario>/` y su log | perf-extended |

Además, `integration` y los jobs de k6 escriben en la *job summary* el resumen de tests y la tabla de thresholds (`summary.md`).

## 7. Despliegue (G7): fuera de alcance, cómo se añadiría

No se crea ningún job de despliegue (Q-05: no hay destino ni aprobación). Para añadirlo cuando se autorice:

1. En GitHub → Settings → Environments, crear un entorno (p. ej. `demo`) con *required reviewers* y la regla de despliegue limitada a la rama `main`.
2. Añadir un job así:
   ```yaml
   deploy-demo:
     needs: quality-gates            # implica G1–G5 en verde
     if: github.event_name == 'push' && github.ref == 'refs/heads/main'
     runs-on: ubuntu-24.04
     environment: demo               # aprobación manual + secretos del entorno
     permissions:
       contents: read                # (+ id-token: write solo si el proveedor usa OIDC)
     steps:
       - run: echo "pasos de despliegue del proveedor elegido"
   ```
3. Los secretos (si el proveedor los necesita) van en el **entorno**, nunca en el YAML. Sería mejor OIDC que tokens de larga duración.

No se despliega automáticamente a producción: el enunciado describe una app de laboratorio sin entorno productivo.

## 8. Secretos y variables requeridos

**Ninguno.** El workflow no usa `secrets.*` ni `vars.*`. `GITHUB_TOKEN` es el automático, de solo lectura (`contents: read`). Lo usan checkout y la acción de k6 para descargar el release. Variables de entorno definidas en el YAML, todas leídas por código existente o por el propio workflow: `NODE_VERSION`, `K6_VERSION`, `PACT_DO_NOT_TRACK`, `LOG_DIR`. Si se añade G7, los secretos del proveedor de despliegue irían en el environment `demo`.

## 9. Validación local (resultados reales, 2026-12-10)

Entorno: Linux 6.8.0 x86_64, Node v20.6.0 / npm 9.8.1, k6 v2.4.0, Chromium 1259 ya instalado. El script de simulación ejecuta los mismos comandos de los steps con `bash -eo pipefail` y `CI=true`. Se omitieron las acciones de checkout, setup-node, setup-k6 y upload, y `playwright install --with-deps` (necesita sudo/apt; el navegador ya estaba instalado).

| Paso (job) | Resultado | Exit | Tiempo | Detalle |
|---|---|---|---|---|
| `npm ci` (G1) | PASS | 0 | 1 s | 168 paquetes, 0 vulnerabilidades. Aviso `EBADENGINE` inocuo de `strip-json-comments` (informe 03 L-2) |
| `node --check src/*.js public/app.js` (G1) | PASS | 0 | <1 s | 5 ficheros |
| `npm start` + readiness de los 3 health (G1) | PASS | 0 | 1 s | Los 3 UP. Al terminar, los puertos 3000/4001/4002 quedan libres (parada de grupo correcta) |
| `npm run test:integration` (G2) | PASS | 0 | 2 s | 21 tests: 18 pass, 0 fail, 3 todo (D-02, D-03, D-07) |
| `npm run test:contract:consumer` (G3) | PASS | 0 | 1 s | 5/5 |
| `npm run test:contract:provider` (G3) | PASS | 0 | 2 s | 1/1 (verificación del pact) |
| Pact determinista (G3) | PASS | 0 | — | sha256 de `pacts/…json` idéntico antes y después de regenerar. Equivale localmente al check de `git status` (el repo no tiene commits) |
| `npm run test:contract` (agregado) | PASS | 0 | 3 s | consumer && provider |
| `npm run test:ui` con `CI=true` (G4) | PASS | 0 | 6 s | 13 passed (incluye los known defects con `test.fail`); 14 tras añadir D-18 (ver `04-ui/ui-run.log`) |
| `npm run perf:smoke` (G5) | PASS | 0 | 62 s | 52 requests, `http_req_failed` 0,00 %, checks 100 %, todos los thresholds PASS |

Comprobaciones negativas ([`local-run/negative-checks.log`](local-run/negative-checks.log)):

| ID | Qué se probó | Resultado |
|---|---|---|
| N1 | Regresión real: copia de `src/` en el scratchpad con `booking.js` devolviendo `PENDING` en vez de `CONFIRMED`, inyectada con `INT_SRC_DIR` (hook existente del harness; `src/` no se tocó). Mismo comando que el step de G2 | **exit 1**: INT-01 falla y los 3 known defects siguen como `todo` → G2 en rojo |
| N1b | La misma regresión sin `pipefail` (shell por defecto de GitHub sin `shell: bash`) | exit 0 → falso verde. Por eso se fija `defaults.run.shell: bash` |
| N2 | Script de deriva del pact en un repo git temporal | Sin cambios → 0 · pact modificado → 1 · pact nuevo sin versionar → 1 |
| N3 | Script de `quality-gates` con `needs` simulados | Todo `success` → 0 · `integration: failure` y los posteriores `skipped` → 1, y lista `integration, ui, perf-smoke` |

Efectos de la simulación en el árbol de trabajo (sin commit):
- `node_modules/` reinstalado por `npm ci`, como estaba previsto.
- `pacts/booking-api-inventory-api.json` regenerado **idéntico** (mismo sha256).
- `playwright-report/` y `test-results/` regenerados (están en `.gitignore`).
- **`performance/results/smoke/` se sobrescribió** con la ejecución de esta simulación (2026-12-10T22:27Z, exit 0, thresholds PASS). `perf:smoke` siempre escribe ahí. Los números pueden diferir ligeramente de los que cita `performance-report.md` para el smoke original. Si el especialista de rendimiento necesita la ejecución anterior exacta, hay que regenerarla o tomar estos valores. No se tocaron otros escenarios ni ficheros de `performance/`.

## 10. Cómo ejecutarlo en GitHub (pasos para el usuario; **hechos por el usuario el 2026-12-10**, ver anexos)

1. **Repositorio:** crear un repo en GitHub y, en local, `git add` + `git commit` incluyendo `.github/`, `pacts/`, `package-lock.json`, `tests/` y `performance/`. Revisar antes que `.idea/` no entre (no está en `.gitignore`, D-14). Renombrar la rama a `main` (hoy es `master`; los triggers apuntan a `main`): `git branch -M main`, luego `git remote add origin …` y `git push -u origin main`.
2. **Ver el run:** pestaña *Actions* → workflow "CI" → run del push. En `main` se ejecuta también `perf-extended` (load, ~7,5 min). Descargar los artifacts desde la página del run (evidencia de DEL-06 y del run verde de DEL-08).
3. **Protección de `main`:** Settings → Branches (o Rulesets) → exigir PR y marcar como *required status check* **"Quality Gates (G1–G5, G8)"**. Así un gate rojo bloquea el merge.
4. **Run rojo de evidencia (DEL-08):** crear una rama, p. ej. `demo/failing-gate`, con un cambio que rompa una aserción (por ejemplo, cambiar en un test de integración el `status` esperado `"CONFIRMED"` por `"PENDING"`, o romper el contrato cambiando `"HELD"` en `src/inventory.js`). Abrir un PR a `main` y capturar G2/G3 en rojo, `ui`/`perf-smoke` en *skipped*, `quality-gates` en rojo, el merge bloqueado y los artifacts con el log del fallo. Cerrar el PR **sin** mergear. Alternativa para el gate de rendimiento: lanzar en esa rama el smoke con `REQUEST_TIMEOUT=1ms` (exit 99), lo que requiere un cambio temporal en el step.
5. **Pruebas bajo demanda:** *Actions* → "CI" → *Run workflow* → elegir `perf_scenario` (`stress`, `spike`, `soak`, `load` o `none`).

## 11. Limitaciones y preguntas abiertas

| # | Limitación / pregunta | Impacto | Propuesta |
|---|---|---|---|
| L-1 | ~~Workflow NOT RUN en GitHub~~ **Resuelta**: runs #2 y #3 (anexo DEL-08) | No hay evidencia remota de DEL-06/DEL-08. La sintaxis y los comandos están validados en local; las acciones se comprobaron de forma estática | Seguir §10 |
| L-2 | Node 20.6.0 fijado y Node 20 ya EOL | Sin parches de seguridad del runtime; sin JUnit de `node:test` | PR aparte: Node 22 + Pact 17.x (+ reporter junit con un script nuevo y verificado) |
| L-3 | Sin JUnit para integración y contrato (Q-09) | GitHub no muestra los tests de `node:test` como anotaciones | Logs spec como artifact + resumen en la job summary |
| L-4 | Rendimiento en runners compartidos de GitHub | Latencias con ruido. Los thresholds del smoke son holgados (p95 < 800 ms), así que el riesgo de falso rojo es bajo pero no nulo | Si aparece algún falso rojo, reejecutar y comparar con `resources.csv`. Para medidas fiables, runner dedicado |
| L-5 | Puertos fijos 3000/4001/4002 en el step de readiness de G1 | Ninguno en GitHub (VM por job). En un runner self-hosted compartido podrían chocar | Las suites usan puertos libres; solo G1 usa los del README a propósito (valida `npm start` tal cual) |
| L-6 | `ci-logs/` no está en `.gitignore` | Solo se crea en el runner. Si alguien ejecuta los steps a mano en local, quedaría sin ignorar | Opcional: añadir `ci-logs/` a `.gitignore` (no se hizo: fuera del encargo) |
| L-7 | ~~La rama local es `master`~~ **Resuelta**: rama `main` en `origin` | Sin el renombrado no se dispara en push | `git branch -M main` (§10 paso 1) |
| L-8 | ~~Resiliencia sin suite ni script~~ **Resuelta**: G8 (anexo) | No hay gate de resiliencia | Fuera del alcance de este pipeline mientras no exista un script `test:*` correspondiente |

## 12. README

Se añadió al final de `README.md` una sección **"Pruebas y CI"** con los comandos reales. El contenido existente no se modificó.

## Anexo (2026-12-10) — Gate G8 · Resiliencia añadido

Por decisión del usuario se añadió el job `resilience` (G8) a `.github/workflows/ci.yml`: depende de `validate`, corre en paralelo a `integration`/`contract`, ejecuta `npm run test:resilience` (~7 s; known defects D-04, D-05 y D-19 como `todo`, no cambian el exit code), publica `g8-resilience-logs` con `if: always()` y forma parte de `quality-gates.needs` (check renombrado a "Quality Gates (G1–G5, G8)": actualizar el nombre del required status check en la protección de `main`). Esto resuelve la limitación L-8. Validado con actionlint 1.7.12: 0 errores. Ejecución en GitHub: NOT RUN (sin remoto). Detalle en `qa-deliverables/07-resilience/resilience-report.md` §7.

## Anexo (2026-12-10) — Evidencia de ejecución en GitHub Actions (DEL-08)

Ejecutado por el usuario en `emc1794/reserva360-final`; estados tomados de sus capturas (`evidence/`). Sustituye las menciones "NOT RUN / sin commits ni remoto / rama master" de este informe.

| Run | Disparador | Commit | Resultado | Jobs | Evidencia |
|---|---|---|---|---|---|
| #2 | push a `main` | `be2f50a` | **Success** · 10 m 16 s · 7 artifacts | G1 18 s, G2 24 s, G3 24 s, G8 28 s, G4 44 s, G5 1 m 18 s, `Quality Gates (G1–G5, G8)` 5 s, `Rendimiento extendido` (load) 7 m 15 s — todos ✅ | `evidence/run-2-main-success.png` |
| #3 | PR #1 `demo/failing-gate` → `main` | `06e0e78` | **Failure** · 57 s · 4 artifacts | G1 ✅, G2 ✅, G8 ✅, **G3 ❌** (Pact CT-04: `$.status` `RESERVED` ≠ `HELD`), G4/G5/`perf-extended` omitidos, **`Quality Gates` ❌** | `evidence/run-3-pr1-failing-gate.png` |

Lectura: el cambio incompatible del proveedor (`src/inventory.js`, `status:"RESERVED"`) **no** lo detectan integración, UI ni resiliencia (verificado también en local), y **sí** lo bloquea la verificación Pact (G3), que a su vez tumba el agregador `quality-gates`. Pendiente: required check en la protección de `main` para que el merge quede bloqueado, captura de ese estado y cierre del PR #1 sin mergear.

## Anexo (2026-12-10) — Merge bloqueado en PR #1

Captura `evidence/pr-1-merge-blocked.png`: PR #1 (`demo/failing-gate` → `main`, commit `06e0e78`) muestra "Some checks were not successful — 2 failing, 3 skipped, 3 successful". Fallan `CI / G3 · Contrato (consumer → provider)` (17 s) y `CI / Quality Gates (G1–G5, G8)`, este último marcado como **Required**; omitidos G4, G5 y `Rendimiento extendido`; en verde G1, G2 y G8. El botón "Merge pull request" está deshabilitado. Con esto la evidencia DEL-08 queda completa: run verde, run rojo intencional y merge bloqueado por el Quality Gate. Pendiente: cerrar el PR #1 sin mergear.

## Anexo (2026-12-10) — Ajustes P3

- **`perf-extended` ahora depende de `[perf-smoke, quality-gates]`** (hallazgo A-14): si falla cualquier gate (incluido G8) no se lanza el load de ~7,5 min. Como su `if` no usa `always()`, GitHub lo omite cuando alguna de sus `needs` no termina en `success`. actionlint 1.7.12: 0 errores. Ejecución en GitHub: pendiente del próximo push.
- **`.nvmrc` = `20.6.0`** (Q-06, A-17), igual que `NODE_VERSION` del workflow (comentario en `ci.yml` para mantenerlos alineados). En local: `nvm use`.
- **`RES_TIME_SCALE`** disponible para el job `resilience` si el runner resulta lento (ver `07-resilience/resilience-report.md`, anexo).
