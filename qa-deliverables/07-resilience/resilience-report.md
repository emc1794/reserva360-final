# Reserva360 — Informe de pruebas de resiliencia (07-resilience)

| Campo | Valor |
|---|---|
| Fecha de ejecución | 2026-12-10 |
| Entorno | **Solo local** (Linux 6.8, Node v20.6.0 vía nvm). Procesos reales de `src/` en puertos libres creados por cada prueba. Nada contra entornos compartidos ni productivos. |
| Comando | `npm run test:resilience` (= `node --test --test-reporter=spec tests/resilience/`) |
| Resultado | **16 pruebas: 12 PASS, 0 FAIL, 4 TODO (known defects)**, exit 0, ~7,2 s, idéntico en 3 ejecuciones consecutivas |
| Evidencia | `resilience-run.log` (3 ejecuciones + interrupción), `resilience-regression-demo.log` (sensibilidad), `integration-rerun.log` (no regresión de la suite de integración) |
| Entradas | `00-intake/assignment-analysis.md` (§4, D-04, D-05, D-07, D-09), `01-strategy/test-strategy.md` (§5.6 RES-01..03, §8.3), `02-integration/integration-report.md` (harness) |

> Alcance de las conclusiones: es una **simulación local acotada**. Demuestra cómo se comporta el código actual ante fallos concretos inyectados; **no** demuestra resiliencia de nivel productivo (red real, varios nodos, carga concurrente, despliegues, reinicios por orquestador).

---

## 1. Mapa de dependencias y puntos de fallo

```
Cliente/UI ──► Gateway :PORT (src/gateway.js)
                 │  /api/bookings/*  ──fetch (sin timeout, gateway.js:15)──► [FP-G] ──► Booking
                 │  /api/inventory/* ──fetch (sin timeout, gateway.js:15)──────────────► Inventory
                 │  /api/health  → UP fijo, no consulta upstreams (gateway.js:31, D-07)
                 ▼
               Booking :BOOKING_PORT (src/booking.js)  — estado en memoria (bookings[])
                 ├─ GET  {INVENTORY_URL}/rooms/:id/availability  (booking.js:21, sin timeout)  ──► [FP-I1]
                 └─ POST {INVENTORY_URL}/rooms/:id/reserve       (booking.js:28, sin timeout,  ──► [FP-I2]
                                                                   con efecto, NO idempotente)
               Inventory :INVENTORY_PORT (src/inventory.js) — estado en memoria (rooms[].available)
```

| Punto | Fallo posible | Manejo en el código (verificado) | Consecuencia observada |
|---|---|---|---|
| FP-I1 availability | caída (ECONNREFUSED), corte | `catch` → 503 `INVENTORY_SERVICE_UNAVAILABLE` (booking.js:42-44) | 503 en ~20 ms, sin efectos (RES-03c, RES-04a) |
| FP-I1 availability | lentitud | ninguno (espera lo que tarde) | latencia sumada 1:1 (RES-01) |
| FP-I1 availability | cuelgue | ninguno (sin timeout, D-04) | Booking no responde nunca (RES-02a) |
| FP-I1 availability | 4xx/5xx con JSON | passthrough status+body (booking.js:23, D-09) | 500 del proveedor llega tal cual al cliente (RES-03a) |
| FP-I1 availability | cuerpo no JSON | `.json()` lanza → `catch` → 503 | 503 (RES-03b) |
| FP-I2 reserve | 5xx JSON / corte antes de aplicar | passthrough / 503 | sin efectos (RES-03d) |
| FP-I2 reserve | respuesta perdida **después** de aplicar | `catch` → 503, sin compensación (D-05) | habitación HELD sin reserva, permanente (RES-05a/b) |
| Estado Inventory | reinicio aislado de Inventory | ninguno (memoria) | R101 vuelve a disponible ⇒ **doble reserva** (RES-04c, D-19) |
| FP-G gateway→Booking | caída | `catch` → 503 `UPSTREAM_UNAVAILABLE` (gateway.js:18-20) | 503 rápido + recuperación (RES-04b) |
| FP-G gateway→Booking | cuelgue | ninguno (sin timeout) | gateway no responde (RES-02c) |
| Health | dependencia caída | `/health` y `/api/health` devuelven UP fijo | UP con Inventory o Booking caídos (RES-04a/b, D-07) |

