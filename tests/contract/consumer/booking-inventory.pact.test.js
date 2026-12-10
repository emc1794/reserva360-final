"use strict";
/**
 * CONTRATO CONSUMER-DRIVEN (Pact V3) — consumidor: booking-api, proveedor: inventory-api.
 *
 * El "cliente" NO está escrito a mano: se lanza el proceso REAL src/booking.js con INVENTORY_URL
 * apuntando al mock server de Pact y se dispara POST /bookings. Así el pact refleja exactamente las
 * peticiones que Booking emite hoy (método, ruta, ausencia de body) y lo que Booking necesita de la
 * respuesta. Si Booking hace una llamada no declarada, o deja de hacer una declarada, executeTest falla.
 *
 * Alcance (intake §4): Booking SOLO consume
 *   GET  /rooms/:id/availability
 *   POST /rooms/:id/reserve
 *
 * Interacciones (test-strategy §5.3):
 *   CT-01 GET  /rooms/R101/availability  200 {roomId, available:boolean, checkedAt:ISO-8601}
 *   CT-02 GET  /rooms/R999/availability  404 {error:{code:"ROOM_NOT_FOUND", message}}
 *   CT-03 POST /rooms/R102/reserve       409 {error:{code:"ROOM_UNAVAILABLE", message}}  (carrera)
 *   CT-04 POST /rooms/R101/reserve       200 {roomId:"R101", reserved:true, status:"HELD"}
 *   CT-05 POST /rooms/R999/reserve       404 {error:{code:"ROOM_NOT_FOUND", message}}
 *   CT-06 GET  /rooms/R103/availability  200 con available=false (Booking construye su propio 409)
 *   (+ GET /rooms/R102/availability 200, paso previo de CT-03)
 *
 * Ejecutar (Node >= 20):  npm run test:contract:consumer   -> escribe pacts/booking-api-inventory-api.json
 */
const { test, before } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { CONSUMER, PROVIDER, PACT_DIR, PACT_FILE, STATES } = require("../support/contract-config");
const { PactV3, MatchersV3, SpecificationVersion } = require("@pact-foundation/pact");
const { assertSupportedNode, getFreePort, startService } = require("../../support/service-harness");
const { http } = require("../../support/stack");
const { startRaceRouter } = require("../support/race-router");

const { boolean, regex, string } = MatchersV3;

// ---------------------------------------------------------------------------------------------
// Fragmentos de contrato reutilizables (con matchers: tipo / regex / valor exacto, nunca like({}) genérico)
// ---------------------------------------------------------------------------------------------
const ISO_8601_UTC = "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,3})?Z$";
// Booking hace response.json() sin mirar cabeceras, pero el contrato exige que la respuesta sea JSON.
const JSON_HEADERS = { "Content-Type": regex("^application\\/json(;.*)?$", "application/json; charset=utf-8") };

/** Cuerpo 200 de availability. roomId/checkedAt son obligatorios por el enunciado (Booking solo lee `available`). */
function availabilityBody(roomId, available) {
  return {
    roomId: string(roomId),
    available: boolean(available),
    checkedAt: regex(ISO_8601_UTC, "2026-01-15T10:30:00.000Z")
  };
}

/** Modelo de error común: code exacto (Booking y sus clientes ramifican por él), message de tipo string. */
function errorBody(code, exampleMessage) {
  return { error: { code, message: string(exampleMessage) } };
}

// Sin body ni Content-Type en la petición: Booking hace fetch(url, { method: "POST" }) sin cuerpo.
const GET = path => ({ method: "GET", path });
const POST = path => ({ method: "POST", path });

// ---------------------------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------------------------
function newPact() {
  return new PactV3({
    consumer: CONSUMER,
    provider: PROVIDER,
    dir: PACT_DIR,
    spec: SpecificationVersion.SPECIFICATION_VERSION_V3,
    logLevel: process.env.PACT_LOG_LEVEL || "warn"
  });
}

/** Arranca el booking.js REAL apuntando a inventoryUrl (mock de Pact o router de carrera). */
async function startBooking(t, inventoryUrl) {
  const port = await getFreePort();
  const booking = await startService("booking", {
    port,
    env: { BOOKING_PORT: String(port), INVENTORY_URL: inventoryUrl }
  });
  t.after(() => booking.stop());
  return booking;
}

function createBooking(booking, roomId) {
  return http(`${booking.url}/bookings`, {
    method: "POST",
    json: { customerName: "QA Contract", roomId, nights: 2 }
  });
}

function assertBookingError(res, status, code) {
  assert.equal(res.status, status, `Booking respondió ${res.status}: ${res.text}`);
  assert.equal(res.body.error.code, code);
  assert.equal(typeof res.body.error.message, "string");
}

before(() => {
  assertSupportedNode();
  // El pact se regenera completo en cada ejecución: evita interacciones obsoletas por el modo merge.
  fs.rmSync(PACT_FILE, { force: true });
});

