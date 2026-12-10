"use strict";
/**
 * Composición de una pila aislada para integración Booking <-> Inventory:
 *   Inventory (proceso real) <- spy-proxy (opcional) <- Booking (proceso real)
 * Opcionalmente el gateway real delante de ambos.
 * Cada llamada crea instancias nuevas en puertos libres. stop() es idempotente y siempre
 * se registra con t.after() en los tests para garantizar el teardown.
 */
const { getFreePort, startService } = require("./service-harness");
const { startSpyProxy } = require("./spy-proxy");

/**
 * @param {object} opts
 * @param {boolean} [opts.withSpy=true]  interponer el proxy espía entre Booking e Inventory
 * @param {boolean} [opts.withInventory=true]  si es false, Booking apunta a un puerto cerrado
 * @param {boolean} [opts.withGateway=false]
 */
async function startStack({ withSpy = true, withInventory = true, withGateway = false } = {}) {
  const started = [];
  const stack = { inventory: null, spy: null, booking: null, gateway: null };
  stack.stop = async () => {
    for (const s of started.reverse()) {
      try { await s.stop(); } catch (_e) { /* best effort */ }
    }
    started.length = 0;
  };

  try {
    let inventoryUrlForBooking;
    if (withInventory) {
      const inventoryPort = await getFreePort();
      stack.inventory = await startService("inventory", { port: inventoryPort, env: { INVENTORY_PORT: String(inventoryPort) } });
      started.push(stack.inventory);
      inventoryUrlForBooking = stack.inventory.url;
      if (withSpy) {
        stack.spy = await startSpyProxy({ targetUrl: stack.inventory.url });
        started.push(stack.spy);
        inventoryUrlForBooking = stack.spy.url;
      }
    } else {
      // Puerto libre en el que nadie escucha => ECONNREFUSED en Booking.
      const closedPort = await getFreePort();
      inventoryUrlForBooking = `http://127.0.0.1:${closedPort}`;
      stack.closedInventoryUrl = inventoryUrlForBooking;
    }

    const bookingPort = await getFreePort();
    stack.booking = await startService("booking", {
      port: bookingPort,
      env: { BOOKING_PORT: String(bookingPort), INVENTORY_URL: inventoryUrlForBooking }
    });
    started.push(stack.booking);

    if (withGateway) {
      const gatewayPort = await getFreePort();
      stack.gateway = await startService("gateway", {
        port: gatewayPort,
        healthPath: "/api/health",
        env: {
          PORT: String(gatewayPort),
          INVENTORY_URL: stack.inventory ? stack.inventory.url : inventoryUrlForBooking,
          BOOKING_URL: stack.booking.url
        }
      });
      started.push(stack.gateway);
    }
  } catch (err) {
    await stack.stop();
    throw err;
  }
  return stack;
}

/** Helper HTTP: devuelve status, content-type, body parseado (o texto si no es JSON). */
async function http(url, { method = "GET", json, rawBody, headers = {}, timeoutMs = 5000 } = {}) {
  const init = { method, headers: { ...headers }, signal: AbortSignal.timeout(timeoutMs) };
  if (json !== undefined) {
    init.body = JSON.stringify(json);
    init.headers["content-type"] = "application/json";
  } else if (rawBody !== undefined) {
    init.body = rawBody;
  }
  const res = await fetch(url, init);
  const contentType = res.headers.get("content-type") || "";
  const text = await res.text();
  let body = text;
  if (contentType.includes("application/json")) {
    try { body = JSON.parse(text); } catch (_e) { /* deja texto */ }
  }
  return { status: res.status, contentType, body, text };
}

module.exports = { startStack, http };