---

## 2. Matriz de mecanismos de resiliencia

| Mecanismo | ¿Existe? | Evidencia | Prueba que lo caracteriza | Estado hoy |
|---|---|---|---|---|
| Timeout de cliente HTTP (Booking→Inventory) | **No** | `booking.js:21,28`: `fetch` sin `signal` | RES-02a (TODO D-04), RES-02b | Defecto conocido D-04 |
| Timeout de cliente HTTP (Gateway→upstreams) | **No** | `gateway.js:15`: `fetch` sin `signal` | RES-02c (TODO D-04, mismo patrón) | Extensión de D-04 al gateway |
| Reintentos | **No** | No hay bucles ni librerías de retry; el proxy cuenta exactamente 1 llamada por petición | RES-03a..e, RES-05a (`count === 1`) | No aplica hoy (correcto para el POST) |
| Backoff exponencial + jitter | **No** | Sin reintentos no hay backoff | — (no aplicable: no hay nada que caracterizar) | Oportunidad de mejora |
| Circuit breaker | **No** | Cada petición vuelve a llamar a Inventory aunque falle de forma continua (RES-03e: 2 peticiones ⇒ 2 llamadas) | RES-03e (indirecto) | Oportunidad de mejora |
| Bulkhead / límite de concurrencia | **No** | Sin pool ni cola; peticiones colgadas se acumulan sin límite | RES-02b (el event loop sigue libre con 1 cuelgue; no se probó acumulación) | No probado bajo carga |
| Idempotencia de `POST /bookings` | **No** (sin idempotency key) | El 2º envío idéntico da 409, no la reserva original | RES-06a, RES-06b | Sin duplicado, pero resultado ambiguo para el cliente |
| Idempotencia de `POST /rooms/:id/reserve` | **No** | 2º reserve ⇒ 409 | RES-06a, mutación M2 | No reintentar a ciegas |
| Compensación / liberación de HELD | **No** | No hay endpoint `release` (D-11) ni rama de compensación | RES-05b (TODO D-05) | Defecto conocido D-05 |
| Fallback / degradación | Parcial | Errores de red → 503 controlado con modelo de error; errores HTTP del proveedor → passthrough (D-09) | RES-03a..d, RES-04a | Funciona para caídas, no para cuelgues |
| Health de dependencias / readiness | **No** | `/health` y `/api/health` responden UP fijo | RES-02b, RES-04a, RES-04b (diagnóstico), INT-09 (D-07) | Health ≠ flujo de negocio sano |
| Recuperación sin reinicio del consumidor | **Sí** (implícita: `fetch` sin estado de conexión persistente) | Booking y gateway vuelven a 201 al volver la dependencia, mismo PID | RES-02b, RES-03e, RES-04a, RES-04b | PASS |

---

## 3. Matriz de experimentos (hipótesis, inyección, señal, rollback, límite)

Todos los fallos se inyectan en `tests/resilience/support/fault-proxy.js`, un proxy HTTP en 127.0.0.1 interpuesto en `INVENTORY_URL` (Booking→Inventory) o `BOOKING_URL` (Gateway→Booking). Las caídas se hacen deteniendo **solo** procesos que la propia prueba lanzó. **Rollback común**: `t.after(() => stack.stop())` dentro de cada prueba (proxies cerrados destruyendo sus sockets; procesos SIGTERM→SIGKILL a 2 s); cada prueba usa instancias nuevas (estado inicial en memoria).

