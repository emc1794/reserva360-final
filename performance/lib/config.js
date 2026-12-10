// Configuración compartida de la suite k6 de Reserva360.
// Todo el tráfico entra por el gateway (SUPUESTO Q-07: es el camino real del navegador).
// Nunca apuntar BASE_URL a un entorno compartido o productivo (enunciado §5.5).

export const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');

// Timeout explícito por petición: Booking hace fetch sin timeout (D-04); con el valor por defecto
// de k6 (60 s) una petición colgada distorsionaría los percentiles en vez de contarse como error.
export const REQUEST_TIMEOUT = __ENV.REQUEST_TIMEOUT || '10s';

// Think time de un usuario humano entre pasos (segundos). THINK_TIME_SCALE=0 elimina el think time
// (solo para diagnóstico de capacidad, no para los escenarios de referencia).
export const THINK_MIN_S = 1;
export const THINK_MAX_S = 2;
export const THINK_TIME_SCALE = __ENV.THINK_TIME_SCALE !== undefined ? Number(__ENV.THINK_TIME_SCALE) : 1;

// Mezcla de tráfico: 1 de cada BOOKING_EVERY iteraciones (contador global de la prueba) incluye el
// flujo de reserva además de la consulta (≈33 % con el valor por defecto). Determinista y reproducible.
export const BOOKING_EVERY = Number(__ENV.BOOKING_EVERY || 3);

// Habitaciones reales del inventario semilla (src/inventory.js). Solo R101/R102 son reservables (D-11).
export const ROOM_IDS = ['R101', 'R102', 'R103'];
export const BOOKABLE_ROOM_IDS = ['R101', 'R102'];
export const MAX_CONFIRMABLE_BOOKINGS = BOOKABLE_ROOM_IDS.length;

export const SUMMARY_TREND_STATS = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'];

// Objetivos de laboratorio del enunciado §5.5 (escenario load).
export const TARGETS = {
  failedRate: 0.01,
  getP95Ms: 800,
  bookingP95Ms: 1500,
};

// Thresholds "solo visibilidad": siempre se cumplen; existen para que k6 calcule y exporte la
// submétrica (por endpoint, por escalón, por desenlace) en el resumen. No son criterios de aceptación.
export const VISIBILITY = ['max>=0'];       // para Trend
export const VISIBILITY_RATE = ['rate>=0']; // para Rate

export const ENDPOINTS = {
  rooms_list: { method: 'GET', name: 'GET /api/inventory/rooms', flow: 'query' },
  availability: { method: 'GET', name: 'GET /api/inventory/rooms/:id/availability', flow: 'query' },
  booking_create: { method: 'POST', name: 'POST /api/bookings/bookings', flow: 'booking' },
  booking_list: { method: 'GET', name: 'GET /api/bookings/bookings', flow: 'booking' },
};

/** Submétricas por endpoint (visibilidad) para http_req_duration, http_req_failed y checks. */
export function perEndpointVisibility() {
  const t = {};
  for (const ep of Object.keys(ENDPOINTS)) {
    t[`http_req_duration{endpoint:${ep}}`] = VISIBILITY;
    t[`http_req_failed{endpoint:${ep}}`] = VISIBILITY_RATE;
    t[`checks{endpoint:${ep}}`] = VISIBILITY_RATE;
  }
  t['booking_create_duration{outcome:confirmed}'] = VISIBILITY;
  t['booking_create_duration{outcome:conflict}'] = VISIBILITY;
  t['checks{endpoint:consistency}'] = VISIBILITY_RATE;
  return t;
}

/** Thresholds de negocio comunes a todos los escenarios (integridad, no rendimiento). */
export function integrityThresholds() {
  return {
    // Nunca más reservas confirmadas que habitaciones reservables: detectaría overbooking bajo concurrencia.
    booking_confirmed: [`count<=${MAX_CONFIRMABLE_BOOKINGS}`],
    // Cualquier status distinto de 201/409 en el POST de reserva (400, 404, 5xx, timeout).
    booking_unexpected: ['count==0'],
  };
}
