// PERF-STRESS — escalones 10→20→40→60 VUs (8,5 min). Busca el punto de degradación (codo del p95 o
// aparición de errores) etiquetando cada escalón (tag phase) para comparar p95/errores entre escalones.
// Thresholds PROVISIONALES de "no colapso" (2× los objetivos de load y 5 % de errores): el stress no es un
// gate de capacidad; el análisis por escalón contra los objetivos de laboratorio va en el informe.
import { TARGETS, SUMMARY_TREND_STATS, VISIBILITY, perEndpointVisibility, integrityThresholds } from '../lib/config.js';
import { userJourney, assertFreshStack, consistencyChecks } from '../lib/flows.js';
import { makePhaseTagger, perPhaseVisibility, stripPhase } from '../lib/stages.js';
import { buildSummary } from '../lib/summary.js';

const STAGES = [
  { duration: '30s', target: 10, phase: 'ramp_10' },
  { duration: '1m30s', target: 10, phase: 'step_10' },
  { duration: '30s', target: 20, phase: 'ramp_20' },
  { duration: '1m30s', target: 20, phase: 'step_20' },
  { duration: '30s', target: 40, phase: 'ramp_40' },
  { duration: '1m30s', target: 40, phase: 'step_40' },
  { duration: '30s', target: 60, phase: 'ramp_60' },
  { duration: '1m30s', target: 60, phase: 'step_60' },
  { duration: '30s', target: 0, phase: 'ramp_down' },
];
const tagPhase = makePhaseTagger(STAGES);

export const options = {
  scenarios: {
    stress: { executor: 'ramping-vus', startVUs: 0, stages: stripPhase(STAGES), gracefulRampDown: '30s', gracefulStop: '30s' },
  },
  summaryTrendStats: SUMMARY_TREND_STATS,
  thresholds: {
    // Primero los de solo visibilidad, para que los criterios reales de abajo no queden sobrescritos.
    ...perEndpointVisibility(),
    ...perPhaseVisibility(STAGES, VISIBILITY),
    http_req_failed: ['rate<0.05'],
    'http_req_duration{method:GET}': [`p(95)<${TARGETS.getP95Ms * 2}`],
    'http_req_duration{endpoint:booking_create}': [`p(95)<${TARGETS.bookingP95Ms * 2}`],
    checks: ['rate>0.95'],
    ...integrityThresholds(),
  },
};

export const setup = assertFreshStack;
export default function () { tagPhase(); userJourney(); }
export const teardown = consistencyChecks;
export const handleSummary = buildSummary('stress');