| ID | Hipótesis | Inyección (alcance) | Esperado | Señal observable | Límite de seguridad | Tipo |
|---|---|---|---|---|---|---|
| RES-01 | La latencia de Inventory se propaga 1:1 y la reserva completa si es menor que el límite del cliente | `delay` 300 ms en availability y en reserve (solo esa pila) | 201; latencia ≥ 600 ms; 1 llamada por endpoint | latencia cliente, contadores del proxy, estado de Booking e Inventory | cliente 5 s | Bloqueante |
| RES-02a | Ante cuelgue de Inventory, Booking debería responder 503/504 acotado | `hang` en availability | respuesta < 2 s | `aborted` del cliente | cliente 2 s; cuelgue liberado en teardown | TODO D-04 |
| RES-02b | Durante el cuelgue Booking sigue vivo, sin efectos, y se recupera sin reinicio | `hang` en availability, luego `releaseHung()` | `/health` 200; 0 reservas; R101 libre; 0 reserve; tras liberar 503; después 201 con mismo PID | health, contadores, PID | petición pendiente acotada a 10 s; polling acotado 3 s | Bloqueante |
| RES-02c | Ante cuelgue de Booking, el gateway debería responder 503/504 acotado | `hang` en `GET /bookings` (proxy Gateway→Booking) | respuesta < 2 s | `aborted` del cliente | cliente 2 s | TODO D-04 (gateway) |
| RES-03a | Un 5xx JSON de Inventory se reenvía tal cual y no reserva | `status` 500 JSON en availability | 500 + mismo body; 0 reserve; 0 reservas | body, contadores | — | Bloqueante (caracteriza D-09) |
| RES-03b | Un 5xx no JSON se convierte en 503 controlado | `status` 502 `text/html` en availability | 503 `INVENTORY_SERVICE_UNAVAILABLE` | status/código | — | Bloqueante |
| RES-03c | Un corte de conexión falla rápido, sin reintento ni efectos | `reset` en availability | 503 < 1 s; exactamente 1 intento | latencia, contador | — | Bloqueante |
| RES-03d | Un 5xx en reserve no deja efectos ni se reintenta | `status` 500 JSON en reserve (no llega a Inventory) | 500 passthrough; 1 reserve; R101 libre | contador, estado Inventory | — | Bloqueante |
| RES-03e | Fallo transitorio: Booking no lo absorbe; el reintento del cliente se recupera | `reset` 1 vez (`times:1`) en availability | 1º 503, 2º 201; 2 llamadas availability, 1 reserve | contadores | — | Bloqueante |
| RES-04a | Inventory cae y vuelve en el mismo puerto: Booking se recupera sin reinicio | parada real de Inventory y relanzamiento | 503 < 1 s durante la caída; 201 tras volver; mismo PID | status, PID, `/health` | solo procesos propios | Bloqueante |
| RES-04b | Booking cae detrás del gateway: 503 y recuperación sin reiniciar el gateway | parada real de Booking y relanzamiento | `UPSTREAM_UNAVAILABLE` < 1 s; R101 libre; tras volver 200/201; mismo PID | status, PID | solo procesos propios | Bloqueante |
| RES-04c | Un reinicio aislado de Inventory no debe permitir doble reserva | reservar R101, reiniciar solo Inventory, reservar R101 otra vez | 409 y 1 reserva de R101 | status, reservas de R101 | solo procesos propios | TODO D-19 |
| RES-05a | Si se pierde la respuesta de reserve ya aplicada, Booking no reintenta a ciegas el POST | `drop-after-forward` en reserve (Inventory real aplica el HELD) | 503; upstream 200; exactamente 1 reserve | contador, `upstreamStatus` | `times:1` | Bloqueante |
| RES-05b | Tras esa pérdida, el estado debe ser consistente (compensación/reconciliación) | igual que RES-05a | R101 libre **o** 1 reserva | estado de ambos servicios | — | TODO D-05 |
| RES-06a | Doble envío secuencial no duplica | — (sin fallo) | 201 y luego 409 `ROOM_UNAVAILABLE`; 1 reserva; 1 reserve | status, contadores | — | Bloqueante (caracterización) |
| RES-06b | Timeout del cliente con éxito diferido en servidor ⇒ resultado ambiguo | `delay` 800 ms en reserve; cliente aborta a 400 ms | la reserva se crea igualmente; el reintento da 409 (no la reserva original); 1 reserva | `aborted`, reservas, 409 | polling acotado 3 s | Bloqueante (caracterización) |

