"use strict";
/**
 * Resiliencia: fallos de la dependencia Booking -> Inventory (y Gateway -> Booking).
 * RES-01 latencia, RES-02 cuelgue (D-04), RES-03 errores 5xx / no JSON / conexión cortada.
 *
 * Solo local: procesos reales en puertos libres creados por cada prueba; los fallos se inyectan en
 * tests/resilience/support/fault-proxy.js (nunca en procesos ajenos). Todos los tiempos están acotados
 * por AbortSignal.timeout en el cliente de prueba. Teardown con t.after() dentro de cada prueba.
 * Known defects: { todo: "KNOWN DEFECT D-xx" } (se ejecutan y reportan, no cambian el exit code).
 */
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { assertSupportedNode } = require("../support/service-harness");
const { startResStack, timedRequest, waitUntil, bookingsCount, roomAvailable, AVAILABILITY, RESERVE, order, scaled } = require("./support/res-stack");

const HANG_CLIENT_BOUND_MS = scaled(2000); // límite del cliente de prueba para cuelgues

before(() => assertSupportedNode());

async function freshStack(t, opts) {
  const s = await startResStack(opts);
  t.after(() => s.stop());
  return s;
}

// ---------------------------------------------------------------- RES-01 latencia
test("RES-01 Inventory lento (300 ms por llamada, < límite del cliente): la reserva completa y su latencia refleja la dependencia", async t => {
  const s = await freshStack(t);

  const baseline = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R102") });
  assert.equal(baseline.status, 201, `baseline: ${baseline.text}`);

  s.inventoryProxy.setRules([
    { method: "GET", path: AVAILABILITY, fault: { type: "delay", ms: 300 } },
    { method: "POST", path: RESERVE, fault: { type: "delay", ms: 300 } }
  ]);
  const slow = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101"), timeoutMs: 5000 });
  t.diagnostic(`latencia baseline=${baseline.elapsedMs.toFixed(0)} ms; con +300 ms por llamada=${slow.elapsedMs.toFixed(0)} ms`);

  assert.equal(slow.aborted, false);
  assert.equal(slow.status, 201, slow.text);
  assert.equal(slow.body.data.status, "CONFIRMED");
  // Booking hace 2 llamadas secuenciales: la latencia observada incluye ambas esperas.
  assert.ok(slow.elapsedMs >= 600, `esperado >= 600 ms, observado ${slow.elapsedMs.toFixed(0)}`);
  // Sin hedging ni reintentos: exactamente 1 llamada por endpoint para la reserva lenta.
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 2);
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 2);
  assert.equal(await bookingsCount(s), 2);
  assert.equal(await roomAvailable(s, "R101"), false);
});

// ---------------------------------------------------------------- RES-02 cuelgue
test("RES-02a Inventory colgado: Booking debería responder 503/504 dentro de un límite acotado",
  { todo: "KNOWN DEFECT D-04: fetch sin timeout en booking.js; observado: sin respuesta al cortar el cliente" },
  async t => {
    const s = await freshStack(t);
    s.inventoryProxy.setRules([{ method: "GET", path: AVAILABILITY, fault: { type: "hang" } }]);

    const res = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101"), timeoutMs: HANG_CLIENT_BOUND_MS });
    t.diagnostic(`observado: aborted=${res.aborted} status=${res.status ?? "-"} tras ${res.elapsedMs.toFixed(0)} ms (límite del cliente ${HANG_CLIENT_BOUND_MS} ms); peticiones colgadas en el proxy=${s.inventoryProxy.hungCount()}`);

    // Esperado: respuesta controlada antes del límite del cliente.
    assert.equal(res.aborted, false, `Booking no respondió en ${HANG_CLIENT_BOUND_MS} ms (D-04)`);
    assert.ok([503, 504].includes(res.status));
  });

test("RES-02b Inventory colgado: Booking sigue vivo, no crea reservas ni bloquea la habitación y se recupera al liberarse el cuelgue sin reinicio", async t => {
  const s = await freshStack(t);
  const pid = s.booking.child.pid;
  s.inventoryProxy.setRules([{ method: "GET", path: AVAILABILITY, fault: { type: "hang" } }]);

  // Petición que quedará colgada (límite holgado pero finito: nunca cuelga la suite).
  const pending = timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101"), timeoutMs: scaled(10000) });
  assert.ok(await waitUntil(() => s.inventoryProxy.hungCount() === 1), "la petición debería llegar al proxy y quedar colgada");

  // Durante el cuelgue: el proceso no está bloqueado (event loop libre) y no hay efectos.
  const health = await timedRequest(`${s.booking.url}/health`, { timeoutMs: scaled(1000) });
  assert.equal(health.status, 200);
  assert.equal(health.body.status, "UP"); // nota: /health no refleja la dependencia colgada
  assert.equal(await bookingsCount(s), 0);
  assert.equal(await roomAvailable(s, "R101"), true);
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 0, "no debe reservar sin respuesta de availability");

  // Fin del cuelgue (la conexión se corta): la petición pendiente termina por la rama de error.
  s.inventoryProxy.releaseHung();
  s.inventoryProxy.clearRules();
  const released = await pending;
  t.diagnostic(`petición colgada: status=${released.status} tras ${released.elapsedMs.toFixed(0)} ms; solo terminó cuando la prueba cortó la conexión retenida (sin ese corte seguiría pendiente, ver RES-02a)`);
  assert.equal(released.aborted, false);
  assert.equal(released.status, 503);
  assert.equal(released.body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");

  // Recuperación sin reiniciar Booking.
  const after = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  assert.equal(after.status, 201, after.text);
  assert.equal(s.booking.child.pid, pid, "Booking no se reinició");
  assert.equal(await bookingsCount(s), 1);
});

