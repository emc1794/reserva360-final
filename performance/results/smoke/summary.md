# k6 — escenario smoke

- BASE_URL: `http://127.0.0.1:36843`
- Duración real: 61.3 s · iteraciones: 18 · VUs máx: 1
- http_reqs: 52 (0.85 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `checks` | `rate>0.99` | PASS |
| `booking_confirmed` | `count>=1` | PASS |
| `booking_confirmed` | `count<=2` | PASS |
| `booking_flow_duration` | `p(95)<1500` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `http_req_duration{flow:query}` | `p(95)<800` | PASS |
| `http_req_duration{method:GET}` | `p(95)<800` | PASS |
| `booking_unexpected` | `count==0` | PASS |
| `http_req_duration{endpoint:booking_create}` | `p(95)<1500` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 16.5 | 7.5 | 35.1 | 46.7 | 56.1 | 58.4 |
| `booking_create_duration{outcome:confirmed}` | 35.1 | 35.1 | 53.8 | 56.1 | 58.0 | 58.4 |
| `booking_create_duration{outcome:conflict}` | 7.2 | 7.2 | 7.6 | 7.6 | 7.7 | 7.7 |
| `booking_flow_duration` | 19.2 | 10.0 | 38.0 | 50.0 | 59.6 | 62.0 |
| `http_req_duration` | 5.1 | 3.1 | 7.1 | 9.5 | 39.4 | 58.4 |
| `http_req_duration{endpoint:availability}` | 3.4 | 3.1 | 4.3 | 4.8 | 5.9 | 6.2 |
| `http_req_duration{endpoint:booking_create}` | 16.5 | 7.5 | 35.1 | 46.7 | 56.1 | 58.4 |
| `http_req_duration{endpoint:booking_list}` | 2.5 | 2.3 | 3.0 | 3.1 | 3.2 | 3.2 |
| `http_req_duration{endpoint:rooms_list}` | 3.3 | 2.9 | 4.4 | 5.4 | 5.5 | 5.6 |
| `http_req_duration{expected_response:true}` | 5.1 | 3.1 | 7.1 | 9.5 | 39.4 | 58.4 |
| `http_req_duration{flow:query}` | 3.4 | 3.0 | 4.4 | 5.4 | 6.0 | 6.2 |
| `http_req_duration{method:GET}` | 3.6 | 2.9 | 4.4 | 5.5 | 14.4 | 21.2 |
| `iteration_duration` | 3402.9 | 2995.6 | 4709.5 | 4811.5 | 4915.6 | 4941.6 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 52 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 18 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 6 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 6 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 18 |
| `checks` | 100.00 % | 111 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 36 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 18 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 18 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 36 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.03/s |
| `booking_conflict` | 4 | 0.07/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 52 | 0.85/s |
| `iterations` | 18 | 0.29/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 18 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 18 | 0 |
| availability: status 200 | 18 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 18 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 6 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 6 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 6 | 0 |
| booking_list: status 200 | 6 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 6 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 6 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