Correspondencia con la estrategia (§5.6): RES-01 de la estrategia (lento/colgado, D-04) → **RES-01 + RES-02a/b**; RES-02 (recuperación) → **RES-04a** (y RES-02b, RES-03e); RES-03 (upstream caído vía gateway) → **RES-04b** (+ RES-02c). La parte de RES-03 "la UI muestra *Servicio no disponible*" **no** se cubre aquí (nivel UI; queda para la suite Playwright).

---

## 4. Resultados reales

Tres ejecuciones consecutivas (`resilience-run.log`): **12 PASS / 0 FAIL / 4 TODO, exit 0** en las tres; 0 procesos de servicio vivos tras cada una. Interrupción con SIGINT al grupo a mitad de ejecución: exit 1 del runner y 0 procesos huérfanos.

| ID | Resultado | Valor observado (3 ejecuciones) |
|---|---|---|
| RES-01 | PASS | baseline 39–48 ms; con +300 ms ×2 → **610–612 ms**; 201 |
| RES-02a | **TODO (D-04)** | cliente aborta a **2000–2001 ms** sin respuesta; 1 petición retenida en el proxy |
| RES-02b | PASS | `/health` 200 UP durante el cuelgue; 0 reservas; R101 libre; 0 reserve; al cortar la conexión → 503; después 201 con el mismo PID |
| RES-02c | **TODO (D-04 gateway)** | cliente aborta a 2001 ms sin respuesta del gateway |
| RES-03a | PASS | 500 `{"error":{"code":"INTERNAL_ERROR",...}}` reenviado tal cual (passthrough D-09) |
| RES-03b | PASS | 503 `INVENTORY_SERVICE_UNAVAILABLE` |
| RES-03c | PASS | 503 en 20–21 ms; 1 llamada a availability |
| RES-03d | PASS | 500 passthrough; R101 libre; 0 reservas |
| RES-03e | PASS | 503 → (reintento del cliente) 201 |
| RES-04a | PASS | 503 en 21–23 ms; `/health` de Booking 200 UP con Inventory caído; 201 tras relanzar Inventory, mismo PID |
| RES-04b | PASS | GET/POST 503 `UPSTREAM_UNAVAILABLE`; `/api/health` 200 UP (D-07); recuperación 200/201 sin reiniciar el gateway |
| RES-04c | **TODO (D-19)** | 2º POST R101 → **201**; **2 reservas CONFIRMED de R101** en Booking |
| RES-05a | PASS | 503; Inventory respondió 200 (HELD aplicado); 1 sola llamada a reserve |
| RES-05b | **TODO (D-05)** | R101 HELD=true, 0 reservas; reintento del cliente → 409 `ROOM_UNAVAILABLE` (habitación perdida hasta reiniciar Inventory) |
| RES-06a | PASS | 201 B0001 → 409 `ROOM_UNAVAILABLE`; 1 reserva |
| RES-06b | PASS | cliente aborta a 400–402 ms; la reserva se crea en servidor; reintento → 409 |

### 4.1 Sensibilidad (¿detectan regresiones las pruebas no-TODO?)

Copias de `src/` en el scratchpad (`/tmp/claude-1000/s/985209103594/scratchpad/res-mut/<mutación>/`, con `node_modules` enlazado) ejecutadas con el mecanismo existente `INT_SRC_DIR` del harness. `src/` real intacto. Evidencia: `resilience-regression-demo.log`.

