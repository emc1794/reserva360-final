"use strict";
/**
 * Configuración compartida de los contratos Pact Booking (consumidor) -> Inventory (proveedor).
 *
 * - Nombres de participantes: deben coincidir entre consumidor y proveedor (identifican el pact).
 * - Provider states: textos EXACTOS que el consumidor declara con .given() y que el verificador del
 *   proveedor implementa con stateHandlers. Centralizarlos evita que una errata rompa la verificación.
 * - CONTRACT_PACT_DIR permite escribir/leer el pact en otro directorio (p. ej. demos de ruptura en un
 *   directorio temporal) sin tocar el pact versionado en pacts/.
 */
const path = require("node:path");

// Desactiva la telemetría anónima de Pact (evita llamadas de red salientes desde CI). Respeta un valor explícito.
if (process.env.PACT_DO_NOT_TRACK === undefined) process.env.PACT_DO_NOT_TRACK = "true";

const CONSUMER = "booking-api";
const PROVIDER = "inventory-api";

const PACT_DIR = process.env.CONTRACT_PACT_DIR
  ? path.resolve(process.env.CONTRACT_PACT_DIR)
  : path.resolve(__dirname, "..", "..", "..", "pacts");
const PACT_FILE = path.join(PACT_DIR, `${CONSUMER}-${PROVIDER}.json`);

const STATES = Object.freeze({
  R101_AVAILABLE: "R101 existe y está disponible",
  R102_AVAILABLE: "R102 existe y está disponible",
  R102_TAKEN_AFTER_CHECK: "R102 fue reservada por otro cliente después de la consulta de disponibilidad",
  R103_UNAVAILABLE: "R103 existe y no está disponible",
  R999_MISSING: "R999 no existe"
});

module.exports = { CONSUMER, PROVIDER, PACT_DIR, PACT_FILE, STATES };
