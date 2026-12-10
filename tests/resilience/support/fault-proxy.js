"use strict";
/**
 * Proxy HTTP de inyección de fallos ACOTADO, solo local (127.0.0.1), para pruebas de resiliencia.
 *
 *   Booking --(INVENTORY_URL)--> fault-proxy --> Inventory real
 *   Gateway --(BOOKING_URL)----> fault-proxy --> Booking real
 *
 * Por defecto reenvía todo sin modificar (como tests/support/spy-proxy.js). Las reglas activas
 * (setRules) deciden, por método + ruta, qué fallo se inyecta. Cada fallo afecta SOLO a las
 * conexiones que pasan por este proxy: nunca toca procesos que la prueba no haya creado.
 *
 * Tipos de fallo:
 *   { type: "delay", ms }            espera ms y después reenvía al upstream real (latencia).
 *   { type: "hang" }                 acepta la petición y no responde nunca (cuelgue). Se libera
 *                                    con releaseHung() o stop() (destruye los sockets retenidos).
 *   { type: "status", status, body, contentType }
 *                                    responde él mismo sin llamar al upstream (5xx JSON / no JSON).
 *   { type: "reset" }                destruye la conexión sin responder y sin llamar al upstream
 *                                    (conexión cortada antes de llegar al proveedor).
 *   { type: "drop-after-forward" }   reenvía al upstream REAL, espera su respuesta completa
 *                                    (el efecto ya se ha aplicado) y corta la conexión sin
 *                                    devolverla (respuesta perdida / timeout ambiguo).
 * Opción por regla: times (n.º de peticiones afectadas; después la regla deja de aplicar).
 */
const http = require("node:http");

function matches(rule, req) {
  return (!rule.method || rule.method === req.method) && (!rule.path || rule.path.test(req.url));
}

function startFaultProxy({ targetUrl, port = 0 }) {
  const target = new URL(targetUrl);
  const calls = [];
  const hung = new Set();
  const sockets = new Set();
  let rules = [];

  function forward(req, res, call, { dropResponse = false } = {}) {
    const upstreamReq = http.request({
      host: target.hostname,
      port: target.port,
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: target.host }
    }, upstreamRes => {
      call.upstreamStatus = upstreamRes.statusCode;
      if (dropResponse) {
        // Consume la respuesta completa (el upstream ya aplicó el efecto) y corta al cliente.
        upstreamRes.resume();
        upstreamRes.on("end", () => { call.outcome = "dropped-after-upstream"; req.socket.destroy(); });
        return;
      }
      call.outcome = "forwarded";
      res.writeHead(upstreamRes.statusCode, upstreamRes.headers);
      upstreamRes.pipe(res);
    });
    upstreamReq.on("error", () => {
      call.outcome = "upstream-network-error";
      res.destroy();
    });
    req.pipe(upstreamReq);
  }

  const server = http.createServer((req, res) => {
    const call = { method: req.method, path: req.url, fault: null, outcome: null, upstreamStatus: null, at: Date.now() };
    calls.push(call);

    const rule = rules.find(r => matches(r, req) && (r.times === undefined || r.times > 0));
    if (!rule) return forward(req, res, call);
    if (rule.times !== undefined) rule.times -= 1;
    const fault = rule.fault;
    call.fault = fault.type;

    switch (fault.type) {
      case "delay": {
        const timer = setTimeout(() => forward(req, res, call), fault.ms);
        req.socket.once("close", () => clearTimeout(timer));
        return;
      }
      case "hang":
        req.resume();
        hung.add(req.socket);
        call.outcome = "hung";
        req.socket.once("close", () => hung.delete(req.socket));
        return;
      case "status":
        req.resume();
        call.outcome = `injected-${fault.status}`;
        res.writeHead(fault.status, { "content-type": fault.contentType || "application/json" });
        res.end(typeof fault.body === "string" ? fault.body : JSON.stringify(fault.body));
        return;
      case "reset":
        call.outcome = "reset";
        req.socket.destroy();
        return;
      case "drop-after-forward":
        return forward(req, res, call, { dropResponse: true });
      default:
        throw new Error(`fault desconocido: ${fault.type}`);
    }
  });
  server.on("connection", s => { sockets.add(s); s.once("close", () => sockets.delete(s)); });

  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () => {
      const { port: boundPort } = server.address();
      resolve({
        url: `http://127.0.0.1:${boundPort}`,
        port: boundPort,
        calls,
        /** Sustituye las reglas activas (lista vacía = passthrough puro). */
        setRules: newRules => { rules = newRules.map(r => ({ ...r })); },
        clearRules: () => { rules = []; },
        count: (method, pathRegex) => calls.filter(c => (!method || c.method === method) && (!pathRegex || pathRegex.test(c.path))).length,
        hungCount: () => hung.size,
        /** Libera los cuelgues: destruye los sockets retenidos (el cliente ve un error de red). */
        releaseHung: () => { for (const s of hung) s.destroy(); hung.clear(); },
        stop: () => new Promise(r => {
          rules = [];
          for (const s of sockets) s.destroy();
          server.close(() => r());
        })
      });
    });
  });
}

module.exports = { startFaultProxy };
