# Reserva360 – Informe de pruebas UI/E2E (Playwright)

Fuentes: `00-intake/assignment-analysis.md` (§4, D-06, D-10), `01-strategy/test-strategy.md` §5.4 (UI-01..UI-05) y §8.3 (known defects).
Fecha de ejecución: 2026-12-10. Entorno: Linux 6.8, Node v20.6.0 (nvm), npm 9.8.1, `@playwright/test` 1.66.0, Chrome for Testing 160.0.8195.19 (Chromium v1259, headless shell).

## 1. Qué se entrega

| Archivo | Propósito |
|---|---|
| `playwright.config.js` | `testDir: tests/ui`, solo proyecto `chromium` (Q-08), reporters `list` + `html` (`playwright-report/`) + `junit` (`test-results/ui-junit.xml`), `trace: on-first-retry`, screenshot y vídeo solo en fallo, `retries` 0 local / 1 con `CI`, `forbidOnly` en CI, sin `webServer` global, `locale: es-ES` |
| `tests/ui/fixtures.js` | Fixtures `stack`, `stackOptions`, `reservaPage`, `bookingPosts` |
| `tests/ui/pages/reserva-page.js` | Page Object ligero (locators + acción `book`) |
| `tests/ui/reserva.spec.js` | UI-01, UI-02, UI-03, UI-05 y UI-04 (5 variantes) – bloqueantes |
| `tests/ui/reserva-errors.spec.js` | UI-06, UI-07, UI-08 – negativos solo de UI, bloqueantes |
| `tests/ui/known-defects.spec.js` | SEC-01 (D-06) como KNOWN DEFECT con `test.fail()`, no bloquea |
| `package.json` | devDependency `@playwright/test` **1.66.0** (exacta); scripts `test:ui` y `test:ui:headed` (los scripts existentes no se tocaron) |
| `qa-deliverables/04-ui/ui-run.log` | Log de las 3 ejecuciones consecutivas + comprobación de procesos huérfanos |
| `qa-deliverables/04-ui/ui-regression-demo.log` | Log de la demostración de sensibilidad con la UI mutada |

No se modificaron `public/`, `src/` ni `tests/support/`. No se creó `.github/`. No se hizo commit.

## 2. Versión de Playwright (decisión)

- Se fija `@playwright/test@1.66.0` (exacta, `--save-exact`): es la última estable publicada; su `engines` es `node >=20`, compatible con Node 20.6.0. Se comprobó en la práctica (instalación, runner y Chromium funcionan con Node 20.6.0).
- A diferencia de `@pact-foundation/pact` (fijado en 16.4.0 por problemas ESM), Playwright es CommonJS y no tiene ese problema. Los specs y la config son CommonJS, como el resto del repo.
- Se pinea exacta porque cada versión de Playwright va con una build concreta de navegador (1.66.0 → Chromium v1259). Con `^` un `npm install` podría pedir otro navegador y romper CI de forma silenciosa.
- Navegador instalado: `npx playwright install chromium` (solo Chromium + headless shell + ffmpeg para el vídeo en fallo). En CI: `npx playwright install --with-deps chromium`.
- Comprobado tras el cambio de `package-lock.json`: `npm run test:integration` (21 tests: 18 pass, 3 todo/known defects, 0 fail) y `npm run test:contract` (consumer 5/5, provider 1/1) siguen en verde.

## 3. Diseño: fixtures y POM

