"use strict";
/**
 * Fixtures de Playwright para Reserva360.
 *
 * - `stack` (scope test): levanta una pila NUEVA y aislada (inventory + booking + gateway reales)
 *   en puertos libres reutilizando tests/support/stack.js. Los datos viven en memoria y no hay
 *   endpoint de reset (D-11), así que una pila por test es la única forma de que cada prueba
 *   empiece con R101/R102 disponibles y R103 no disponible, sin depender del orden (R-08).
 *   El teardown (SIGTERM -> SIGKILL a los 2 s) se ejecuta siempre tras el test, pase o falle.
 * - `stackOptions` (opción): permite a un describe pedir otra topología con test.use(),
 *   p. ej. { withInventory: false } para simular Inventory caído.
 * - `reservaPage`: Page Object ya navegado a la UI servida por el gateway de la pila.
 * - `bookingPosts`: registro de peticiones POST /api/bookings/bookings emitidas por el navegador.
 */
const base = require("@playwright/test");
const { assertSupportedNode } = require("../support/service-harness");
const { startStack, http } = require("../support/stack");
const { ReservaPage } = require("./pages/reserva-page");

const test = base.test.extend({
  stackOptions: [{ withSpy: false, withInventory: true, withGateway: true }, { option: true }],

  stack: async ({ stackOptions }, use, testInfo) => {
    assertSupportedNode();
    const stack = await startStack({ withSpy: false, withGateway: true, ...stackOptions });
    try {
      await use(stack);
    } finally {
      if (testInfo.status !== testInfo.expectedStatus) {
        // Evidencia de diagnóstico: logs de los procesos reales adjuntos al reporte.
        for (const svc of [stack.inventory, stack.booking, stack.gateway].filter(Boolean)) {
          await testInfo.attach(`${svc.name}.log`, { body: svc.logs.join(""), contentType: "text/plain" });
        }
      }
      await stack.stop();
    }
  },

  bookingPosts: async ({ page }, use) => {
    const posts = [];
    page.on("request", req => {
      if (req.method() === "POST" && new URL(req.url()).pathname === "/api/bookings/bookings") posts.push(req);
    });
    await use(posts);
  },

  reservaPage: async ({ page, stack }, use) => {
    const reservaPage = new ReservaPage(page);
    await reservaPage.goto(stack.gateway.url);
    await use(reservaPage);
  }
});

module.exports = { test, expect: base.expect, http };
