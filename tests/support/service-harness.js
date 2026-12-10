"use strict";
/**
 * Harness para levantar procesos REALES de src/inventory.js, src/booking.js y src/gateway.js
 * en puertos dedicados, con readiness por polling de /health y teardown garantizado.
 *
 * - Sin dependencias: child_process + net + fetch nativo (Node >= 20).
 * - Cada llamada a startService() crea una instancia nueva (datos iniciales en memoria),
 *   que es el único mecanismo de aislamiento posible (no hay endpoint de reset, D-11).
 * - Todos los hijos se registran en un set global y se matan al salir del proceso de test
 *   (exit, SIGINT, SIGTERM), para no dejar procesos huérfanos.
 */
const { spawn } = require("node:child_process");
const net = require("node:net");
const path = require("node:path");

// INT_SRC_DIR solo se usa para pruebas de sensibilidad (apuntar a una copia mutada de src/).
const SRC_DIR = process.env.INT_SRC_DIR ? path.resolve(process.env.INT_SRC_DIR) : path.resolve(__dirname, "..", "..", "src");
const READY_TIMEOUT_MS = Number(process.env.INT_READY_TIMEOUT_MS || 10000);
const POLL_INTERVAL_MS = 50;

const liveChildren = new Set();

function killAllSync() {
  for (const child of liveChildren) {
    try { child.kill("SIGKILL"); } catch (_e) { /* ya terminado */ }
  }
  liveChildren.clear();
}
process.on("exit", killAllSync);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => { killAllSync(); process.exit(130); });
}

/** Comprueba que el runtime tiene fetch (D-01: con Node 12 Booking devolvería 503 siempre). */
function assertSupportedNode() {
  const major = Number(process.versions.node.split(".")[0]);
  if (major < 20 || typeof fetch !== "function") {
    throw new Error(`Node >= 20 requerido (actual ${process.version}); ver D-01 / suspensión §8.3`);
  }
}

/** Obtiene un puerto TCP libre del SO (listen en 0) y lo libera. */
function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });
}

/** Polling de readiness: GET healthUrl hasta 200 o timeout; falla rápido si el hijo muere. */
async function waitForHealthy(healthUrl, child, logs, timeoutMs = READY_TIMEOUT_MS) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`El proceso terminó antes de estar listo (code=${child.exitCode}, signal=${child.signalCode}).\nLogs:\n${logs.join("")}`);
    }
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(1000) });
      if (res.status === 200) {
        const body = await res.json();
        if (body && body.status === "UP") return body;
      }
    } catch (err) {
      lastError = err;
    }
    await new Promise(r => setTimeout(r, POLL_INTERVAL_MS));
  }
  throw new Error(`Timeout de readiness (${timeoutMs} ms) en ${healthUrl}: ${lastError && lastError.message}\nLogs:\n${logs.join("")}`);
}

/**
 * Lanza src/<name>.js con process.execPath (mismo Node que el runner) y las variables de entorno dadas.
 * @returns {Promise<{name, port, url, child, logs, stop: () => Promise<void>}>}
 */
async function startService(name, { port, env = {}, healthPath = "/health" }) {
  const logs = [];
  const child = spawn(process.execPath, [path.join(SRC_DIR, `${name}.js`)], {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"]
  });
  liveChildren.add(child);
  child.stdout.on("data", d => logs.push(String(d)));
  child.stderr.on("data", d => logs.push(String(d)));
  child.once("exit", () => liveChildren.delete(child));

  const url = `http://127.0.0.1:${port}`;
  const svc = { name, port, url, child, logs, stop: () => stopChild(child) };
  try {
    await waitForHealthy(`${url}${healthPath}`, child, logs);
  } catch (err) {
    await svc.stop();
    throw err;
  }
  return svc;
}

/** SIGTERM y espera de 'exit'; SIGKILL si no termina en 2 s. Idempotente. */
function stopChild(child) {
  return new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) {
      liveChildren.delete(child);
      return resolve();
    }
    const killTimer = setTimeout(() => { try { child.kill("SIGKILL"); } catch (_e) { /* noop */ } }, 2000);
    child.once("exit", () => { clearTimeout(killTimer); liveChildren.delete(child); resolve(); });
    child.kill("SIGTERM");
  });
}

module.exports = { assertSupportedNode, getFreePort, startService, stopChild, waitForHealthy, liveChildren };