test("RES-02c Booking colgado detrás del gateway: el gateway debería responder 503/504 dentro de un límite acotado",
  { todo: "KNOWN DEFECT D-04 (mismo patrón en gateway.js: proxy con fetch sin timeout); observado: sin respuesta al cortar el cliente" },
  async t => {
    const s = await freshStack(t, { inventoryProxy: false, withGateway: true, bookingProxy: true });
    s.bookingProxy.setRules([{ method: "GET", path: /^\/bookings/, fault: { type: "hang" } }]);

    const res = await timedRequest(`${s.gateway.url}/api/bookings/bookings`, { timeoutMs: HANG_CLIENT_BOUND_MS });
    t.diagnostic(`observado: aborted=${res.aborted} status=${res.status ?? "-"} tras ${res.elapsedMs.toFixed(0)} ms (límite ${HANG_CLIENT_BOUND_MS} ms)`);
    assert.equal(res.aborted, false, `el gateway no respondió en ${HANG_CLIENT_BOUND_MS} ms`);
    assert.ok([503, 504].includes(res.status));
  });

// ---------------------------------------------------------------- RES-03 errores de la dependencia
test("RES-03a availability responde 500 JSON: Booking reenvía status y body (passthrough D-09), sin reservar", async t => {
  const s = await freshStack(t);
  const injected = { error: { code: "INTERNAL_ERROR", message: "fallo inyectado" } };
  s.inventoryProxy.setRules([{ method: "GET", path: AVAILABILITY, fault: { type: "status", status: 500, body: injected } }]);

  const res = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  t.diagnostic(`observado: ${res.status} ${res.text}`);
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, injected, "passthrough del cuerpo de Inventory (D-09)");
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 1, "sin reintentos");
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 0);
  assert.equal(await bookingsCount(s), 0);
  assert.equal(await roomAvailable(s, "R101"), true);
});

test("RES-03b availability responde 502 no JSON (HTML): Booking responde 503 INVENTORY_SERVICE_UNAVAILABLE, sin reservar", async t => {
  const s = await freshStack(t);
  s.inventoryProxy.setRules([{ method: "GET", path: AVAILABILITY, fault: { type: "status", status: 502, body: "<html><h1>Bad Gateway</h1></html>", contentType: "text/html" } }]);

  const res = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  t.diagnostic(`observado: ${res.status} ${res.text}`);
  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 1, "sin reintentos");
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 0);
  assert.equal(await bookingsCount(s), 0);
});

test("RES-03c conexión cortada en availability: 503 rápido, exactamente 1 intento (no hay reintento), sin reservar", async t => {
  const s = await freshStack(t);
  s.inventoryProxy.setRules([{ method: "GET", path: AVAILABILITY, fault: { type: "reset" } }]);

  const res = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  t.diagnostic(`observado: ${res.status} en ${res.elapsedMs.toFixed(0)} ms; llamadas availability=${s.inventoryProxy.count("GET", AVAILABILITY)}`);
  assert.equal(res.status, 503);
  assert.equal(res.body.error.code, "INVENTORY_SERVICE_UNAVAILABLE");
  assert.ok(res.elapsedMs < scaled(1000), "el corte de conexión debe fallar rápido");
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 1, "Booking no reintenta");
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 0);
  assert.equal(await bookingsCount(s), 0);
  assert.equal(await roomAvailable(s, "R101"), true);
});

test("RES-03d reserve responde 500 JSON: passthrough del 500, habitación no retenida y sin reserva", async t => {
  const s = await freshStack(t);
  const injected = { error: { code: "INTERNAL_ERROR", message: "fallo inyectado en reserve" } };
  s.inventoryProxy.setRules([{ method: "POST", path: RESERVE, fault: { type: "status", status: 500, body: injected } }]);

  const res = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  assert.equal(res.status, 500);
  assert.deepEqual(res.body, injected);
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 1, "sin reintentos del POST no idempotente");
  assert.equal(await bookingsCount(s), 0);
  assert.equal(await roomAvailable(s, "R101"), true, "el fallo se inyectó antes de llegar a Inventory");
});

test("RES-03e fallo transitorio (1 corte) y recuperación: el 1er intento da 503, el reintento DEL CLIENTE da 201", async t => {
  const s = await freshStack(t);
  s.inventoryProxy.setRules([{ method: "GET", path: AVAILABILITY, times: 1, fault: { type: "reset" } }]);

  const first = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  assert.equal(first.status, 503);
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 1, "Booking no absorbe el fallo transitorio");

  const second = await timedRequest(`${s.booking.url}/bookings`, { method: "POST", json: order("R101") });
  assert.equal(second.status, 201, second.text);
  assert.equal(s.inventoryProxy.count("GET", AVAILABILITY), 2);
  assert.equal(s.inventoryProxy.count("POST", RESERVE), 1);
  assert.equal(await bookingsCount(s), 1);
});
