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

test("D-18 tras un error de reserva la UI refleja que la habitación ya no está disponible", {
  annotation: [
    { type: "known-defect", description: "D-18: public/app.js solo recarga habitaciones y reservas tras un éxito; ante un error (p. ej. 409) la habitación sigue mostrándose \"Disponible\" y seleccionable" }
  ]
}, async ({ reservaPage, stack }) => {
  test.fail(true, "KNOWN DEFECT D-18");
  await expect(reservaPage.roomOption("R101")).toHaveCount(1);

  // Otro cliente reserva R101 por la API después de que la pantalla cargó (mismo setup que UI-06).
  const other = await fetch(`${stack.booking.url}/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ customerName: "Otro Cliente", roomId: "R101", nights: 1 })
  });
  expect(other.status).toBe(201);

  await reservaPage.book({ customerName: "QA Tester", roomId: "R101", nights: 2 });
  await expect(reservaPage.message).toHaveText("La habitación no está disponible");

  // Esperado: la pantalla se sincroniza con el estado real tras el error.
  await expect(reservaPage.availability("R101", "No disponible")).toBeVisible({ timeout: 2000 });
  await expect(reservaPage.roomOption("R101")).toHaveCount(0, { timeout: 2000 });
});
