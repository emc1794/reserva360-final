"use strict";
/**
 * Integración Booking <-> Inventory (procesos reales, puertos dedicados, instancia nueva por escenario).
 * Escenarios obligatorios/valorados INT-01..INT-06 (test-strategy §5.2). Estos SÍ bloquean (gate G2).
 *
 * Comunicación real observada en src/booking.js: Booking solo llama a
 *   GET  {INVENTORY_URL}/rooms/:id/availability
 *   POST {INVENTORY_URL}/rooms/:id/reserve
 * El proxy espía (tests/support/spy-proxy.js) se interpone en INVENTORY_URL y cuenta esas llamadas.
 *
 * Ejecutar con Node 20:  node --test tests/integration/
 */
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const { assertSupportedNode } = require("../support/service-harness");
const { startStack, http } = require("../support/stack");

const AVAILABILITY = /^\/rooms\/[^/]+\/availability$/;
const RESERVE = /^\/rooms\/[^/]+\/reserve$/;

before(() => assertSupportedNode());

/** Arranca una pila nueva y registra su teardown en el contexto del test. */
async function freshStack(t, opts) {
  const stack = await startStack(opts);
  t.after(() => stack.stop());
  return stack;
}

function assertErrorModel(res, status, code) {
  assert.equal(res.status, status, `status inesperado; body=${res.text}`);
  assert.match(res.contentType, /application\/json/);
  assert.equal(typeof res.body, "object");
  assert.equal(typeof res.body.error, "object");
  assert.equal(res.body.error.code, code);
  assert.equal(typeof res.body.error.message, "string");
  assert.ok(res.body.error.message.length > 0);
}

async function listBookings(stack) {
  const res = await http(`${stack.booking.url}/bookings`);
  assert.equal(res.status, 200);
  assert.ok(Array.isArray(res.body.data));
  return res.body.data;
}

async function inventoryRoom(stack, id) {
  // Consulta DIRECTA a Inventory (no pasa por el espía): verifica el estado persistido en memoria.
  const res = await http(`${stack.inventory.url}/rooms/${id}`);
  assert.equal(res.status, 200);
  return res.body.data;
}

test("INT-01 reserva exitosa: Booking consulta y reserva en Inventory y persiste la reserva", async t => {
  const stack = await freshStack(t);
  assert.equal((await inventoryRoom(stack, "R101")).available, true, "precondición: R101 disponible");

  const res = await http(`${stack.booking.url}/bookings`, {
    method: "POST",
    json: { customerName: "  QA Tester  ", roomId: "R101", nights: 2 }
  });

  assert.equal(res.status, 201, `body=${res.text}`);
  assert.match(res.contentType, /application\/json/);
  const booking = res.body.data;
  assert.match(booking.id, /^B\d{4}$/);
  assert.equal(booking.customerName, "QA Tester", "customerName se guarda sin espacios laterales");
  assert.equal(booking.roomId, "R101");
  assert.equal(booking.nights, 2);
  assert.equal(booking.status, "CONFIRMED");
  assert.ok(!Number.isNaN(Date.parse(booking.createdAt)), "createdAt ISO-8601");
  assert.deepEqual(Object.keys(booking).sort(), ["createdAt", "customerName", "id", "nights", "roomId", "status"]);

  // Efecto lateral en Inventory: la habitación queda no disponible.
  assert.equal((await inventoryRoom(stack, "R101")).available, false);
  const avail = await http(`${stack.inventory.url}/rooms/R101/availability`);
  assert.equal(avail.body.available, false);

  // Persistencia en Booking.
  const bookings = await listBookings(stack);
  assert.equal(bookings.length, 1);
  assert.deepEqual(bookings[0], booking);

  // Comunicación: exactamente 1 GET availability seguido de 1 POST reserve, y nada más.
  assert.deepEqual(stack.spy.calls.map(c => `${c.method} ${c.path}`), [
    "GET /rooms/R101/availability",
    "POST /rooms/R101/reserve"
  ]);
});

