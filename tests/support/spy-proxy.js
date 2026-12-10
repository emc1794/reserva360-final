"use strict";
/**
 * Proxy espía HTTP REAL entre Booking e Inventory:
 *   Booking --(INVENTORY_URL)--> spy-proxy --> Inventory
 * Reenvía método, ruta, cabeceras y cuerpo sin modificar, y registra cada petición
 * (método + ruta) para poder afirmar cuántas llamadas hizo Booking a Inventory.
 * No es un mock: la respuesta siempre la produce el proceso real de Inventory.
 */
const http = require("node:http");

function startSpyProxy({ targetUrl, port = 0 }) {
  const target = new URL(targetUrl);
  const calls = [];

  const server = http.createServer((req, res) => {
    const call = { method: req.method, path: req.url, status: null, at: Date.now() };
    calls.push(call);
    const upstreamReq = http.request({
      host: target.hostname,
      port: target.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: target.host }
    }, upstreamRes => {
      call.status = upstreamRes.statusCode;
      res.writeHead(upstreamRes.statusCode, upstreamRes.headers);
      upstreamRes.pipe(res);
    });
    upstreamReq.on("error", () => {
      call.status = "NETWORK_ERROR";
      // Inventory no alcanzable a través del proxy: se corta la conexión para que Booking vea un error de red (equivalente a conexión rechazada en Inventory).
      res.destroy();
    });
    req.pipe(upstreamReq);
  });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const { port: boundPort } = server.address();
      resolve({
        url: `http://127.0.0.1:${boundPort}`,
        port: boundPort,
        calls,
        count: (method, pathRegex) => calls.filter(c => (!method || c.method === method) && (!pathRegex || pathRegex.test(c.path))).length,
        reset: () => { calls.length = 0; },
        stop: () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); })
      });
    });
  });
}

module.exports = { startSpyProxy };