| Mutación en `booking.js` | Resultado | Pruebas que la detectan |
|---|---|---|
| M1: el `catch` responde 500 en vez de 503 | **exit 1**, 6 FAIL | RES-02b, RES-03b, RES-03c, RES-03e, RES-04a, RES-05a |
| M2: reintento ciego del `POST reserve` tras error de red | **exit 1**, 1 FAIL | RES-05a (el reintento recibe 409 y lo reenvía: `409 !== 503`) |
| M3 (corrección propuesta): `AbortSignal.timeout(1000)` en los 2 `fetch` | **exit 0**; RES-02a pasa a ✔ (503 en 1012 ms) y el resto sigue en verde | Confirma que el fix de D-04 es compatible con la suite; al aplicarlo en `src/` hay que **retirar el `todo` de RES-02a** |

### 4.2 No regresión de otras suites

`npm run test:integration` tras añadir la suite: **21 pruebas, 18 PASS, 0 FAIL, 3 TODO, exit 0**, 0 procesos vivos (`integration-rerun.log`). No se modificó `tests/support/`, `src/`, `public/`, `performance/` ni `.github/`. Único cambio fuera de `tests/resilience/`: script `test:resilience` añadido a `package.json`.

---

## 5. Defectos e implementación ausente (separados de fallos de prueba)

**Fallos de prueba reales: 0.** Los 4 TODO son brechas de implementación ya conocidas o nuevas, no fallos del arnés:

| ID | Severidad (§8.3) | Estado | Prueba | Nota para el orquestador |
|---|---|---|---|---|
| D-04 | S2 | **Confirmado por ejecución** (antes solo CÓDIGO) | RES-02a | Actualizar evidencia en `assignment-analysis.md` a VERIFICADO |
| D-04 (gateway) | S2 | **Nuevo alcance**: el mismo patrón existe en `gateway.js:15` | RES-02c | Ampliar D-04 o registrar como defecto separado |
| D-05 | S2 | **Confirmado por ejecución** con respuesta perdida tras aplicar reserve | RES-05b | D-05 no figura en la lista Q-03 de KNOWN DEFECT (D-02, D-03, D-04, D-06, D-07, D-13): se ha marcado `todo` según la instrucción recibida; **confirmar** su inclusión en §8.3 |
| D-19 | S3 (limitación de la arquitectura en memoria) | **Registrado 2026-12-10**: reinicio aislado de Inventory ⇒ doble reserva de la misma habitación | RES-04c | Registrar en el inventario de defectos y en la matriz de riesgos (R-01). FR-12 dice que el estado se pierde al reiniciar, pero no contempla el reinicio **parcial** |
| D-07 | S3 | Reconfirmado (gateway) y extendido a `/health` de Booking | RES-04a/b (diagnóstico) | Ya cubierto por INT-09 |
| D-09 | — | Caracterizado: un 500 del proveedor llega tal cual al cliente | RES-03a | Decisión de diseño; se fija con prueba bloqueante para detectar cambios |

---

## 6. Oportunidades de mejora priorizadas (diseño propuesto, no implementado)

