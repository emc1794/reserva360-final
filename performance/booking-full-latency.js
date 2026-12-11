#!/usr/bin/env node
"use strict";
/**
 * Latencia del camino COMPLETO de reserva (201 CONFIRMED) con validez estadística (FINAL-REPORT A-13).
 *
 * Por qué no es un escenario k6: la app solo tiene 2 habitaciones reservables (R101, R102) y no ofrece
 * reset (D-11). En k6, tras 2 reservas todo es el camino corto 409, así que el p95 de "reserva" mide el
 * rechazo. Sin modificar la app, la única forma de obtener muchas muestras del camino 201 es levantar un
 * stack FRESCO por iteración. Cada iteración: stack nuevo (Inventory + Booking + Gateway) → calentamiento
 * (GET rooms) → POST R101 y POST R102 por el gateway, medidos uno a uno → teardown. 2 muestras por stack.
 *
 * Alcance: latencia sin contención (secuencial, 1 cliente). NO es una prueba de carga; complementa a k6.
 * Umbral: p95 < 1500 ms (objetivo de laboratorio del enunciado §5.5 para el flujo de reserva).
 *
 *   node performance/booking-full-latency.js            # 30 stacks = 60 muestras
 *   STACKS=50 node performance/booking-full-latency.js
 *
 * Salida: performance/results/booking-full/{summary.json,summary.md}. Exit 0 si se cumple el umbral y
 * todas las respuestas son 201; 99 si se incumple el umbral; 1 ante respuestas inesperadas o errores.
 */
const fs = require("node:fs");
const path = require("node:path");
const { performance } = require("node:perf_hooks");
const { assertSupportedNode } = require("../tests/support/service-harness");
const { startStack, http } = require("../tests/support/stack");

const STACKS = Number(process.env.STACKS || 30);
const THRESHOLD_P95_MS = 1500;
const ROOMS = ["R101", "R102"];
const OUT_DIR = path.join(__dirname, "results", "booking-full");

function percentile(sorted, p) {
  if (!sorted.length) return NaN;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

async function main() {
  assertSupportedNode();
  if (!Number.isInteger(STACKS) || STACKS < 1 || STACKS > 200) throw new Error("STACKS debe ser un entero entre 1 y 200");

  const samples = [];
  const unexpected = [];
  const startedAt = new Date().toISOString();

  for (let i = 0; i < STACKS; i++) {
    const stack = await startStack({ withSpy: false, withGateway: true });
    try {
      const warm = await http(`${stack.gateway.url}/api/inventory/rooms`);
      if (warm.status !== 200) throw new Error(`calentamiento falló: ${warm.status}`);
      for (const roomId of ROOMS) {
        const t0 = performance.now();
        const res = await http(`${stack.gateway.url}/api/bookings/bookings`, {
          method: "POST",
          json: { customerName: "QA Perf", roomId, nights: 2 }
        });
        const ms = performance.now() - t0;
        if (res.status === 201 && res.body?.data?.status === "CONFIRMED") samples.push({ stack: i, roomId, ms });
        else unexpected.push({ stack: i, roomId, status: res.status, body: res.text });
      }
    } finally {
      await stack.stop();
    }
  }

  const sorted = samples.map(s => s.ms).sort((a, b) => a - b);
  const r = v => Math.round(v * 10) / 10;
  const stats = {
    n: sorted.length,
    min: r(sorted[0]),
    avg: r(sorted.reduce((a, b) => a + b, 0) / (sorted.length || 1)),
    p50: r(percentile(sorted, 50)),
    p90: r(percentile(sorted, 90)),
    p95: r(percentile(sorted, 95)),
    p99: r(percentile(sorted, 99)),
    max: r(sorted[sorted.length - 1])
  };
  const byRoom = Object.fromEntries(ROOMS.map(id => {
    const v = samples.filter(s => s.roomId === id).map(s => s.ms).sort((a, b) => a - b);
    return [id, { n: v.length, p50: r(percentile(v, 50)), p95: r(percentile(v, 95)) }];
  }));
  const thresholdOk = stats.n > 0 && stats.p95 < THRESHOLD_P95_MS;
  const result = {
    scenario: "booking-full", startedAt, finishedAt: new Date().toISOString(), node: process.version,
    stacks: STACKS, stats, byRoom, unexpected,
    threshold: { metric: "p95 booking 201 (ms)", limit: THRESHOLD_P95_MS, pass: thresholdOk }
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "summary.json"), JSON.stringify(result, null, 2) + "\n");
  const md = [
    "# Latencia del camino completo de reserva (201)", "",
    `- Stacks frescos: ${STACKS} · muestras 201: ${stats.n} · respuestas inesperadas: ${unexpected.length}`,
    `- Node ${process.version} · ${startedAt}`, "",
    "| n | min | avg | p50 | p90 | p95 | p99 | max |", "|---|---|---|---|---|---|---|---|",
    `| ${stats.n} | ${stats.min} | ${stats.avg} | ${stats.p50} | ${stats.p90} | ${stats.p95} | ${stats.p99} | ${stats.max} |`, "",
    `Por habitación: R101 n=${byRoom.R101.n} p50=${byRoom.R101.p50} p95=${byRoom.R101.p95} · R102 n=${byRoom.R102.n} p50=${byRoom.R102.p50} p95=${byRoom.R102.p95} (ms)`, "",
    `Umbral p95 < ${THRESHOLD_P95_MS} ms: **${thresholdOk ? "PASS" : "FAIL"}**`, ""
  ].join("\n");
  fs.writeFileSync(path.join(OUT_DIR, "summary.md"), md);
  process.stdout.write(md);

  if (unexpected.length) { console.error(`Respuestas inesperadas: ${JSON.stringify(unexpected)}`); process.exitCode = 1; }
  else if (!thresholdOk) process.exitCode = 99;
}

main().catch(err => { console.error(err); process.exitCode = 1; });
