"use strict";
/**
 * KNOWN DEFECTS de integración (test-strategy §5.2 y §8.3, Q-03 resuelta).
 * Cada prueba afirma el comportamiento ESPERADO y se marca con { todo: "KNOWN DEFECT D-xx" }:
 * node:test la ejecuta y la reporta (# TODO), pero su fallo NO cambia el exit code.
 * Si el defecto se corrige, la prueba pasará: retirar la marca todo para que pase a bloquear.
 * El comportamiento observado se registra con t.diagnostic() como evidencia.
 */
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { assertSupportedNode } = require("../support/service-harness");
const { startStack, http } = require("../support/stack");

before(() => assertSupportedNode());

async function freshStack(t, opts) {
  const stack = await startStack(opts);
  t.after(() => stack.stop());
  return stack;
}

test("INT-07 roomId vacío debe dar 400 VALIDATION_ERROR sin llamar a Inventory",
  { todo: "KNOWN DEFECT D-02: observado 503 INVENTORY_SERVICE_UNAVAILABLE" },
  async t => {
    const stack = await freshStack(t);
    const res = await http(`${stack.booking.url}/bookings`, {
      method: "POST",
      json: { customerName: "QA Tester", roomId: "", nights: 2 }
    });
    t.diagnostic(`observado: ${res.status} ${res.text}; llamadas a Inventory: ${JSON.stringify(stack.spy.calls.map(c => `${c.method} ${c.path}`))}`);

    // Invariante que sí se cumple hoy: no se crea ninguna reserva.
    const list = await http(`${stack.booking.url}/bookings`);
    assert.equal(list.body.data.length, 0);

    // Comportamiento esperado (falla hoy por D-02).
    assert.equal(res.status, 400);
    assert.equal(res.body?.error?.code, "VALIDATION_ERROR");
    assert.equal(stack.spy.calls.length, 0, "no debe llamar a Inventory");
  });

test("INT-08 JSON malformado debe dar 400 con el modelo de error {error:{code:VALIDATION_ERROR}}",
  { todo: "KNOWN DEFECT D-03: observado 400 con página HTML de Express" },
  async t => {
    const stack = await freshStack(t);
    const res = await http(`${stack.booking.url}/bookings`, {
      method: "POST",
      rawBody: "{\"customerName\":",
      headers: { "content-type": "application/json" }
    });
    t.diagnostic(`observado: ${res.status} content-type=${res.contentType} body[0..80]=${JSON.stringify(res.text.slice(0, 80))}`);

    // Invariantes que sí se cumplen hoy.
    assert.equal(res.status, 400);
    assert.equal(stack.spy.calls.length, 0, "no debe llamar a Inventory");
    const list = await http(`${stack.booking.url}/bookings`);
    assert.equal(list.body.data.length, 0);

    // Comportamiento esperado (falla hoy por D-03).
    assert.match(res.contentType, /application\/json/);
    assert.equal(res.body?.error?.code, "VALIDATION_ERROR");
    assert.equal(typeof res.body?.error?.message, "string");
  });

test("INT-09 /api/health del gateway debe reflejar la caída de Inventory",
  { todo: "KNOWN DEFECT D-07: observado 200 status UP con Inventory detenido" },
  async t => {
    const stack = await freshStack(t, { withSpy: false, withGateway: true });
    await stack.inventory.stop();

    // Evidencia de que Inventory está caído visto desde el gateway (comportamiento real del proxy).
    const upstream = await http(`${stack.gateway.url}/api/inventory/rooms`);
    assert.equal(upstream.status, 503);
    assert.equal(upstream.body?.error?.code, "UPSTREAM_UNAVAILABLE");

    const health = await http(`${stack.gateway.url}/api/health`);
    t.diagnostic(`observado /api/health: ${health.status} ${health.text}`);

    // Comportamiento esperado (falla hoy por D-07): no informar UP con un upstream caído.
    const reportsUp = health.status === 200 && health.body?.status === "UP";
    assert.equal(reportsUp, false, "el health no debe ser UP con Inventory caído");
  });

test("SEC-02 el gateway público no debe permitir bloquear una habitación sin crear una reserva",
  { todo: "KNOWN DEFECT D-13: observado POST /api/inventory/rooms/:id/reserve accesible vía gateway (200 HELD) sin reserva" },
  async t => {
    const stack = await freshStack(t, { withSpy: false, withGateway: true });

    // Precondición (estado real de partida): R101 disponible y sin reservas.
    const before = await http(`${stack.gateway.url}/api/inventory/rooms/R101/availability`);
    assert.equal(before.status, 200);
    assert.equal(before.body?.available, true);

    // Un cliente del navegador llama directamente al endpoint interno de Inventory a través del gateway.
    const direct = await http(`${stack.gateway.url}/api/inventory/rooms/R101/reserve`, { method: "POST", json: {} });
    const after = await http(`${stack.gateway.url}/api/inventory/rooms/R101/availability`);
    const bookings = await http(`${stack.gateway.url}/api/bookings/bookings`);
    t.diagnostic(`observado: reserve vía gateway → ${direct.status} ${direct.text}; R101 available=${after.body?.available}; reservas=${bookings.body?.data?.length}`);

    // Esperado (falla hoy por D-13): el gateway no expone la operación interna y R101 sigue disponible.
    assert.ok(direct.status >= 400, `el gateway no debería aceptar el reserve directo (status ${direct.status})`);
    assert.equal(after.body?.available, true, "R101 no debe quedar bloqueada sin reserva");
  });