**Una pila nueva por test (`stack`, scope test).** Los datos viven en memoria y no hay endpoint de reset (D-11). Una reserva hecha en un test cambiaría el resultado del siguiente (R-08). Por eso cada test arranca su propio inventory + booking + gateway reales en puertos libres, reutilizando `tests/support/stack.js` (`startStack({ withSpy:false, withGateway:true })`) tal cual está. El arranque cuesta unos 300–500 ms por test. Esto permite `fullyParallel: true` sin interferencias entre tests ni dependencia del orden.
- Teardown en `finally`: `stack.stop()` (SIGTERM y SIGKILL a los 2 s) se ejecuta siempre, pase o falle el test. Además, `service-harness.js` mata en `exit`/`SIGINT`/`SIGTERM` del worker los hijos que sigan vivos.
- Si un test falla de forma inesperada, se adjuntan al reporte los logs de los 3 procesos (`inventory.log`, `booking.log`, `gateway.log`).
- `assertSupportedNode()` falla rápido si Node < 20 (D-01, suspensión §8.3).
- `stackOptions` (opción de Playwright) permite cambiar la topología con `test.use()`. UI-07 usa `{ withInventory:false }` (Inventory caído desde el arranque).
- `INT_SRC_DIR` (ya soportado por el harness) permite apuntar a una copia de `src/` + `public/`. Se usa solo para la demo de regresión (§7).

**`bookingPosts`.** Registra con `page.on('request')` cada `POST /api/bookings/bookings` que emite el navegador. Sirve para afirmar que una petición se envió o no se envió.

**POM (`ReservaPage`).** Se introdujo porque 11 de las 13 pruebas iniciales repiten los mismos locators y la acción "rellenar y confirmar". Contiene solo locators y acciones; las aserciones están en los specs.

## 4. Locators

| Elemento | Locator | Motivo |
|---|---|---|
| Título | `getByRole('heading', {name:'Habitaciones disponibles', level:1})` | rol |
| Tarjetas | `getByRole('article')` | `<article>` tiene rol implícito |
| Tarjeta de una habitación | `getByRole('article').filter({ has: getByText(/^R101 · /) })` | línea visible "R101 · Suite · Capacidad 2". **No** se usa `hasText` sobre todo el article porque su textContent concatena "Suite AndinaR101…" (bug real encontrado en la primera ejecución, ver §6) |
| Disponibilidad | `card.getByText('Disponible' / 'No disponible', {exact:true})` | `exact` evita que "Disponible" coincida con "No disponible" |
| Campos | `getByLabel('Nombre del huésped')`, `getByLabel('Habitación')`, `getByLabel('Noches')` | `<label>` envolvente |
| Opciones del select | `getByLabel('Habitación').getByRole('option', {name:/^R103 /})` | rol `option` |
| Botón | `getByRole('button', {name:'Confirmar reserva'})` | rol |
| Mensaje | `getByRole('status')` | `#message` tiene `role="status"` |
| Estado del sistema | `locator('#system-status')` | `<div>` sin rol ni nombre accesible; ID permitido por la estrategia §5.4 |
| Reservas registradas | `locator('#booking-list')` | ídem |

No se usa XPath, `waitForTimeout`, sleeps, clases CSS ni `data-testid`. Todas las esperas son aserciones web-first. El final de la carga se detecta esperando el texto "Servicios operativos" o "Servicio no disponible". Las dos únicas comprobaciones puntuales, sin reintento (`bookingPosts.length` y `locator.count()` en SEC-01), se hacen después de un estado observable que garantiza que la acción ya terminó.

## 5. Matriz de recorridos y escenarios