| Prio | Mejora | Diseño propuesto | Riesgo/defecto | Cómo se verificaría |
|---|---|---|---|---|
| 1 | Timeout en Booking→Inventory | `fetch(url, { signal: AbortSignal.timeout(INVENTORY_TIMEOUT_MS) })` en `booking.js:21,28` (p. ej. 1–2 s, configurable). Para reserve, un timeout es un **resultado ambiguo**: responder 503/504 y no asumir que no se aplicó | D-04, R-03 | RES-02a pasa (demostrado con M3); retirar `todo` |
| 2 | Timeout en el gateway | Igual en `gateway.js:15`; responder 504 `UPSTREAM_TIMEOUT` | D-04 (gateway) | RES-02c pasa; retirar `todo` |
| 3 | Idempotency key en `POST /bookings` | Cabecera `Idempotency-Key` del cliente; Booking guarda clave→respuesta; el reintento devuelve la reserva original (201) en vez de 409; propagar la clave a `reserve` para que Inventory deduplique | RES-06b, D-05 | Nueva prueba: reintento con la misma clave tras timeout ⇒ misma reserva, 1 sola |
| 4 | Compensación/reconciliación de HELD | Endpoint `POST /rooms/:id/release` + compensación en Booking cuando reserve es ambiguo, o tarea de reconciliación que libere HELD sin reserva tras N minutos | D-05, D-11 | RES-05b pasa; retirar `todo` |
| 5 | Reintento **solo** en `GET availability` | Máx. 2 reintentos, backoff exponencial con jitter completo (p. ej. base 100 ms, tope 1 s), dentro de un presupuesto total menor que el timeout del cliente; solo para errores de red/5xx. **Nunca** reintentar `POST reserve` sin idempotency key (M2 demuestra el daño) | R-03 | Nueva prueba con `reset times:1`: 201 al primer intento del cliente y 2 llamadas a availability; RES-05a sigue exigiendo 1 reserve |
| 6 | Health de dependencias | Separar liveness (`/health`) de readiness (`/ready`) que compruebe Inventory/Booking con timeout corto | D-07 | INT-09 pasa; RES-04a/b pasan a afirmar `/ready` 503 |
| 7 | Circuit breaker | Tras N fallos consecutivos a Inventory, abrir el circuito (503 inmediato) durante un intervalo y sondear en semiabierto | R-03 | Prueba: con `hang`/`reset` continuo, tras N peticiones el proxy deja de recibir llamadas |
| 8 | Consistencia ante reinicios | Persistencia del inventario o reconstrucción de HELD a partir de las reservas de Booking al arrancar | D-19 | RES-04c pasa; retirar `todo` |
| 9 | Bulkhead | Límite de peticiones concurrentes hacia Inventory (cola acotada + 503 al llenarse) | R-03 | Prueba de acumulación de cuelgues (no implementada hoy) |

---

## 7. Integración en CI (APLICADA 2026-12-10 por decisión del usuario: job `resilience` (G8) en `.github/workflows/ci.yml`, incluido en `quality-gates.needs`; actionlint 0 errores)

Recomendación: **añadir un job `resilience` (G8) que dependa de `validate`, en paralelo a `integration`/`contract`, e incluirlo en `quality-gates.needs` como gate bloqueante.** Justificación: ~7 s, sin dependencias externas, 3 ejecuciones idénticas, los known defects no cambian el exit code (`todo`) y cualquier otra regresión sí (demostrado con M1/M2). Sustituye la limitación L-8 de `06-cicd/cicd-report.md`.

```yaml
  resilience:
    name: G8 · Resiliencia (local, acotada)
    needs: validate
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    steps:
      - name: Checkout
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - name: Setup Node ${{ env.NODE_VERSION }} (caché npm)
        uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: ${{ env.NODE_VERSION }}
          cache: npm
      - name: npm ci
        run: npm ci
      - name: npm run test:resilience
        run: |
          mkdir -p "$LOG_DIR"
          npm run test:resilience 2>&1 | tee "$LOG_DIR/resilience.log"
      - name: Resumen (incluye known defects como todo)
        if: always()
        run: |
          {
            echo "### G8 · Resiliencia"
            echo '```'
            sed -n -E '/^ℹ (tests|pass|fail|cancelled|skipped|todo|duration_ms)/p' "$LOG_DIR/resilience.log"
            echo '```'
          } >> "$GITHUB_STEP_SUMMARY"
      - name: Subir log de resiliencia
        if: always()
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: g8-resilience-logs
          path: ci-logs/
          retention-days: 14
