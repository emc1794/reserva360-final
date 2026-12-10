#!/usr/bin/env node
"use strict";
/**
 * Runner local de la suite k6 de Reserva360.
 *
 *   node performance/run-local.js <smoke|load|stress|spike|soak> [-- <args extra para k6>]
 *
 * 1. Levanta Inventory + Booking + Gateway FRESCOS (procesos reales, puertos libres) reutilizando
 *    tests/support/stack.js (sin modificarlo). Un stack nuevo por ejecución = estado inicial conocido
 *    (2 habitaciones libres, 0 reservas), único mecanismo de aislamiento posible (D-11: sin reset).
 * 2. Espera readiness (health de los 3 procesos, lo hace startStack).
 * 3. Ejecuta k6 con BASE_URL=<gateway> y RESULTS_DIR=performance/results/<escenario>/.
 * 4. Muestrea CPU/RSS de cada proceso (inventory, booking, gateway, k6) y carga del host cada 2 s.
 * 5. Teardown garantizado del stack (finally + señales) y propaga el exit code de k6
 *    (99 = thresholds incumplidos) para que el smoke actúe como gate en CI.
 *
 * Variables: K6_BIN (por defecto "k6"), cualquier __ENV de los scripts (THINK_TIME_SCALE, BOOKING_EVERY,
 * REQUEST_TIMEOUT) se pasa con -e a k6. Solo localhost: nunca apunta a entornos compartidos.
 */
const { spawn, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { assertSupportedNode } = require("../tests/support/service-harness");
const { startStack } = require("../tests/support/stack");

const SCENARIOS = ["smoke", "load", "stress", "spike", "soak"];
const ROOT = path.resolve(__dirname);
const SAMPLE_MS = 2000;
const CLK_TCK = 100; // ticks/s de /proc en Linux x86_64

function parseArgs(argv) {
  const sep = argv.indexOf("--");
  const own = sep === -1 ? argv : argv.slice(0, sep);
  const k6Extra = sep === -1 ? [] : argv.slice(sep + 1);
  const scenario = own[0];
  if (!SCENARIOS.includes(scenario)) {
    console.error(`Uso: node performance/run-local.js <${SCENARIOS.join("|")}> [-- args k6]`);
    process.exit(2);
  }
  const outDir = own.includes("--out-dir") ? own[own.indexOf("--out-dir") + 1] : scenario;
  return { scenario, k6Extra, outDir };
}

function k6Version(bin) {
  try { return execFileSync(bin, ["version"], { encoding: "utf8" }).trim(); } catch (_e) { return null; }
}

// ---------- muestreo de recursos (Linux /proc; se omite en otros SO) ----------
function procTicks(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return Number(fields[11]) + Number(fields[12]); // utime + stime
  } catch (_e) { return null; }
}
function procRssMb(pid) {
  try {
    const m = /VmRSS:\s+(\d+)\s+kB/.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"));
    return m ? Number(m[1]) / 1024 : null;
  } catch (_e) { return null; }
}
function hostCpuTimes() {
  try {
    const f = fs.readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number);
    const idle = f[3] + f[4];
    return { idle, total: f.reduce((a, b) => a + b, 0) };
  } catch (_e) { return null; }
}

