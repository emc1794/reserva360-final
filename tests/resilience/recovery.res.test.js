"use strict";
/**
 * Resiliencia: caída y recuperación de dependencias SIN reiniciar al consumidor (RES-04).
 *   RES-04a Inventory cae y vuelve en el mismo puerto -> Booking se recupera solo.
 *   RES-04b Booking cae detrás del gateway -> 503 UPSTREAM_UNAVAILABLE y recuperación.
 *   RES-04c Reinicio aislado de Inventory pierde su estado -> doble reserva de la misma habitación.
 * Solo se detienen procesos creados por la propia prueba. Teardown con t.after().
 */
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { assertSupportedNode } = require("../support/service-harness");
const { startResStack, timedRequest, bookingsCount, order, scaled } = require("./support/res-stack");

before(() => assertSupportedNode());

async function freshStack(t, opts) {
  const s = await startResStack(opts);
  t.after(() => s.stop());
  return s;
}

test("RES-04a Inventory cae y se recupera: 503 rápido durante la caída y 201 tras volver, sin reiniciar Booking", async t => {
  const s = await freshStack(t, { inventoryProxy: false });
  const bookingPid = s.booking.child.pid;

  await s.inventory.stop();
  const down = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  t.diagnostic(`durante la caída: ${down.status} en ${down.elapsedMs.toFixed(0)} ms`);
  assert.equal(down.status, 503);
  assert.equal(down.body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");
  assert.ok(down.elapsedMs < scaled(1000), "conexión rechazada => fallo rápido");
  assert.equal(await bookingsCount(s), 0);

  // /health de Booking sigue en UP: no refleja la dependencia (no prueba que el flujo de negocio funcione).
  const health = await timedRequest(`${s.booking.url}/health`, { timeoutMs: scaled(1000) });
  t.diagnostic(`/health de Booking con Inventory caído: ${health.status} ${health.text}`);
  assert.equal(health.status, 200);

  await s.restartInventory();
  const up = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  assert.equal(up.status, 201, up.text);
  assert.equal(s.booking.child.pid, bookingPid, "Booking no se reinició");
  assert.equal(await bookingsCount(s), 1);
});

test("RES-04b Booking cae detrás del gateway: 503 UPSTREAM_UNAVAILABLE y recuperación sin reiniciar el gateway", async t => {
  const s = await freshStack(t, { inventoryProxy: false, withGateway: true });
  const gatewayPid = s.gateway.child.pid;

  await s.booking.stop();
  const list = await timedRequest(`${s.gateway.url}/api/bookings/bookings`);
  const create = await timedRequest(`${s.gateway.url}/api/bookings/bookings`, { method: "POST", json: order("R101") });
  const health = await timedRequest(`${s.gateway.url}/api/health`);
  t.diagnostic(`con Booking caído: GET ${list.status}, POST ${create.status}, /api/health ${health.status} ${health.text} (D-07)`);
  for (const r of [list, create]) {
    assert.equal(r.status, 503);
    assert.equal(r.body.error.code, "UPSTREAM_UNAVAILABLE");
    assert.ok(r.elapsedMs < scaled(1000));
  }
  // La habitación no se bloqueó: la petición no llegó a Booking.
  const room = await timedRequest(`${s.gateway.url}/api/inventory/rooms/R101`);
  assert.equal(room.body.data.available, true);

  await s.restartBooking();
  const listUp = await timedRequest(`${s.gateway.url}/api/bookings/bookings`);
  assert.equal(listUp.status, 200);
  const createUp = await timedRequest(`${s.gateway.url}/api/bookings/bookings`, { method: "POST", json: order("R101") });
  assert.equal(createUp.status, 201, createUp.text);
  assert.equal(s.gateway.child.pid, gatewayPid, "el gateway no se reinició");
});

test("RES-04c Reinicio aislado de Inventory no debe permitir reservar dos veces la misma habitación",
  { todo: "KNOWN DEFECT D-19: estado en memoria no coordinado entre servicios; tras reiniciar solo Inventory, R101 vuelve a estar disponible y Booking crea una 2ª reserva" },
  async t => {
    const s = await freshStack(t, { inventoryProxy: false });
    const first = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
    assert.equal(first.status, 201);

    await s.restartInventory();
    const second = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
    const all = await timedRequest(`${s.booking.url}/bookings`);
    const r101 = all.body.data.filter(b => b.roomId === "R101");
    t.diagnostic(`tras reiniciar Inventory: 2º POST R101 => ${second.status}; reservas CONFIRMED de R101 en Booking = ${r101.length}`);

    // Esperado: nunca dos reservas confirmadas para la misma habitación.
    assert.equal(second.status, 409);
    assert.equal(r101.length, 1);
  });
