// PERF-LOAD — rampa 0→20 VUs (1 min), meseta 20 VUs (5 min), rampa de bajada (1 min). Total 7 min.
// Carga esperada y estabilidad. Thresholds = objetivos de laboratorio del enunciado §5.5.
import { TARGETS, SUMMARY_TREND_STATS, VISIBILITY, perEndpointVisibility, integrityThresholds } from '../lib/config.js';
import { userJourney, assertFreshStack, consistencyChecks } from '../lib/flows.js';
import { makePhaseTagger, perPhaseVisibility, stripPhase } from '../lib/stages.js';
import { buildSummary } from '../lib/summary.js';

const STAGES = [
  { duration: '1m', target: 20, phase: 'ramp_up' },
  { duration: '5m', target: 20, phase: 'steady_20' },
  { duration: '1m', target: 0, phase: 'ramp_down' },
];
const tagPhase = makePhaseTagger(STAGES);

export const options = {
  scenarios: {
    load: { executor: 'ramping-vus', startVUs: 0, stages: stripPhase(STAGES), gracefulRampDown: '30s', gracefulStop: '30s' },
  },
  summaryTrendStats: SUMMARY_TREND_STATS,
  thresholds: {
    // Primero los de solo visibilidad, para que los criterios reales de abajo no queden sobrescritos.
    ...perEndpointVisibility(),
    ...perPhaseVisibility(STAGES, VISIBILITY),
    // Enunciado §5.5 (objetivos de laboratorio, no garantía de capacidad productiva)
    http_req_failed: [`rate<${TARGETS.failedRate}`],
    'http_req_duration{method:GET}': [`p(95)<${TARGETS.getP95Ms}`],
    'http_req_duration{endpoint:booking_create}': [`p(95)<${TARGETS.bookingP95Ms}`],
    // Complementarios
    'http_req_duration{flow:query}': [`p(95)<${TARGETS.getP95Ms}`],
    booking_flow_duration: [`p(95)<${TARGETS.bookingP95Ms}`],
    checks: ['rate>0.99'],
    ...integrityThresholds(),
  },
};

export const setup = assertFreshStack;
export default function () { tagPhase(); userJourney(); }
export const teardown = consistencyChecks;
export const handleSummary = buildSummary('load');
