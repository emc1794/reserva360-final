# k6 — escenario smoke

- BASE_URL: `http://127.0.0.1:42989`
- Duración real: 60.4 s · iteraciones: 17 · VUs máx: 1
- http_reqs: 50 (0.83 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `http_req_duration{endpoint:booking_create}` | `p(95)<1500` | PASS |
| `booking_flow_duration` | `p(95)<1500` | PASS |
| `booking_confirmed` | `count>=1` | PASS |
| `booking_confirmed` | `count<=2` | PASS |
| `http_req_duration{method:GET}` | `p(95)<800` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `checks` | `rate>0.99` | PASS |
| `http_req_duration{flow:query}` | `p(95)<800` | PASS |
| `booking_unexpected` | `count==0` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 14.5 | 7.8 | 28.5 | 35.7 | 41.4 | 42.9 |
| `booking_create_duration{outcome:confirmed}` | 28.5 | 28.5 | 40.0 | 41.4 | 42.6 | 42.9 |
| `booking_create_duration{outcome:conflict}` | 7.6 | 7.5 | 7.9 | 7.9 | 8.0 | 8.0 |
| `booking_flow_duration` | 17.5 | 11.0 | 32.0 | 39.0 | 44.6 | 46.0 |
| `http_req_duration` | 5.0 | 2.9 | 7.7 | 11.4 | 33.0 | 42.9 |
| `http_req_duration{endpoint:availability}` | 3.6 | 2.8 | 5.1 | 6.4 | 7.8 | 8.1 |
| `http_req_duration{endpoint:booking_create}` | 14.5 | 7.8 | 28.5 | 35.7 | 41.4 | 42.9 |
| `http_req_duration{endpoint:booking_list}` | 2.7 | 2.7 | 3.3 | 3.3 | 3.3 | 3.3 |
| `http_req_duration{endpoint:rooms_list}` | 3.3 | 3.0 | 4.2 | 5.0 | 5.6 | 5.7 |
| `http_req_duration{expected_response:true}` | 5.0 | 2.9 | 7.7 | 11.4 | 33.0 | 42.9 |
| `http_req_duration{flow:query}` | 3.4 | 2.9 | 4.7 | 5.8 | 7.4 | 8.1 |
| `http_req_duration{method:GET}` | 3.7 | 2.8 | 4.7 | 6.0 | 16.5 | 22.8 |
| `iteration_duration` | 3549.5 | 3323.1 | 4645.0 | 4793.4 | 4852.1 | 4866.8 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 50 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 17 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 6 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 6 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 17 |
| `checks` | 100.00 % | 107 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 34 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 18 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 18 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 34 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.03/s |
| `booking_conflict` | 4 | 0.07/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 50 | 0.83/s |
| `iterations` | 17 | 0.28/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 17 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 17 | 0 |
| availability: status 200 | 17 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 17 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 6 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 6 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 6 | 0 |
| booking_list: status 200 | 6 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 6 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 6 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