| ID | Recorrido (estrategia) | Escenario | Aserciones principales | Tipo |
|---|---|---|---|---|
| UI-01 | J-01 | Carga inicial | h1 visible; `#system-status` = "Servicios operativos"; 3 `article`; h3 Suite Andina / Habitación Ejecutiva / Habitación Familiar; R101 y R102 "Disponible"; lista = "Todavía no hay reservas." | Bloqueante |
| UI-02 | J-01 (R-06) | R103 no seleccionable | Tarjeta R103 "No disponible" (y no "Disponible"); opciones del select = [placeholder, "R101 – Suite Andina", "R102 – Habitación Ejecutiva"]; 0 opciones `R103` | Bloqueante |
| UI-03 | J-02 | Reserva válida R101, 3 noches | `role=status` coincide con `^Reserva B\d{4} confirmada correctamente\.$`; 1 POST con body `{customerName:"QA Tester", roomId:"R101", nights:3}`; formulario reiniciado (nombre "", select "", noches "2") | Bloqueante |
| UI-04 ×5 | J-04 (D-10) | Nombre vacío (`valueMissing`); nombre de 1 carácter (`tooShort`, minlength=2); sin habitación (`valueMissing` en el select); 0 noches (`rangeUnderflow`); 31 noches (`rangeOverflow`) | El campo inválido recibe el foco; `validity.valid=false` con el flag esperado; `validationMessage` no vacío (sin comparar el texto, que depende del locale); `form.checkValidity()=false`; `role=status` vacío (el handler no se ejecutó); **0 POST**. Control positivo: al corregir y enviar, 201 y **exactamente 1 POST** (los eventos de request llegan en orden, así que el intento inválido no envió nada) | Bloqueante |
| UI-05 | J-02 (R-06) | Tras reservar R102, 4 noches | R102 pasa de "Disponible" a "No disponible"; la opción R102 desaparece (R101 sigue); `#booking-list` contiene exactamente `B000n · QA Tester · R102 · 4 noches · CONFIRMED` | Bloqueante |
| UI-06 | J-03 | R101 se agota entre la carga y el envío (otro cliente la reserva por la API de Booking como setup) | `role=status` = "La habitación no está disponible"; 1 POST; el formulario **no** se reinicia (el nombre se conserva) | Bloqueante, solo UI |
| UI-07 | J-05 | Inventory caído al cargar (`withInventory:false`) | "Servicio no disponible"; `role=status` = "Servicio temporalmente no disponible" (503 del gateway); 0 tarjetas; el select solo tiene el placeholder | Bloqueante, solo UI |
| UI-08 | J-05 | Inventory cae tras la carga (se detiene el proceso real) | `role=status` = "No fue posible comunicarse con Inventario"; la lista sigue vacía | Bloqueante, solo UI |
| SEC-01 | D-06 (R-09) | `customerName = <i id="qa-xss-probe">QA</i>` (payload inocuo, sin script ni diálogos) | Esperado: no existe `#qa-xss-probe` en el DOM y el texto aparece literal en la lista. **Observado: el elemento se crea (count = 1)**. Esto confirma D-06 en el navegador, que en el intake figuraba como "render no verificado" | KNOWN DEFECT, `test.fail()` + anotación `known-defect: D-06`, no bloquea |

Estos tests no repiten aserciones de API: no se comprueban status ni cuerpos de `/api/*`, salvo el 201 del control positivo de UI-04, que solo prueba que la petición salió. Los mensajes que se afirman son los que ve el usuario en `#message`.

## 6. Resultados reales

| Ejecución | Comando | Resultado | Exit |
|---|---|---|---|
| 1ª (desarrollo) | `npm run test:ui` | 10 passed, 3 failed: UI-01, UI-02 y UI-05. **Error del test, no de la app**: el filtro `hasText:/\bR101\b/` no coincidía porque el textContent del article es "Suite AndinaR101…". Se corrigió el locator (§4) sin debilitar ninguna aserción | 1 |
| 2ª | `npm run test:ui` | 13 passed (12 en verde + SEC-01 como fallo esperado) | 0 |
| Estabilidad 1/3 | `npm run test:ui` | 13 passed (3.3 s) | 0 |
| Estabilidad 2/3 | `npm run test:ui` | 13 passed (3.3 s) | 0 |
| Estabilidad 3/3 | `npm run test:ui` | 13 passed (3.6 s) | 0 |
| Headed (diagnóstico) | `npm run test:ui:headed` | 13 passed (10.4 s, 1 worker, DISPLAY=:0) | 0 |
| Tras añadir D-18 (2026-12-10) | `npm run test:ui` | **14 passed** (12 en verde + SEC-01 y D-18 como fallo esperado), 3.7 s; log en `04-ui/ui-run.log` | 0 |
| Regresión (§7) | UI mutada | 11 passed, **2 failed** (UI-02, UI-05) | **1** |