test("INT-02 habitación no disponible: 409 ROOM_UNAVAILABLE sin reservar ni crear booking", async t => {
  const stack = await freshStack(t);
  assert.equal((await inventoryRoom(stack, "R103")).available, false, "precondición: R103 no disponible");

  const res = await http(`${stack.booking.url}/bookings`, {
    method: "POST",
    json: { customerName: "QA Tester", roomId: "R103", nights: 1 }
  });

  assertErrorModel(res, 409, "ROOM_UNAVAILABLE");
  assert.equal((await listBookings(stack)).length, 0);
  assert.equal(stack.spy.count("GET", AVAILABILITY), 1);
  assert.equal(stack.spy.count("POST", RESERVE), 0, "no debe intentar reservar");
  assert.equal(stack.spy.calls.length, 1);
});

test("INT-03 habitación inexistente: 404 ROOM_NOT_FOUND reenviado desde Inventory, sin reserva", async t => {
  const stack = await freshStack(t);

  const res = await http(`${stack.booking.url}/bookings`, {
    method: "POST",
    json: { customerName: "QA Tester", roomId: "R999", nights: 1 }
  });

  assertErrorModel(res, 404, "ROOM_NOT_FOUND");
  assert.equal((await listBookings(stack)).length, 0);
  assert.deepEqual(stack.spy.calls.map(c => `${c.method} ${c.path}`), ["GET /rooms/R999/availability"]);
  assert.equal(stack.spy.count("POST", RESERVE), 0);
  // Inventory intacto.
  assert.equal((await inventoryRoom(stack, "R101")).available, true);
  assert.equal((await inventoryRoom(stack, "R102")).available, true);
});

test("INT-04 datos inválidos: 400 VALIDATION_ERROR y 0 llamadas a Inventory", async t => {
  const stack = await freshStack(t);
  const valid = { customerName: "QA Tester", roomId: "R101", nights: 2 };
  const cases = [
    ["nights:0", { ...valid, nights: 0 }],
    ["nights:31", { ...valid, nights: 31 }],
    ["nights:2.5", { ...valid, nights: 2.5 }],
    ["nights:\"2\" (string)", { ...valid, nights: "2" }],
    ["sin nights", { customerName: valid.customerName, roomId: valid.roomId }],
    ["customerName:\"   \"", { ...valid, customerName: "   " }],
    ["customerName numérico", { ...valid, customerName: 123 }],
    ["sin roomId", { customerName: valid.customerName, nights: 2 }],
    ["roomId numérico", { ...valid, roomId: 101 }],
    ["body vacío {}", {}]
  ];

  for (const [label, payload] of cases) {
    await t.test(label, async () => {
      const res = await http(`${stack.booking.url}/bookings`, { method: "POST", json: payload });
      assertErrorModel(res, 400, "VALIDATION_ERROR");
    });
  }

  assert.equal(stack.spy.calls.length, 0, `Booking no debe llamar a Inventory: ${JSON.stringify(stack.spy.calls)}`);
  assert.equal((await listBookings(stack)).length, 0);
  assert.equal((await inventoryRoom(stack, "R101")).available, true);
});

