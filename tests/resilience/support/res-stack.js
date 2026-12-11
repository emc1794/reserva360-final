"use strict";
/**
 * Pila aislada para resiliencia. Reutiliza el harness de integración (tests/support/service-harness.js,
 * sin modificarlo: procesos reales, puertos libres, readiness por /health, INT_SRC_DIR) y añade
 * proxies de fallos (fault-proxy.js) en los dos saltos de red reales de la arquitectura:
 *
 *   Gateway ──BOOKING_URL──► [bookingProxy?] ──► Booking ──INVENTORY_URL──► [inventoryProxy?] ──► Inventory
 *   Gateway ──INVENTORY_URL───────────────────────────────────────────────────────────────────► Inventory
 *
 * Cada prueba crea su propia pila y registra stop() con t.after() (teardown garantizado).
 * restartInventory()/restartBooking() relanzan el proceso en el MISMO puerto (recuperación real).
 */
const { getFreePort, startService } = require("../../support/service-harness");
const { startFaultProxy } = require("./fault-proxy");

/**
 * Factor de escala de las cotas de tiempo (FINAL-REPORT A-07). Por defecto 1 (valores validados en local).
 * En un runner lento: RES_TIME_SCALE=2 npm run test:resilience duplica límites, retardos inyectados y abortos
 * del cliente, conservando su relación (p. ej. abortar antes de que termine un retardo).
 */
const TIME_SCALE = (() => {
  const v = Number(process.env.RES_TIME_SCALE ?? 1);
  if (!Number.isFinite(v) || v < 1 || v > 10) throw new Error(`RES_TIME_SCALE debe estar entre 1 y 10 (recibido: ${process.env.RES_TIME_SCALE})`);
  return v;
})();
const scaled = ms => Math.round(ms * TIME_SCALE);

async function startResStack({ inventoryProxy = true, withGateway = false, bookingProxy = false } = {}) {
  const s = { inventory: null, inventoryProxy: null, booking: null, bookingProxy: null, gateway: null };
  const ports = {};

  s.stop = async () => {
    for (const key of ["gateway", "bookingProxy", "booking", "inventoryProxy", "inventory"]) {
      if (s[key]) { try { await s[key].stop(); } catch (_e) { /* best effort */ } }
    }
  };

  const startInventory = () => startService("inventory", { port: ports.inventory, env: { INVENTORY_PORT: String(ports.inventory) } });
  const startBooking = () => startService("booking", {
    port: ports.booking,
    env: { BOOKING_PORT: String(ports.booking), INVENTORY_URL: s.inventoryProxy ? s.inventoryProxy.url : `http://127.0.0.1:${ports.inventory}` }
  });

  try {
    ports.inventory = await getFreePort();
    s.inventory = await startInventory();
    if (inventoryProxy) s.inventoryProxy = await startFaultProxy({ targetUrl: s.inventory.url });

    ports.booking = await getFreePort();
    s.booking = await startBooking();
    if (bookingProxy) s.bookingProxy = await startFaultProxy({ targetUrl: s.booking.url });

    if (withGateway) {
      ports.gateway = await getFreePort();
      s.gateway = await startService("gateway", {
        port: ports.gateway,
        healthPath: "/api/health",
        env: {
          PORT: String(ports.gateway),
          INVENTORY_URL: s.inventory.url,
          BOOKING_URL: s.bookingProxy ? s.bookingProxy.url : s.booking.url
        }
      });
    }
  } catch (err) {
    await s.stop();
    throw err;
  }

  /** Relanza Inventory en el mismo puerto (estado inicial en memoria, FR-12). */
  s.restartInventory = async () => { await s.inventory.stop(); s.inventory = await startInventory(); return s.inventory; };
  /** Relanza Booking en el mismo puerto (estado inicial en memoria, FR-12). */
  s.restartBooking = async () => { await s.booking.stop(); s.booking = await startBooking(); return s.booking; };
  return s;
}

/**
 * Petición HTTP con límite duro en el cliente de prueba (AbortSignal.timeout): nunca cuelga la suite.
 * @returns {{status?, body?, text?, aborted:boolean, networkError?:string, elapsedMs:number}}
 */
async function timedRequest(url, { method = "GET", json, timeoutMs = 5000 } = {}) {
  const init = { method, headers: {}, signal: AbortSignal.timeout(timeoutMs) };
  if (json !== undefined) { init.body = JSON.stringify(json); init.headers["content-type"] = "application/json"; }
  const t0 = performance.now();
  try {
    const res = await fetch(url, init);
    const text = await res.text();
    let body = text;
    try { body = JSON.parse(text); } catch (_e) { /* texto */ }
    return { status: res.status, contentType: res.headers.get("content-type") || "", body, text, aborted: false, elapsedMs: performance.now() - t0 };
  } catch (err) {
    const aborted = err.name === "TimeoutError" || err.name === "AbortError";
    return { aborted, networkError: aborted ? undefined : `${err.name}: ${err.cause?.code || err.message}`, elapsedMs: performance.now() - t0 };
  }
}

/** Polling acotado (sin sleeps fijos): true si el predicado se cumple antes del límite. */
async function waitUntil(predicate, timeoutMs = 3000, stepMs = 25) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise(r => setTimeout(r, stepMs));
  }
  return false;
}

/** N.º de reservas registradas en Booking (consulta directa al proceso). */
async function bookingsCount(s) {
  const r = await timedRequest(`${s.booking.url}/bookings`, { timeoutMs: 2000 });
  return r.body.data.length;
}

/** Estado `available` de una habitación consultado directamente en Inventory (sin proxy). */
async function roomAvailable(s, roomId) {
  const r = await timedRequest(`${s.inventory.url}/rooms/${roomId}`, { timeoutMs: 2000 });
  return r.body.data.available;
}

const AVAILABILITY = /^\/rooms\/[^/]+\/availability$/;
const RESERVE = /^\/rooms\/[^/]+\/reserve$/;
const order = roomId => ({ customerName: "QA Resiliencia", roomId, nights: 2 });

module.exports = { startResStack, timedRequest, waitUntil, bookingsCount, roomAvailable, AVAILABILITY, RESERVE, order, scaled, TIME_SCALE };
