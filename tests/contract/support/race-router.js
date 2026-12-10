"use strict";
/**
 * Router HTTP mínimo que se interpone entre Booking real y el mock server de Pact SOLO en CT-05.
 *
 * Problema: Booking siempre consulta GET /rooms/:id/availability antes de POST /rooms/:id/reserve y,
 * si la habitación no existe, se detiene en el 404 de availability. Por tanto la rama de Booking que
 * maneja un 404 de reserve (passthrough, D-09) solo se alcanza si la habitación desaparece ENTRE las
 * dos llamadas. Inventory no permite borrar habitaciones, así que ese estado no es reproducible en el
 * proveedor real y NO puede formar parte del contrato.
 *
 * Solución: las rutas listadas en `stubs` se responden aquí (fixture del test, FUERA del pact) y todo
 * lo demás se reenvía sin modificar al mock server de Pact, que es quien registra y valida la
 * interacción contratada (POST /rooms/R999/reserve -> 404). El proveedor real sí verifica esa
 * interacción (provider state "R999 no existe").
 */
const http = require("node:http");

function startRaceRouter({ targetUrl, stubs }) {
  const target = new URL(targetUrl);
  const server = http.createServer((req, res) => {
    const stub = stubs[`${req.method} ${req.url}`];
    if (stub) {
      req.resume();
      res.writeHead(stub.status, { "content-type": "application/json; charset=utf-8" });
      return res.end(JSON.stringify(stub.body));
    }
    const upstream = http.request({
      host: target.hostname, port: target.port, method: req.method, path: req.url,
      headers: { ...req.headers, host: target.host }
    }, upRes => { res.writeHead(upRes.statusCode, upRes.headers); upRes.pipe(res); });
    upstream.on("error", () => res.destroy());
    req.pipe(upstream);
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => resolve({
      url: `http://127.0.0.1:${server.address().port}`,
      stop: () => new Promise(r => { server.closeAllConnections?.(); server.close(() => r()); })
    }));
  });
}

module.exports = { startRaceRouter };
