// Transacciones de negocio reales de Reserva360 a través del gateway (ver assignment-analysis §4).
//   Consulta:  GET /api/inventory/rooms  →  GET /api/inventory/rooms/:id/availability
//   Reserva:   POST /api/bookings/bookings  →  GET /api/bookings/bookings (confirmación)
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { Counter, Trend } from 'k6/metrics';
import {
  BASE_URL, REQUEST_TIMEOUT, THINK_MIN_S, THINK_MAX_S, THINK_TIME_SCALE, BOOKING_EVERY,
  ROOM_IDS, BOOKABLE_ROOM_IDS, MAX_CONFIRMABLE_BOOKINGS, ENDPOINTS,
} from './config.js';

export const bookingConfirmed = new Counter('booking_confirmed');
export const bookingConflict = new Counter('booking_conflict');
export const bookingUnexpected = new Counter('booking_unexpected');
// Latencia del POST de reserva separada por desenlace (201 = camino completo availability+reserve;
// 409 = camino corto de rechazo, solo availability). Ver limitación Q-04 en el informe.
export const bookingCreateDuration = new Trend('booking_create_duration', true);
// Duración de la transacción de negocio completa: POST + GET de confirmación del listado.
export const bookingFlowDuration = new Trend('booking_flow_duration', true);

// 201 y 409 son respuestas funcionales esperadas SOLO en el POST de reserva (SUPUESTO Q-04):
// así http_req_failed mide errores reales (4xx inesperados, 5xx, timeouts) y no contención de negocio.
const BOOKING_EXPECTED = http.expectedStatuses(201, 409);

function params(endpoint, extra = {}) {
  const ep = ENDPOINTS[endpoint];
  return {
    timeout: REQUEST_TIMEOUT,
    headers: { Accept: 'application/json' },
    tags: { flow: ep.flow, endpoint, name: ep.name },
    ...extra,
  };
}

function safeJson(res) {
  try { return res.json(); } catch (_e) { return null; }
}

export function thinkTime() {
  if (THINK_TIME_SCALE <= 0) return;
  sleep((THINK_MIN_S + Math.random() * (THINK_MAX_S - THINK_MIN_S)) * THINK_TIME_SCALE);
}

const isIso = v => typeof v === 'string' && !Number.isNaN(Date.parse(v));

/** Flujo de consulta: catálogo + disponibilidad de una habitación. */
export function queryFlow() {
  const listRes = http.get(`${BASE_URL}/api/inventory/rooms`, params('rooms_list'));
  const list = safeJson(listRes);
  check(listRes, {
    'rooms_list: status 200': r => r.status === 200,
    'rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available}': () =>
      !!list && Array.isArray(list.data) && list.data.length === 3 &&
      list.data.every(x => typeof x.id === 'string' && typeof x.name === 'string' &&
        typeof x.pricePerNight === 'number' && typeof x.available === 'boolean'),
  }, { endpoint: 'rooms_list' });

  thinkTime();

  const ids = list && Array.isArray(list.data) && list.data.length ? list.data.map(x => x.id) : ROOM_IDS;
  const roomId = ids[Math.floor(Math.random() * ids.length)];
  const avRes = http.get(`${BASE_URL}/api/inventory/rooms/${roomId}/availability`, params('availability'));
  const av = safeJson(avRes);
  check(avRes, {
    'availability: status 200': r => r.status === 200,
    'availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data': () =>
      !!av && av.roomId === roomId && typeof av.available === 'boolean' && isIso(av.checkedAt),
  }, { endpoint: 'availability' });
}