// ---------------------------------------------------------------------------------------------
// Positivos
// ---------------------------------------------------------------------------------------------
test("CT-01 + CT-04: reserva feliz — availability 200 (available) y reserve 200 HELD", async t => {
  const pact = newPact();
  pact
    .given(STATES.R101_AVAILABLE)
    .uponReceiving("CT-01 consulta de disponibilidad de una habitación disponible")
    .withRequest(GET("/rooms/R101/availability"))
    .willRespondWith({ status: 200, headers: JSON_HEADERS, body: availabilityBody("R101", true) });
  pact
    .given(STATES.R101_AVAILABLE)
    .uponReceiving("CT-04 reserva (hold) de una habitación disponible")
    .withRequest(POST("/rooms/R101/reserve"))
    .willRespondWith({
      status: 200,
      headers: JSON_HEADERS,
      // Valores exactos: reserved:true y status:"HELD" son la regla de negocio (FR-04), no solo tipos.
      body: { roomId: "R101", reserved: true, status: "HELD" }
    });

  await pact.executeTest(async mock => {
    const booking = await startBooking(t, mock.url);
    const res = await createBooking(booking, "R101");
    assert.equal(res.status, 201, `Booking respondió ${res.status}: ${res.text}`);
    assert.equal(res.body.data.roomId, "R101");
    assert.equal(res.body.data.status, "CONFIRMED");
  });
});

// ---------------------------------------------------------------------------------------------
// Negativos
// ---------------------------------------------------------------------------------------------
test("CT-02: availability de habitación inexistente -> 404 ROOM_NOT_FOUND (Booking lo reenvía)", async t => {
  const pact = newPact();
  pact
    .given(STATES.R999_MISSING)
    .uponReceiving("CT-02 consulta de disponibilidad de una habitación inexistente")
    .withRequest(GET("/rooms/R999/availability"))
    .willRespondWith({ status: 404, headers: JSON_HEADERS, body: errorBody("ROOM_NOT_FOUND", "Habitación no encontrada") });

  await pact.executeTest(async mock => {
    const booking = await startBooking(t, mock.url);
    const res = await createBooking(booking, "R999");
    // Passthrough (D-09): status y body del proveedor llegan tal cual al cliente de Booking.
    assertBookingError(res, 404, "ROOM_NOT_FOUND");
    // Al no haber interacción de reserve declarada, si Booking llamara a reserve el mock fallaría el test.
  });
});

test("CT-06: availability con available=false -> Booking responde 409 sin llamar a reserve", async t => {
  const pact = newPact();
  pact
    .given(STATES.R103_UNAVAILABLE)
    .uponReceiving("CT-06 consulta de disponibilidad de una habitación no disponible")
    .withRequest(GET("/rooms/R103/availability"))
    .willRespondWith({ status: 200, headers: JSON_HEADERS, body: availabilityBody("R103", false) });

  await pact.executeTest(async mock => {
    const booking = await startBooking(t, mock.url);
    const res = await createBooking(booking, "R103");
    assertBookingError(res, 409, "ROOM_UNAVAILABLE");
  });
});

test("CT-03: carrera — disponible al consultar, reserve -> 409 ROOM_UNAVAILABLE (Booking lo reenvía)", async t => {
  const pact = newPact();
  pact
    .given(STATES.R102_AVAILABLE)
    .uponReceiving("CT-03a consulta de disponibilidad previa a una reserva concurrente")
    .withRequest(GET("/rooms/R102/availability"))
    .willRespondWith({ status: 200, headers: JSON_HEADERS, body: availabilityBody("R102", true) });
  pact
    .given(STATES.R102_TAKEN_AFTER_CHECK)
    .uponReceiving("CT-03 reserva de una habitación ya no disponible")
    .withRequest(POST("/rooms/R102/reserve"))
    .willRespondWith({ status: 409, headers: JSON_HEADERS, body: errorBody("ROOM_UNAVAILABLE", "La habitación no está disponible") });

  await pact.executeTest(async mock => {
    const booking = await startBooking(t, mock.url);
    const res = await createBooking(booking, "R102");
    assertBookingError(res, 409, "ROOM_UNAVAILABLE");
  });
});

test("CT-05: reserve de habitación inexistente -> 404 con estructura de error estable", async t => {
  const pact = newPact();
  pact
    .given(STATES.R999_MISSING)
    .uponReceiving("CT-05 reserva de una habitación inexistente")
    .withRequest(POST("/rooms/R999/reserve"))
    .willRespondWith({ status: 404, headers: JSON_HEADERS, body: errorBody("ROOM_NOT_FOUND", "Habitación no encontrada") });

  await pact.executeTest(async mock => {
    // Fixture FUERA del contrato (ver race-router.js): simula que R999 existía al consultar.
    const router = await startRaceRouter({
      targetUrl: mock.url,
      stubs: {
        "GET /rooms/R999/availability": {
          status: 200,
          body: { roomId: "R999", available: true, checkedAt: new Date().toISOString() }
        }
      }
    });
    t.after(() => router.stop());
    const booking = await startBooking(t, router.url);
    const res = await createBooking(booking, "R999");
    assertBookingError(res, 404, "ROOM_NOT_FOUND");
  });
});
