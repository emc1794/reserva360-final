// PERF-SPIKE — base 5 VUs → pico a 40 VUs en 10 s → meseta 1 min → caída a 5 VUs → recuperación. ~4 min.
// Thresholds PROVISIONALES: hasta 5 % de errores en el conjunto (pico incluido) y, en la fase de
// recuperación, el p95 debe volver a los objetivos de laboratorio (el sistema se recupera sin reinicio).
import { TARGETS, SUMMARY_TREND_STATS, VISIBILITY, perEndpointVisibility, integrityThresholds } from '../lib/config.js';
import { userJourney, assertFreshStack, consistencyChecks } from '../lib/flows.js';
import { makePhaseTagger, perPhaseVisibility, stripPhase } from '../lib/stages.js';
import { buildSummary } from '../lib/summary.js';

const STAGES = [
  { duration: '10s', target: 5, phase: 'warmup' },
  { duration: '50s', target: 5, phase: 'base' },
  { duration: '10s', target: 40, phase: 'spike_up' },
  { duration: '1m', target: 40, phase: 'spike' },
  { duration: '10s', target: 5, phase: 'spike_down' },
  { duration: '1m30s', target: 5, phase: 'recovery' },
  { duration: '10s', target: 0, phase: 'ramp_down' },
];
const tagPhase = makePhaseTagger(STAGES);

export const options = {
  scenarios: {
    spike: { executor: 'ramping-vus', startVUs: 0, stages: stripPhase(STAGES), gracefulRampDown: '30s', gracefulStop: '30s' },
  },
  summaryTrendStats: SUMMARY_TREND_STATS,
  thresholds: {
    // Primero los de solo visibilidad, para que los criterios reales de abajo no queden sobrescritos.
    ...perEndpointVisibility(),
    ...perPhaseVisibility(STAGES, VISIBILITY),
    http_req_failed: ['rate<0.05'],
    'http_req_failed{phase:spike}': ['rate<0.05'],
    'http_req_duration{phase:recovery,method:GET}': [`p(95)<${TARGETS.getP95Ms}`],
    'http_req_duration{phase:recovery,endpoint:booking_create}': [`p(95)<${TARGETS.bookingP95Ms}`],
    checks: ['rate>0.95'],
    ...integrityThresholds(),
  },
};

export const setup = assertFreshStack;
export default function () { tagPhase(); userJourney(); }
export const teardown = consistencyChecks;
export const handleSummary = buildSummary('spike');