test("INT-05 Inventory no disponible: 503 INVENTORY_SERVICE_UNAVAILABLE y sin reservas", async t => {
  await t.test("INT-05a INVENTORY_URL apunta a un puerto cerrado", async t2 => {
    const stack = await freshStack(t2, { withInventory: false });
    const res = await http(`${stack.booking.url}/bookings`, {
      method: "POST",
      json: { customerName: "QA Tester", roomId: "R101", nights: 2 }
    });
    assertErrorModel(res, 503, "INVENTORY_SERVICE_UNAVAILABLE");
    assert.equal((await listBookings(stack)).length, 0);
  });

  await t.test("INT-05b Inventory se detiene tras arrancar (Booking sigue vivo)", async t2 => {
    const stack = await freshStack(t2, { withSpy: false });
    await stack.inventory.stop();
    const down = await fetch(`${stack.inventory.url}/health`).then(() => "UP", () => "DOWN");
    assert.equal(down, "DOWN", "precondición: Inventory detenido");

    const res = await http(`${stack.booking.url}/bookings`, {
      method: "POST",
      json: { customerName: "QA Tester", roomId: "R101", nights: 2 }
    });
    assertErrorModel(res, 503, "INVENTORY_SERVICE_UNAVAILABLE");
    assert.equal((await listBookings(stack)).length, 0);
    const health = await http(`${stack.booking.url}/health`);
    assert.equal(health.status, 200, "Booking sigue respondiendo tras el fallo de su dependencia");
  });
});

test("INT-06 doble intento concurrente sobre R102: exactamente 1x201 y 4x409", async t => {
  const stack = await freshStack(t);
  const N = 5;

  const results = await Promise.all(Array.from({ length: N }, (_, i) =>
    http(`${stack.booking.url}/bookings`, {
      method: "POST",
      json: { customerName: `QA Concurrente ${i + 1}`, roomId: "R102", nights: 1 }
    })
  ));

  const created = results.filter(r => r.status === 201);
  const conflicts = results.filter(r => r.status === 409);
  assert.equal(created.length, 1, `statuses=${results.map(r => r.status)}`);
  assert.equal(conflicts.length, N - 1, `statuses=${results.map(r => r.status)}`);
  for (const c of conflicts) assertErrorModel(c, 409, "ROOM_UNAVAILABLE");

  const bookings = await listBookings(stack);
  assert.equal(bookings.filter(b => b.roomId === "R102").length, 1);
  assert.equal(bookings.length, 1);
  assert.deepEqual(bookings[0], created[0].body.data);
  assert.equal((await inventoryRoom(stack, "R102")).available, false);

  // Inventory confirmó una única reserva (200); el resto de intentos que llegaron a reserve recibieron 409.
  const reserves = stack.spy.calls.filter(c => c.method === "POST" && RESERVE.test(c.path));
  assert.equal(stack.spy.count("GET", AVAILABILITY), N);
  assert.equal(reserves.filter(c => c.status === 200).length, 1, `reserve statuses=${reserves.map(c => c.status)}`);
  assert.ok(reserves.every(c => c.status === 200 || c.status === 409));
  t.diagnostic(`POST reserve observados: ${reserves.length} de ${N}; statuses=${reserves.map(c => c.status).join(",")} ` +
    `(los 409 que no llegan a reserve los genera Booking tras availability=false; los que llegan los reenvía desde Inventory)`);
});

// FR-02 (FINAL-REPORT A-12). Booking no usa GET /rooms/:id; el único consumidor real es el gateway
// (GET /api/inventory/rooms/:id, README), así que se prueba la integración Gateway -> Inventory.
test("INT-10 detalle de habitación vía gateway: 200 con la habitación y 404 ROOM_NOT_FOUND si no existe", async t => {
  const stack = await freshStack(t, { withSpy: false, withGateway: true });

  const found = await http(`${stack.gateway.url}/api/inventory/rooms/R101`);
  assert.equal(found.status, 200, `body=${found.text}`);
  assert.match(found.contentType, /application\/json/);
  assert.deepEqual(Object.keys(found.body), ["data"]);
  const room = found.body.data;
  assert.equal(room.id, "R101");
  assert.equal(room.name, "Suite Andina");
  assert.equal(typeof room.type, "string");
  assert.equal(typeof room.pricePerNight, "number");
  assert.equal(typeof room.capacity, "number");
  assert.equal(room.available, true);

  const missing = await http(`${stack.gateway.url}/api/inventory/rooms/R999`);
  assertErrorModel(missing, 404, "ROOM_NOT_FOUND");
});
