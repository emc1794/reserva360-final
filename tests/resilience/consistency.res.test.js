"use strict";
/**
 * Resiliencia: consistencia ante resultados ambiguos e idempotencia (RES-05, RES-06).
 * POST /rooms/:id/reserve y POST /bookings tienen efectos y NO son idempotentes; no existe
 * idempotency key ni compensación. Estas pruebas caracterizan el comportamiento actual
 * (no implementan ni simulan mecanismos inexistentes en la app).
 */
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { assertSupportedNode } = require("../support/service-harness");
const { startResStack, timedRequest, waitUntil, bookingsCount, roomAvailable, AVAILABILITY, RESERVE, order, scaled } = require("./support/res-stack");

before(() => assertSupportedNode());

async function freshStack(t, opts) {
  const s = await startResStack(opts);
  t.after(() => s.stop());
  return s;
}

/** Respuesta de reserve perdida DESPUÉS de aplicarse en Inventory (timeout/corte ambiguo). */
async function lostReserveResponse(t) {
  const s = await freshStack(t);
  s.inventoryProxy.setRules([{ method: "POST", path: RESERVE, times: 1, fault: { type: "drop-after-forward" } }]);
  const res = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  return { s, res };
}

test("RES-05a respuesta de reserve perdida: Booking responde 503 y NO reintenta a ciegas el POST no idempotente", async t => {
  const { s, res } = await lostReserveResponse(t);
  const reserveCall = s.inventoryProxy.calls.find(c => RESERVE.test(c.path));
  t.diagnostic(`observado: ${res.status} ${res.text}; reserve en Inventory: upstreamStatus=${reserveCall.upstreamStatus} outcome=${reserveCall.outcome}`);

  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");
  assert.equal(reserveCall.upstreamStatus, 200, "el efecto se aplicó en Inventory");
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 1, "sin reintento ciego del POST");
});

test("RES-05b respuesta de reserve perdida: no debe quedar la habitación HELD sin reserva (compensación o reconciliación)",
  { todo: "KNOWN DEFECT D-05: sin compensación; observado: R101 HELD, 0 reservas y el reintento del cliente da 409" },
  async t => {
    const { s, res } = await lostReserveResponse(t);
    const held = !(await roomAvailable(s, "R101"));
    const count = await bookingsCount(s);
    const retry = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
    t.diagnostic(`observado: 1er POST ${res.status}; R101 HELD=${held}; reservas=${count}; reintento del cliente => ${retry.status} ${retry.body?.error?.code ?? ""}`);

    // Esperado: estado consistente entre servicios (o se libera la habitación, o existe la reserva).
    assert.ok(!held || count === 1, `inconsistencia: habitación HELD con ${count} reservas`);
  });

test("RES-06a doble envío secuencial: no duplica la reserva; el 2º recibe 409 ROOM_UNAVAILABLE (no la reserva original)", async t => {
  const s = await freshStack(t);
  const first = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  const second = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  t.diagnostic(`1º ${first.status} ${first.body?.data?.id ?? ""}; 2º ${second.status} ${second.text}`);

  assert.equal(first.status, 201);
  assert.equal(second.status, 409);
  assert.equal(second.body.error.code, "ROOM_UNAVAILABLE");
  assert.equal(await bookingsCount(s), 1);
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 2);
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 1, "el 2º envío se detiene en availability");
});

test("RES-06b timeout del CLIENTE con éxito diferido en servidor: la reserva se crea igualmente y el reintento recibe 409 (resultado ambiguo sin idempotency key)", async t => {
  const s = await freshStack(t);
  s.inventoryProxy.setRules([{ method: "POST", path: RESERVE, fault: { type: "delay", ms: scaled(800) } }]);

  const first = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101"), timeoutMs: scaled(400) });
  assert.equal(first.aborted, true, "el cliente abandona antes de la respuesta");

  // El servidor no cancela el trabajo: la reserva acaba existiendo aunque el cliente no lo sabe.
  assert.ok(await waitUntil(async () => (await bookingsCount(s)) === 1, 3000), "la reserva debería completarse en el servidor");
  assert.equal(await roomAvailable(s, "R101"), false);

  s.inventoryProxy.clearRules();
  const retry = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  t.diagnostic(`cliente abortó a ${first.elapsedMs.toFixed(0)} ms; reserva creada en servidor; reintento => ${retry.status} ${retry.text}`);
  assert.equal(retry.status, 409, "sin idempotency key el reintento no devuelve la reserva original");
  assert.equal(await bookingsCount(s), 1, "no se duplica");
});
