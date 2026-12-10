// handleSummary compartido: JSON completo + resumen Markdown/texto con p90/p95 por grupo.
// No depende de jslib remotas (k6 v2.4 no trae textSummary integrado y no queremos red en CI).
const RESULTS_DIR = (__ENV.RESULTS_DIR || '.').replace(/\/$/, '');

const fmtMs = v => (typeof v === 'number' ? `${v.toFixed(1)}` : '—');
const fmtPct = v => (typeof v === 'number' ? `${(v * 100).toFixed(2)} %` : '—');

function thresholdRows(metrics) {
  const rows = [];
  for (const [name, m] of Object.entries(metrics)) {
    if (!m.thresholds) continue;
    for (const [expr, r] of Object.entries(m.thresholds)) {
      if (['max>=0', 'count>=0', 'rate>=0'].includes(expr)) continue; // visibilidad, no criterio
      rows.push(`| \`${name}\` | \`${expr}\` | ${r.ok ? 'PASS' : '**FAIL**'} |`);
    }
  }
  return rows;
}

function trendRows(metrics, filter) {
  return Object.entries(metrics)
    .filter(([n, m]) => m.type === 'trend' && filter(n))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, m]) => {
      const v = m.values;
      return `| \`${n}\` | ${fmtMs(v.avg)} | ${fmtMs(v.med)} | ${fmtMs(v['p(90)'])} | ${fmtMs(v['p(95)'])} | ${fmtMs(v['p(99)'])} | ${fmtMs(v.max)} |`;
    });
}

function rateRows(metrics, prefix) {
  return Object.entries(metrics)
    .filter(([n, m]) => m.type === 'rate' && n.startsWith(prefix))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, m]) => `| \`${n}\` | ${fmtPct(m.values.rate)} | ${m.values.passes} | ${m.values.fails} |`);
}

function counterRows(metrics) {
  return Object.entries(metrics)
    .filter(([n, m]) => m.type === 'counter' && !n.startsWith('data_'))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, m]) => `| \`${n}\` | ${m.values.count} | ${(m.values.rate || 0).toFixed(2)}/s |`);
}

export function buildSummary(scenarioName) {
  return function handleSummary(data) {
    const m = data.metrics;
    const failedThresholds = thresholdRows(m).filter(r => r.includes('FAIL')).length;
    const durationS = (data.state && data.state.testRunDurationMs ? data.state.testRunDurationMs / 1000 : 0).toFixed(1);
    const md = [
      `# k6 — escenario ${scenarioName}`,
      '',
      `- BASE_URL: \`${__ENV.BASE_URL || 'http://127.0.0.1:3000'}\``,
      `- Duración real: ${durationS} s · iteraciones: ${m.iterations ? m.iterations.values.count : 0} · VUs máx: ${m.vus_max ? m.vus_max.values.max : '—'}`,
      `- http_reqs: ${m.http_reqs.values.count} (${m.http_reqs.values.rate.toFixed(2)} req/s) · http_req_failed: ${fmtPct(m.http_req_failed.values.rate)} · checks: ${fmtPct(m.checks ? m.checks.values.rate : undefined)}`,
      `- Thresholds en FAIL: ${failedThresholds}`,
      '',
      '## Thresholds (criterios; se omiten los de solo visibilidad)',
      '| Métrica | Expresión | Resultado |', '|---|---|---|',
      ...thresholdRows(m),
      '',
      '## Latencias (ms)',
      '| Métrica | avg | med | p90 | p95 | p99 | max |', '|---|---|---|---|---|---|---|',
      ...trendRows(m, n => n.startsWith('http_req_duration') || n.startsWith('booking_') || n === 'iteration_duration'),
      '',
      '## Tasas (http_req_failed, checks)',
      '| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |', '|---|---|---|---|',
      ...rateRows(m, 'http_req_failed'),
      ...rateRows(m, 'checks'),
      '',
      '## Contadores',
      '| Métrica | count | rate |', '|---|---|---|',
      ...counterRows(m),
      '',
      '## Checks por nombre',
      '| Check | passes | fails |', '|---|---|---|',
      ...collectChecks(data.root_group).map(c => `| ${c.name} | ${c.passes} | ${c.fails} |`),
      '',
    ].join('\n');
    return {
      stdout: `\n${md}\n`,
      [`${RESULTS_DIR}/summary.json`]: JSON.stringify(data, null, 2),
      [`${RESULTS_DIR}/summary.md`]: md,
    };
  };
}

function collectChecks(group, out = []) {
  if (!group) return out;
  for (const c of group.checks || []) out.push(c);
  for (const g of group.groups || []) collectChecks(g, out);
  return out;
}
