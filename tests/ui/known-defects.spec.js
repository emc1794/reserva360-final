"use strict";
/**
 * KNOWN DEFECTS de UI (test-strategy §8.3, Q-03). Cada prueba afirma el comportamiento ESPERADO
 * y se marca con test.fail() + anotación known-defect: hoy "falla como se espera" y NO bloquea.
 * Si el defecto se corrige, Playwright la reportará como "unexpectedly passed" (rojo): entonces
 * se retira la marca y pasa a ser bloqueante.
 */
const { test, expect } = require("./fixtures");

test("SEC-01 customerName con marcado HTML se muestra como texto, no se interpreta (D-06)", {
  annotation: [
    { type: "known-defect", description: "D-06: public/app.js interpola customerName con innerHTML (XSS almacenado)" },
    { type: "payload", description: "Sintético e inocuo: <i id=\"qa-xss-probe\">QA</i> (sin script ni diálogos)" }
  ]
}, async ({ reservaPage }) => {
  test.fail(true, "KNOWN DEFECT D-06");
  const payload = '<i id="qa-xss-probe">QA</i>';

  await reservaPage.book({ customerName: payload, roomId: "R101", nights: 2 });
  await expect(reservaPage.message).toHaveText(/^Reserva B\d{4} confirmada correctamente\.$/);
  const bookingId = (await reservaPage.message.textContent()).match(/B\d{4}/)[0];
  // Render de la lista terminado (estado observable) antes de inspeccionar el DOM.
  await expect(reservaPage.bookingList).toContainText(bookingId);

  // Esperado: el marcado NO se convierte en un elemento del DOM (comprobación puntual, sin reintentos).
  expect(await reservaPage.page.locator("#qa-xss-probe").count(), "el payload se inyectó como HTML").toBe(0);
  await expect(reservaPage.bookingList).toContainText(payload);
});
