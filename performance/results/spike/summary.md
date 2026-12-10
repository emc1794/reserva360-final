# k6 — escenario spike

- BASE_URL: `http://127.0.0.1:37823`
- Duración real: 241.9 s · iteraciones: 1049 · VUs máx: 40
- http_reqs: 2802 (11.58 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `booking_confirmed` | `count<=2` | PASS |
| `http_req_duration{phase:recovery,method:GET}` | `p(95)<800` | PASS |
| `http_req_duration{phase:recovery,endpoint:booking_create}` | `p(95)<1500` | PASS |
| `booking_unexpected` | `count==0` | PASS |
| `http_req_failed` | `rate<0.05` | PASS |
| `http_req_failed{phase:spike}` | `rate<0.05` | PASS |
| `checks` | `rate>0.95` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 3.8 | 3.4 | 4.6 | 5.3 | 6.5 | 50.8 |
| `booking_create_duration{outcome:confirmed}` | 31.0 | 31.0 | 46.8 | 48.8 | 50.4 | 50.8 |
| `booking_create_duration{outcome:conflict}` | 3.6 | 3.4 | 4.5 | 5.1 | 6.2 | 6.6 |
| `booking_flow_duration` | 5.6 | 5.0 | 7.0 | 8.0 | 9.0 | 54.0 |
| `http_req_duration` | 2.0 | 1.6 | 3.2 | 3.7 | 5.0 | 50.8 |
| `http_req_duration{endpoint:availability}` | 1.7 | 1.5 | 2.4 | 2.7 | 3.5 | 4.9 |
| `http_req_duration{endpoint:booking_create}` | 3.8 | 3.4 | 4.6 | 5.3 | 6.5 | 50.8 |
| `http_req_duration{endpoint:booking_list}` | 1.6 | 1.5 | 1.9 | 2.2 | 3.2 | 5.4 |
| `http_req_duration{endpoint:rooms_list}` | 1.7 | 1.6 | 2.4 | 2.6 | 3.5 | 8.5 |
| `http_req_duration{expected_response:true}` | 2.0 | 1.6 | 3.2 | 3.7 | 5.0 | 50.8 |
| `http_req_duration{phase:base,endpoint:booking_create}` | 5.3 | 5.2 | 6.2 | 6.3 | 6.6 | 6.6 |
| `http_req_duration{phase:base,method:GET}` | 2.3 | 2.4 | 2.8 | 3.1 | 3.5 | 3.8 |
| `http_req_duration{phase:ramp_down,endpoint:booking_create}` | 5.0 | 5.0 | 5.7 | 5.8 | 5.9 | 5.9 |
| `http_req_duration{phase:ramp_down,method:GET}` | 2.1 | 2.1 | 2.6 | 2.6 | 2.6 | 2.6 |
| `http_req_duration{phase:recovery,endpoint:booking_create}` | 4.1 | 4.2 | 4.6 | 4.9 | 6.0 | 6.2 |
| `http_req_duration{phase:recovery,method:GET}` | 2.2 | 2.2 | 2.7 | 3.1 | 3.5 | 3.6 |
| `http_req_duration{phase:spike_down,endpoint:booking_create}` | 3.2 | 3.3 | 3.6 | 3.8 | 3.9 | 4.0 |
| `http_req_duration{phase:spike_down,method:GET}` | 1.3 | 1.2 | 1.6 | 1.8 | 1.9 | 2.4 |
| `http_req_duration{phase:spike_up,endpoint:booking_create}` | 3.9 | 3.8 | 4.5 | 4.6 | 4.9 | 5.1 |
| `http_req_duration{phase:spike_up,method:GET}` | 2.0 | 1.8 | 2.4 | 2.7 | 3.3 | 8.5 |
| `http_req_duration{phase:spike,endpoint:booking_create}` | 3.3 | 3.3 | 3.9 | 4.0 | 4.6 | 5.5 |
| `http_req_duration{phase:spike,method:GET}` | 1.5 | 1.4 | 1.8 | 2.0 | 2.7 | 5.4 |
| `http_req_duration{phase:warmup,endpoint:booking_create}` | 22.9 | 11.2 | 42.9 | 46.8 | 50.0 | 50.8 |
| `http_req_duration{phase:warmup,method:GET}` | 3.7 | 3.7 | 4.8 | 4.9 | 4.9 | 4.9 |
| `iteration_duration` | 3511.5 | 3330.3 | 4810.2 | 5051.1 | 5432.1 | 5647.7 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 2802 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 1049 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 350 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 350 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 1049 |
| `http_req_failed{phase:base}` | 0.00 % | 0 | 194 |
| `http_req_failed{phase:ramp_down}` | 0.00 % | 0 | 18 |
| `http_req_failed{phase:recovery}` | 0.00 % | 0 | 340 |
| `http_req_failed{phase:spike_down}` | 0.00 % | 0 | 184 |
| `http_req_failed{phase:spike_up}` | 0.00 % | 0 | 212 |
| `http_req_failed{phase:spike}` | 0.00 % | 0 | 1828 |
| `http_req_failed{phase:warmup}` | 0.00 % | 0 | 22 |
| `checks` | 100.00 % | 6299 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 2098 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 1050 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 1050 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 2098 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.01/s |
| `booking_conflict` | 348 | 1.44/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 2802 | 11.58/s |
| `http_reqs{phase:base}` | 194 | 0.80/s |
| `http_reqs{phase:ramp_down}` | 18 | 0.07/s |
| `http_reqs{phase:recovery}` | 340 | 1.41/s |
| `http_reqs{phase:spike_down}` | 184 | 0.76/s |
| `http_reqs{phase:spike_up}` | 212 | 0.88/s |
| `http_reqs{phase:spike}` | 1828 | 7.56/s |
| `http_reqs{phase:warmup}` | 22 | 0.09/s |
| `iterations` | 1049 | 4.34/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 1049 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 1049 | 0 |
| availability: status 200 | 1049 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 1049 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 350 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 350 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 350 | 0 |
| booking_list: status 200 | 350 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 350 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 350 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
