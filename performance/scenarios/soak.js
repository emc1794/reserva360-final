// PERF-SOAK (OPCIONAL, no ejecutado en la entrega) — 10 VUs constantes durante 15 min.
// Degradación acumulativa: compara el p95 del primer y último tercio (tags phase) en el informe.
// Nota: el array de reservas no crece sin límite en este flujo (máx. 2 confirmadas, D-11), así que el
// riesgo acumulativo a observar es de memoria/latencia del proceso Node, no de datos.
import { TARGETS, SUMMARY_TREND_STATS, VISIBILITY, perEndpointVisibility, integrityThresholds } from '../lib/config.js';
import { userJourney, assertFreshStack, consistencyChecks } from '../lib/flows.js';
import { makePhaseTagger, perPhaseVisibility, stripPhase } from '../lib/stages.js';
import { buildSummary } from '../lib/summary.js';

const STAGES = [
  { duration: '30s', target: 10, phase: 'ramp_up' },
  { duration: '4m30s', target: 10, phase: 'third_1' },
  { duration: '5m', target: 10, phase: 'third_2' },
  { duration: '5m', target: 10, phase: 'third_3' },
  { duration: '30s', target: 0, phase: 'ramp_down' },
];
const tagPhase = makePhaseTagger(STAGES);

export const options = {
  scenarios: {
    soak: { executor: 'ramping-vus', startVUs: 0, stages: stripPhase(STAGES), gracefulRampDown: '30s', gracefulStop: '30s' },
  },
  summaryTrendStats: SUMMARY_TREND_STATS,
  thresholds: {
    // Primero los de solo visibilidad, para que los criterios reales de abajo no queden sobrescritos.
    ...perEndpointVisibility(),
    ...perPhaseVisibility(STAGES, VISIBILITY),
    http_req_failed: [`rate<${TARGETS.failedRate}`],
    'http_req_duration{method:GET}': [`p(95)<${TARGETS.getP95Ms}`],
    'http_req_duration{endpoint:booking_create}': [`p(95)<${TARGETS.bookingP95Ms}`],
    checks: ['rate>0.99'],
    ...integrityThresholds(),
  },
};

export const setup = assertFreshStack;
export default function () { tagPhase(); userJourney(); }
export const teardown = consistencyChecks;
export const handleSummary = buildSummary('soak');
