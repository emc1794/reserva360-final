"use strict";
/**
 * VERIFICACIÓN DEL PROVEEDOR (Pact) — inventory-api contra el pact generado por booking-api.
 *
 * - Proveedor REAL: proceso src/inventory.js (sin mocks, sin endpoints añadidos).
 * - Provider states: Inventory no tiene endpoint de reset (D-11) y guarda el estado en memoria, así que
 *   cada state handler REINICIA el proceso en el mismo puerto (datos iniciales conocidos) y, cuando hace
 *   falta, lleva el estado al punto pedido usando la propia API pública (p. ej. reservar R102).
 *   Cada handler comprueba la precondición antes de devolver: si el estado no se puede alcanzar, la
 *   verificación falla en vez de dar un falso verde.
 * - Fuente del pact: archivo local pacts/booking-api-inventory-api.json (sin broker).
 *
 * Variables opcionales:
 *   CONTRACT_PACT_DIR  directorio del pact a verificar (por defecto pacts/)
 *   INT_SRC_DIR        directorio con un inventory.js alternativo (solo demos de ruptura, ver informe)
 *
 * Ejecutar (Node >= 20):  npm run test:contract:provider   (requiere haber generado antes el pact)
 */
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { PROVIDER, PACT_FILE, STATES } = require("../support/contract-config");
const { Verifier } = require("@pact-foundation/pact");
const { assertSupportedNode, getFreePort, startService } = require("../../support/service-harness");
const { http } = require("../../support/stack");
const pkg = require("../../../package.json");

let port;
let inventory;

/** Reinicia Inventory en el mismo puerto: única forma de volver a los datos iniciales. */
async function restartInventory() {
  if (inventory) await inventory.stop();
  inventory = await startService("inventory", { port, env: { INVENTORY_PORT: String(port) } });
}

async function roomAvailability(id) {
  const res = await http(`${inventory.url}/rooms/${id}`);
  return res.status === 200 ? res.body.data.available : res.status;
}

async function expectRoom(id, expected) {
  const actual = await roomAvailability(id);
  assert.equal(actual, expected, `provider state no alcanzado: ${id} -> ${actual}, esperado ${expected}`);
}

const stateHandlers = {
  [STATES.R101_AVAILABLE]: async () => { await restartInventory(); await expectRoom("R101", true); },
  [STATES.R102_AVAILABLE]: async () => { await restartInventory(); await expectRoom("R102", true); },
  [STATES.R102_TAKEN_AFTER_CHECK]: async () => {
    await restartInventory();
    // "Otro cliente" reserva R102 a través de la API pública de Inventory.
    const res = await http(`${inventory.url}/rooms/R102/reserve`, { method: "POST" });
    assert.equal(res.status, 200, `no se pudo preparar el estado (reserve R102 -> ${res.status})`);
    await expectRoom("R102", false);
  },
  [STATES.R103_UNAVAILABLE]: async () => { await restartInventory(); await expectRoom("R103", false); },
  [STATES.R999_MISSING]: async () => { await restartInventory(); await expectRoom("R999", 404); }
};

// Nota: el setup/teardown va DENTRO del test (no en before/after de nivel raíz). En node:test los hooks
// raíz `after` solo se ejecutan cuando el event loop se vacía, y el proceso hijo de Inventory lo mantiene
// vivo: un `after` raíz provocaría un bloqueo (observado con Node 20.6).
test(`CT-01..CT-06: ${PROVIDER} (src/inventory.js real) cumple el pact de booking-api`, async t => {
  assertSupportedNode();
  assert.ok(fs.existsSync(PACT_FILE), `No existe ${PACT_FILE}: ejecuta antes npm run test:contract:consumer`);
  port = await getFreePort();
  t.after(async () => { if (inventory) await inventory.stop(); });
  await restartInventory();

  // verifyProvider() rechaza la promesa (=> test en rojo) si alguna interacción o provider state falla.
  await new Verifier({
    provider: PROVIDER,
    providerBaseUrl: `http://127.0.0.1:${port}`,
    pactUrls: [PACT_FILE],
    stateHandlers,
    providerVersion: pkg.version,
    publishVerificationResult: false,
    logLevel: process.env.PACT_LOG_LEVEL || "warn"
  }).verifyProvider();
});