- Flaky = 0 en 3 ejecuciones consecutivas. Se cumple el criterio de §5.4 para declarar la suite estable.
- Procesos huérfanos tras las 3 ejecuciones: 0 procesos `src/(inventory|booking|gateway).js` y 0 navegadores de `~/.cache/ms-playwright` (ver el final de `ui-run.log`). Un primer conteo con `pgrep -fc ms-playwright` dio 2 porque coincidía con la propia shell. Se corrigió y queda anotado en el log.
- En la lista, SEC-01 aparece con `✘`, pero Playwright la cuenta como *expected failure* dentro de "passed" y no cambia el exit code. Si D-06 se corrige, aparecerá como "unexpectedly passed" y el exit code será 1. En ese momento hay que retirar `test.fail()`.
- Sanity de las otras suites tras instalar Playwright: integración 18 pass / 3 todo / 0 fail; contrato consumer 5/5 y provider 1/1.

## 7. Demostración de sensibilidad a regresiones

- Se copiaron `src/` y `public/` a `/tmp/claude-1000/s/985209103594/scratchpad/ui-mutant/`.
- En la copia de `public/app.js` se cambió `if (room.available) {` por `if (true) {`, es decir, se eliminó el filtro de habitaciones disponibles en el select.
- Se ejecutó `INT_SRC_DIR=<mutante>/src npx playwright test --reporter=list --output=<scratchpad>`. El gateway de la copia sirve el `public/` mutado.

Resultado: **exit 1**.
- **UI-02** falla: el select muestra "R103 – Habitación Familiar".
- **UI-05** falla: R102 sigue en el select tras reservarla (`toHaveCount(0)`, recibido 1).

El `public/` original no se modificó (sha256 de `public/app.js` registrado en `ui-regression-demo.log`).

## 8. Comandos

```bash
export PATH=/home/erlan/.nvm/versions/node/v20.6.0/bin:$PATH   # Node >= 20 obligatorio (D-01)
npm ci
npx playwright install chromium            # CI: npx playwright install --with-deps chromium
npm run test:ui                            # headless, list + html + junit
npm run test:ui:headed                     # diagnóstico visual, 1 worker
npx playwright show-report                 # abre playwright-report/
npx playwright test -g "UI-04"             # un subconjunto
CI=1 npm run test:ui                       # retries=1, trace en el primer reintento, forbidOnly, 2 workers
```

Artefactos (ya en `.gitignore`): `playwright-report/` (HTML), `test-results/ui-junit.xml` (JUnit para CI), `test-results/ui/` (screenshots, vídeo y trace en fallo, `error-context.md`).

## 9. Limitaciones y observaciones

- **Solo Chromium** (Q-08). No se cubren Firefox ni WebKit.
- El texto de la validación nativa depende del navegador y del locale, por eso no se afirma. La config fija `locale: es-ES` solo por consistencia.
- `getFreePort()` libera el puerto antes de que el servicio lo ocupe. Con workers en paralelo existe una ventana teórica de colisión, que no se observó en 5 ejecuciones completas. Si aparece en CI, la mitigación es `workers: 1`. La readiness por `/health` ya falla rápido con los logs adjuntos.
- **D-18 (registrado 2026-12-10 por decisión del usuario)**: tras un error de reserva (UI-06), la UI no recarga habitaciones ni reservas. R101 sigue apareciendo "Disponible" y seleccionable hasta recargar la página. Cubierto por la prueba known defect `D-18` en `tests/ui/known-defects.spec.js` (`test.fail()`, no bloquea; verificado que falla en la aserción "No disponible"). La suite UI pasa a 14 pruebas.
- **D-10**: la UI exige `minlength=2`, mientras que la API acepta 1 carácter. UI-04 solo verifica el lado UI. La discrepancia con la API corresponde a integración.
- **D-06** queda confirmado en el navegador mediante SEC-01: `customerName` se interpreta como HTML en "Reservas registradas".
- UI-08 detiene Inventory a mitad del test con `stack.inventory.stop()`. El `stop()` final de la pila es idempotente.
- Sin `.github/`. La integración en CI (job con `npx playwright install --with-deps chromium`, `CI=1`, y publicación de `playwright-report/` y `test-results/ui-junit.xml` como artifacts) corresponde al especialista de CI/CD.