```

y en `quality-gates`: `needs: [validate, integration, contract, ui, perf-smoke, resilience]` (y renombrar a "G1–G5, G8"). Riesgo a vigilar: las aserciones de tiempo con cota superior (`< 1000 ms` en fallos rápidos; observado ~20 ms) tienen margen ×50; si un runner muy cargado las hiciera inestables, la alternativa es mantener el job como informativo (fuera de `quality-gates.needs`) hasta acumular historial, **sin** `continue-on-error`.

---

## 8. Ejecución segura

```bash
export PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH   # Node 20 (D-01)
npm run test:resilience                                        # 16 pruebas, ~7 s
# Sensibilidad (opcional): apuntar el harness a una copia mutada de src/ con node_modules enlazado
INT_SRC_DIR=/ruta/a/copia/src node --test --test-reporter=spec tests/resilience/
```

- Solo 127.0.0.1 y puertos libres asignados por el SO; no usa 3000/4001/4002 ni toca una app ya levantada con `npm start`.
- Cada prueba crea y destruye su propia pila (`t.after` dentro de la prueba; no hay hooks `after` de nivel raíz, que en Node 20.6 cuelgan con hijos vivos).
- Todos los tiempos acotados: latencias inyectadas de 300–800 ms, cuelgues cortados por el cliente a 2 s (peticiones pendientes, máx. 10 s), polling ≤ 3 s, readiness ≤ 10 s. Sin sleeps fijos.
- Limpieza ante Ctrl+C verificada (0 huérfanos). Un `SIGKILL` al runner no puede interceptarse (igual que en integración).

## 9. Ficheros

| Fichero | Propósito |
|---|---|
| `tests/resilience/support/fault-proxy.js` | Proxy de fallos: `delay`, `hang`, `status`, `reset`, `drop-after-forward`, con reglas por método/ruta y `times` |
| `tests/resilience/support/res-stack.js` | Composición de la pila con proxies en ambos saltos; reinicio en el mismo puerto; cliente con límite duro; helpers (reutiliza `tests/support/service-harness.js` sin modificarlo) |
| `tests/resilience/dependency-faults.res.test.js` | RES-01, RES-02a/b/c, RES-03a..e |
| `tests/resilience/recovery.res.test.js` | RES-04a/b/c |
| `tests/resilience/consistency.res.test.js` | RES-05a/b, RES-06a/b |
| `package.json` | Nuevo script `test:resilience` (los existentes sin cambios) |

## 10. Limitaciones

- Simulación local con un solo proceso por servicio y sin carga: no evalúa acumulación de cuelgues, agotamiento de sockets ni comportamiento bajo concurrencia (eso correspondería a combinar k6 con el proxy de fallos).
- El "timeout ambiguo" de RES-05 se simula cortando la conexión tras la respuesta del proveedor; en red real también puede ocurrir por timeouts intermedios (balanceadores) no presentes aquí.
- No se cubre la UI ante fallos (mensaje "Servicio no disponible"); queda para la suite Playwright.
- Backoff/jitter y circuit breaker no se pueden probar porque no existen; solo se documenta su ausencia (contadores de llamadas) y el diseño propuesto.
- Un `/health` en UP no prueba que los flujos de negocio funcionen (RES-04a/b lo muestran con dependencias caídas).

## Anexo (2026-12-10) — Cotas de tiempo configurables (hallazgo A-07)

`tests/resilience/support/res-stack.js` exporta `scaled(ms)`, que multiplica por `RES_TIME_SCALE` (por defecto 1; rango válido 1–10; fuera de rango la suite falla con un error explícito). Se escalan los límites de "fallo rápido" (`< 1000 ms`), el límite del cliente ante cuelgues (2000 ms), los timeouts de health y de peticiones pendientes, y en RES-06b **tanto** el retardo inyectado (800 ms) **como** el aborto del cliente (400 ms), para conservar su relación. La cota inferior de RES-01 (`>= 600 ms`) no se escala: un runner lento solo la hace más holgada.

Verificado: `npm run test:resilience` → 16 tests, 12 pass, 4 todo (7,2 s); `RES_TIME_SCALE=2 npm run test:resilience` → mismo resultado (11,2 s); `RES_TIME_SCALE=0` → error de configuración. En CI se mantiene el valor por defecto; si aparecen falsos rojos por tiempos, basta con añadir `RES_TIME_SCALE: "2"` al `env` del job `resilience`.
