# k6 — escenario smoke

- BASE_URL: `http://127.0.0.1:40729`
- Duración real: 60.2 s · iteraciones: 17 · VUs máx: 1
- http_reqs: 50 (0.83 req/s) · http_req_failed: 92.00 % · checks: 19.63 %
- Thresholds en FAIL: 4

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `http_req_failed` | `rate<0.01` | **FAIL** |
| `checks` | `rate>0.99` | **FAIL** |
| `booking_flow_duration` | `p(95)<1500` | PASS |
| `http_req_duration{endpoint:booking_create}` | `p(95)<1500` | PASS |
| `http_req_duration{flow:query}` | `p(95)<800` | PASS |
| `http_req_duration{method:GET}` | `p(95)<800` | PASS |
| `booking_confirmed` | `count>=1` | **FAIL** |
| `booking_confirmed` | `count<=2` | PASS |
| `booking_unexpected` | `count==0` | **FAIL** |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 1.1 | 1.1 | 1.2 | 1.2 | 1.2 | 1.2 |
| `booking_create_duration{outcome:confirmed}` | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| `booking_create_duration{outcome:conflict}` | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 | 0.0 |
| `booking_flow_duration` | 3.2 | 3.0 | 3.5 | 3.8 | 4.0 | 4.0 |
| `http_req_duration` | 1.7 | 1.2 | 1.2 | 2.8 | 12.9 | 22.3 |
| `http_req_duration{endpoint:availability}` | 1.1 | 1.1 | 1.2 | 1.2 | 1.2 | 1.2 |
| `http_req_duration{endpoint:booking_create}` | 1.1 | 1.1 | 1.2 | 1.2 | 1.2 | 1.2 |
| `http_req_duration{endpoint:booking_list}` | 1.1 | 1.1 | 1.2 | 1.2 | 1.2 | 1.2 |
| `http_req_duration{endpoint:rooms_list}` | 1.1 | 1.2 | 1.2 | 1.2 | 1.2 | 1.2 |
| `http_req_duration{expected_response:true}` | 7.8 | 3.0 | 16.6 | 19.4 | 21.7 | 22.3 |
| `http_req_duration{flow:query}` | 1.1 | 1.2 | 1.2 | 1.2 | 1.2 | 1.2 |
| `http_req_duration{method:GET}` | 1.7 | 1.2 | 1.2 | 2.8 | 14.1 | 22.3 |
| `iteration_duration` | 3539.3 | 3411.0 | 4415.3 | 4666.3 | 5393.3 | 5575.1 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 92.00 % | 46 | 4 |
| `http_req_failed{endpoint:availability}` | 100.00 % | 17 | 0 |
| `http_req_failed{endpoint:booking_create}` | 100.00 % | 6 | 0 |
| `http_req_failed{endpoint:booking_list}` | 100.00 % | 6 | 0 |
| `http_req_failed{endpoint:rooms_list}` | 100.00 % | 17 | 0 |
| `checks` | 19.63 % | 21 | 86 |
| `checks{endpoint:availability}` | 0.00 % | 0 | 34 |
| `checks{endpoint:booking_create}` | 66.67 % | 12 | 6 |
| `checks{endpoint:booking_list}` | 33.33 % | 6 | 12 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 0.00 % | 0 | 34 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 0 | 0.00/s |
| `booking_conflict` | 0 | 0.00/s |
| `booking_unexpected` | 6 | 0.10/s |
| `http_reqs` | 50 | 0.83/s |
| `iterations` | 17 | 0.28/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 0 | 17 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 0 | 17 |
| availability: status 200 | 0 | 17 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 0 | 17 |
| booking_create: status 201 o 409 (contención esperada) | 0 | 6 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 6 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 6 | 0 |
| booking_list: status 200 | 0 | 6 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 0 | 6 |
| booking_list: la reserva confirmada aparece en el listado | 6 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
