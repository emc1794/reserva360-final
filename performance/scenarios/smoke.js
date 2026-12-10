// PERF-SMOKE — 1 VU durante 1 min. Verifica scripts, endpoints y contratos de respuesta bajo carga mínima.
// Gate de CI: con 1 VU cualquier incumplimiento es un defecto funcional o de entorno, no saturación,
// por eso se reutilizan los objetivos de laboratorio del enunciado (PROVISIONAL para smoke).
import { TARGETS, SUMMARY_TREND_STATS, perEndpointVisibility, integrityThresholds } from '../lib/config.js';
import { userJourney, assertFreshStack, consistencyChecks } from '../lib/flows.js';
import { buildSummary } from '../lib/summary.js';

export const options = {
  scenarios: {
    smoke: { executor: 'constant-vus', vus: 1, duration: '1m', gracefulStop: '15s' },
  },
  summaryTrendStats: SUMMARY_TREND_STATS,
  thresholds: {
    // Primero los de solo visibilidad, para que los criterios reales de abajo no queden sobrescritos.
    ...perEndpointVisibility(),
    http_req_failed: [`rate<${TARGETS.failedRate}`],
    checks: ['rate>0.99'],
    'http_req_duration{method:GET}': [`p(95)<${TARGETS.getP95Ms}`],
    'http_req_duration{flow:query}': [`p(95)<${TARGETS.getP95Ms}`],
    'http_req_duration{endpoint:booking_create}': [`p(95)<${TARGETS.bookingP95Ms}`],
    booking_flow_duration: [`p(95)<${TARGETS.bookingP95Ms}`],
    // Con stack fresco la primera reserva (iteración 0) debe confirmarse: valida el camino 201 completo.
    booking_confirmed: ['count>=1', 'count<=2'],
    booking_unexpected: integrityThresholds().booking_unexpected,
  },
};

export const setup = assertFreshStack;
export default userJourney;
export const teardown = consistencyChecks;
export const handleSummary = buildSummary('smoke');