/** Flujo de reserva: crear reserva (201 o 409 esperados) y confirmar en el listado. */
export function bookingFlow() {
  const roomId = BOOKABLE_ROOM_IDS[exec.scenario.iterationInTest % BOOKABLE_ROOM_IDS.length];
  // Nombre único por VU/iteración: sin colisiones entre VUs y trazable en el listado.
  const customerName = `k6-${exec.scenario.name}-vu${exec.vu.idInTest}-it${exec.vu.iterationInScenario}`;
  const nights = 1 + (exec.vu.iterationInScenario % 3);
  const started = Date.now();

  const res = http.post(
    `${BASE_URL}/api/bookings/bookings`,
    JSON.stringify({ customerName, roomId, nights }),
    params('booking_create', { headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, responseCallback: BOOKING_EXPECTED }),
  );
  const body = safeJson(res);
  let outcome;
  if (res.status === 201) { outcome = 'confirmed'; bookingConfirmed.add(1); }
  else if (res.status === 409) { outcome = 'conflict'; bookingConflict.add(1); }
  else { outcome = 'unexpected'; bookingUnexpected.add(1, { status: String(res.status) }); }
  bookingCreateDuration.add(res.timings.duration, { outcome });

  check(res, {
    'booking_create: status 201 o 409 (contención esperada)': r => r.status === 201 || r.status === 409,
    'booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights}': r =>
      r.status !== 201 || (!!body && !!body.data && /^B\d{4}$/.test(body.data.id) &&
        body.data.status === 'CONFIRMED' && body.data.roomId === roomId &&
        body.data.customerName === customerName && body.data.nights === nights && isIso(body.data.createdAt)),
    'booking_create: 409 → error.code ROOM_UNAVAILABLE': r =>
      r.status !== 409 || (!!body && !!body.error && body.error.code === 'ROOM_UNAVAILABLE'),
  }, { endpoint: 'booking_create' });

  const listRes = http.get(`${BASE_URL}/api/bookings/bookings`, params('booking_list'));
  const list = safeJson(listRes);
  bookingFlowDuration.add(Date.now() - started, { outcome });
  check(listRes, {
    'booking_list: status 200': r => r.status === 200,
    [`booking_list: data[] con <= ${MAX_CONFIRMABLE_BOOKINGS} reservas (sin overbooking)`]: () =>
      !!list && Array.isArray(list.data) && list.data.length <= MAX_CONFIRMABLE_BOOKINGS,
    'booking_list: la reserva confirmada aparece en el listado': () =>
      outcome !== 'confirmed' || (!!list && Array.isArray(list.data) && list.data.some(b => b.id === body.data.id)),
  }, { endpoint: 'booking_list' });
}

/** Iteración de usuario: siempre consulta; 1 de cada BOOKING_EVERY iteraciones además reserva. */
export function userJourney() {
  queryFlow();
  thinkTime();
  if (exec.scenario.iterationInTest % BOOKING_EVERY === 0) {
    bookingFlow();
    thinkTime();
  }
}

/** Antes de cargar: el stack debe estar fresco (2 habitaciones libres, 0 reservas). */
export function assertFreshStack() {
  const rooms = safeJson(http.get(`${BASE_URL}/api/inventory/rooms`, { timeout: '10s', tags: { name: 'setup' } }));
  const bookings = safeJson(http.get(`${BASE_URL}/api/bookings/bookings`, { timeout: '10s', tags: { name: 'setup' } }));
  const free = rooms && Array.isArray(rooms.data) ? rooms.data.filter(r => r.available).map(r => r.id) : null;
  if (!free || !bookings || !Array.isArray(bookings.data)) {
    exec.test.abort(`El stack en ${BASE_URL} no responde correctamente en setup()`);
  }
  if (free.join(',') !== BOOKABLE_ROOM_IDS.join(',') || bookings.data.length !== 0) {
    exec.test.abort(`Stack no fresco (libres=${free}, reservas=${bookings.data.length}). Reinicia el stack (D-11: sin endpoint de reset).`);
  }
  // Inicializa los contadores para que sus thresholds se evalúen aunque no haya muestras.
  bookingConfirmed.add(0); bookingConflict.add(0); bookingUnexpected.add(0);
  return { startedAt: new Date().toISOString() };
}

/** Después de la carga: invariantes de consistencia entre Booking e Inventory. */
export function consistencyChecks() {
  const tags = { endpoint: 'consistency' };
  const roomsRes = http.get(`${BASE_URL}/api/inventory/rooms`, { timeout: '10s', tags: { name: 'teardown' } });
  const bookingsRes = http.get(`${BASE_URL}/api/bookings/bookings`, { timeout: '10s', tags: { name: 'teardown' } });
  const rooms = safeJson(roomsRes);
  const bookings = safeJson(bookingsRes);
  const okData = !!rooms && Array.isArray(rooms.data) && !!bookings && Array.isArray(bookings.data);
  const bookedIds = okData ? bookings.data.map(b => b.roomId) : [];
  check(null, {
    [`consistency: <= ${MAX_CONFIRMABLE_BOOKINGS} reservas y sin habitación duplicada`]: () =>
      okData && bookedIds.length <= MAX_CONFIRMABLE_BOOKINGS && new Set(bookedIds).size === bookedIds.length,
    'consistency: toda habitación reservada figura available:false en Inventory': () =>
      okData && bookedIds.every(id => rooms.data.some(r => r.id === id && r.available === false)),
    'consistency: ninguna habitación reservable HELD sin reserva (D-05)': () =>
      okData && rooms.data.filter(r => BOOKABLE_ROOM_IDS.includes(r.id) && r.available === false)
        .every(r => bookedIds.includes(r.id)),
  }, tags);
  if (okData) {
    console.log(`[teardown] reservas confirmadas=${bookings.data.length} habitaciones=${JSON.stringify(rooms.data.map(r => `${r.id}:${r.available}`))}`);
  }
}