function startSampler(procs, csvPath) {
  const enabled = fs.existsSync("/proc/self/stat");
  const names = Object.keys(procs);
  const header = ["t_s", "host_cpu_pct", "load1", "host_free_mb", ...names.flatMap(n => [`${n}_cpu_pct`, `${n}_rss_mb`])];
  const rows = [header.join(",")];
  const stats = Object.fromEntries(names.map(n => [n, { cpu: [], rss: [] }]));
  stats.host = { cpu: [] };
  if (!enabled) return { stop: () => ({ enabled: false }) };
  const t0 = Date.now();
  let prev = { at: Date.now(), host: hostCpuTimes(), ticks: Object.fromEntries(names.map(n => [n, procTicks(procs[n])])) };
  const timer = setInterval(() => {
    const now = { at: Date.now(), host: hostCpuTimes(), ticks: Object.fromEntries(names.map(n => [n, procTicks(procs[n])])) };
    const dt = (now.at - prev.at) / 1000;
    const hostPct = now.host && prev.host
      ? 100 * (1 - (now.host.idle - prev.host.idle) / Math.max(1, now.host.total - prev.host.total)) : null;
    const row = [((now.at - t0) / 1000).toFixed(1), hostPct === null ? "" : hostPct.toFixed(1),
      os.loadavg()[0].toFixed(2), (os.freemem() / 1048576).toFixed(0)];
    if (hostPct !== null) stats.host.cpu.push(hostPct);
    for (const n of names) {
      const a = prev.ticks[n], b = now.ticks[n];
      const cpu = a !== null && b !== null ? (100 * (b - a) / CLK_TCK) / dt : null;
      const rss = procRssMb(procs[n]);
      if (cpu !== null) stats[n].cpu.push(cpu);
      if (rss !== null) stats[n].rss.push(rss);
      row.push(cpu === null ? "" : cpu.toFixed(1), rss === null ? "" : rss.toFixed(1));
    }
    rows.push(row.join(","));
    prev = now;
  }, SAMPLE_MS);
  return {
    stop() {
      clearInterval(timer);
      fs.writeFileSync(csvPath, rows.join("\n") + "\n");
      const agg = arr => arr.length ? { avg: +(arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(1), max: +Math.max(...arr).toFixed(1) } : null;
      const out = { enabled: true, sampleMs: SAMPLE_MS, samples: rows.length - 1, host_cpu_pct: agg(stats.host.cpu) };
      for (const n of names) out[n] = { cpu_pct_of_one_core: agg(stats[n].cpu), rss_mb: agg(stats[n].rss) };
      return out;
    }
  };
}

// ---------- main ----------
async function main() {
  const { scenario, k6Extra, outDir } = parseArgs(process.argv.slice(2));
  assertSupportedNode(); // D-01: con Node 12 Booking devolvería 503 en todas las reservas

  const k6Bin = process.env.K6_BIN || "k6";
  const k6v = k6Version(k6Bin);
  if (!k6v) { console.error(`k6 no encontrado (K6_BIN=${k6Bin}). Instálalo: https://grafana.com/docs/k6/latest/set-up/install-k6/`); process.exit(2); }

  const resultsDir = path.join(ROOT, "results", outDir);
  fs.mkdirSync(resultsDir, { recursive: true });
  const scriptPath = path.join(ROOT, "scenarios", `${scenario}.js`);

  console.log(`[perf] Levantando stack fresco (inventory + booking + gateway)...`);
  const stack = await startStack({ withSpy: false, withGateway: true });
  const baseUrl = stack.gateway.url;
  console.log(`[perf] Stack listo: gateway=${baseUrl} inventory=${stack.inventory.url} booking=${stack.booking.url}`);

  let sampler = null;
  let k6Child = null;
  let exitCode = 1;
  const startedAt = new Date();
  const forward = sig => { if (k6Child && k6Child.exitCode === null) k6Child.kill(sig); };
  process.once("SIGINT", () => forward("SIGINT"));
  process.once("SIGTERM", () => forward("SIGTERM"));

  try {
    const args = [
      "run", "--quiet", "--no-color",
      "--summary-export", path.join(resultsDir, "summary-export.json"),
      "-e", `BASE_URL=${baseUrl}`,
      "-e", `RESULTS_DIR=${resultsDir}`,
      ...["THINK_TIME_SCALE", "BOOKING_EVERY", "REQUEST_TIMEOUT"].filter(k => process.env[k] !== undefined)
        .flatMap(k => ["-e", `${k}=${process.env[k]}`]),
      ...k6Extra,
      scriptPath,
    ];
    console.log(`[perf] ${k6Bin} ${args.join(" ")}`);
    const logStream = fs.createWriteStream(path.join(resultsDir, "k6-output.log"));
    k6Child = spawn(k6Bin, args, { stdio: ["ignore", "pipe", "pipe"], env: process.env });
    for (const s of [k6Child.stdout, k6Child.stderr]) {
      s.on("data", d => { process.stdout.write(d); logStream.write(d); });
    }
    sampler = startSampler({
      inventory: stack.inventory.child.pid,
      booking: stack.booking.child.pid,
      gateway: stack.gateway.child.pid,
      k6: k6Child.pid,
    }, path.join(resultsDir, "resources.csv"));
    exitCode = await new Promise(resolve => {
      k6Child.on("error", err => { console.error(`[perf] error lanzando k6: ${err.message}`); resolve(2); });
      k6Child.on("exit", (code, signal) => resolve(code === null ? (signal ? 1 : 0) : code));
    });
    await new Promise(r => logStream.end(r));
  } finally {
    const resources = sampler ? sampler.stop() : null;
    const procsAlive = {
      inventory: stack.inventory.child.exitCode === null,
      booking: stack.booking.child.exitCode === null,
      gateway: stack.gateway.child.exitCode === null,
    };
    await stack.stop();
    const meta = {
      scenario,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      k6ExitCode: exitCode,
      k6ExitMeaning: exitCode === 0 ? "OK (todos los thresholds cumplidos)" : exitCode === 99 ? "THRESHOLDS INCUMPLIDOS" : "ERROR DE EJECUCIÓN",
      baseUrl,
      ports: { gateway: stack.gateway.port, inventory: stack.inventory.port, booking: stack.booking.port },
      servicesAliveAtEnd: procsAlive,
      env: {
        node: process.version,
        k6: k6v,
        os: `${os.type()} ${os.release()} ${os.arch()}`,
        cpuModel: os.cpus()[0] && os.cpus()[0].model,
        cpuCores: os.cpus().length,
        totalMemMb: Math.round(os.totalmem() / 1048576),
        overrides: Object.fromEntries(["THINK_TIME_SCALE", "BOOKING_EVERY", "REQUEST_TIMEOUT"].filter(k => process.env[k] !== undefined).map(k => [k, process.env[k]])),
      },
      resources,
    };
    fs.writeFileSync(path.join(resultsDir, "run-meta.json"), JSON.stringify(meta, null, 2) + "\n");
    console.log(`[perf] Stack detenido. Resultados en ${path.relative(process.cwd(), resultsDir)}/ · k6 exit=${exitCode} (${meta.k6ExitMeaning})`);
  }
  process.exit(exitCode);
}

main().catch(err => { console.error(`[perf] ${err.stack || err}`); process.exit(1); });
