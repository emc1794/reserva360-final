// Etiquetado dinámico por fase de carga (escalón del stress, fase del spike...).
// Permite obtener p90/p95/error rate por fase en el resumen sin post-procesar series temporales.
import exec from 'k6/execution';

function toMs(d) {
  // Admite duraciones compuestas de k6: "1m30s", "4m30s", "500ms", "10s"...
  const re = /(\d+(?:\.\d+)?)(ms|h|m|s)/g;
  const mult = { ms: 1, s: 1000, m: 60000, h: 3600000 };
  let total = 0; let consumed = '';
  for (const m of d.matchAll(re)) { total += Number(m[1]) * mult[m[2]]; consumed += m[0]; }
  if (!consumed || consumed !== d) throw new Error(`Duración no soportada: ${d}`);
  return total;
}

/** stages: [{duration, target, phase}] → función que etiqueta la VU con la fase actual. */
export function makePhaseTagger(stages) {
  let acc = 0;
  const bounds = stages.map(s => { acc += toMs(s.duration); return { end: acc, phase: s.phase }; });
  return function tagPhase() {
    const elapsed = exec.instance.currentTestRunDuration;
    const b = bounds.find(x => elapsed < x.end);
    exec.vu.metrics.tags.phase = b ? b.phase : 'graceful_stop';
  };
}

/** Thresholds de visibilidad por fase. */
export function perPhaseVisibility(stages, visibility) {
  const t = {};
  const phases = [...new Set(stages.map(s => s.phase))];
  for (const p of phases) {
    t[`http_req_duration{phase:${p},method:GET}`] = visibility;
    t[`http_req_duration{phase:${p},endpoint:booking_create}`] = visibility;
    t[`http_req_failed{phase:${p}}`] = ['rate>=0'];
    t[`http_reqs{phase:${p}}`] = ['count>=0'];
  }
  return t;
}

export function stripPhase(stages) {
  return stages.map(({ duration, target }) => ({ duration, target }));
}
