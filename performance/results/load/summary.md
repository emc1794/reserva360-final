# k6 — escenario load

- BASE_URL: `http://127.0.0.1:45787`
- Duración real: 422.5 s · iteraciones: 2065 · VUs máx: 20
- http_reqs: 5512 (13.05 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `http_req_duration{endpoint:booking_create}` | `p(95)<1500` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `booking_confirmed` | `count<=2` | PASS |
| `booking_unexpected` | `count==0` | PASS |
| `booking_flow_duration` | `p(95)<1500` | PASS |
| `checks` | `rate>0.99` | PASS |
| `http_req_duration{flow:query}` | `p(95)<800` | PASS |
| `http_req_duration{method:GET}` | `p(95)<800` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 3.6 | 3.3 | 4.2 | 4.6 | 5.9 | 69.4 |
| `booking_create_duration{outcome:confirmed}` | 40.8 | 40.8 | 63.7 | 66.5 | 68.8 | 69.4 |
| `booking_create_duration{outcome:conflict}` | 3.5 | 3.3 | 4.2 | 4.6 | 5.7 | 7.0 |
| `booking_flow_duration` | 5.3 | 5.0 | 6.0 | 7.0 | 8.1 | 73.0 |
| `http_req_duration` | 1.8 | 1.5 | 3.1 | 3.5 | 4.4 | 69.4 |
| `http_req_duration{endpoint:availability}` | 1.6 | 1.5 | 2.0 | 2.4 | 3.0 | 6.2 |
| `http_req_duration{endpoint:booking_create}` | 3.6 | 3.3 | 4.2 | 4.6 | 5.9 | 69.4 |
| `http_req_duration{endpoint:booking_list}` | 1.4 | 1.3 | 1.8 | 2.0 | 2.6 | 5.2 |
| `http_req_duration{endpoint:rooms_list}` | 1.6 | 1.5 | 2.1 | 2.4 | 3.1 | 6.4 |
| `http_req_duration{expected_response:true}` | 1.8 | 1.5 | 3.1 | 3.5 | 4.4 | 69.4 |
| `http_req_duration{flow:query}` | 1.6 | 1.5 | 2.1 | 2.4 | 3.0 | 6.4 |
| `http_req_duration{method:GET}` | 1.6 | 1.4 | 2.0 | 2.3 | 3.0 | 21.7 |
| `http_req_duration{phase:ramp_down,endpoint:booking_create}` | 3.3 | 3.3 | 3.6 | 4.2 | 5.1 | 5.9 |
| `http_req_duration{phase:ramp_down,method:GET}` | 1.4 | 1.3 | 1.7 | 1.8 | 2.2 | 3.0 |
| `http_req_duration{phase:ramp_up,endpoint:booking_create}` | 5.8 | 4.4 | 5.7 | 6.3 | 37.4 | 69.4 |
| `http_req_duration{phase:ramp_up,method:GET}` | 2.2 | 2.1 | 2.8 | 3.3 | 5.2 | 6.4 |
| `http_req_duration{phase:steady_20,endpoint:booking_create}` | 3.4 | 3.3 | 4.0 | 4.3 | 4.8 | 6.1 |
| `http_req_duration{phase:steady_20,method:GET}` | 1.5 | 1.4 | 1.9 | 2.2 | 2.7 | 4.8 |
| `iteration_duration` | 3510.0 | 3333.0 | 4715.1 | 4982.9 | 5369.2 | 5883.1 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 5512 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 2065 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 689 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 689 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 2065 |
| `http_req_failed{phase:ramp_down}` | 0.00 % | 0 | 492 |
| `http_req_failed{phase:ramp_up}` | 0.00 % | 0 | 454 |
| `http_req_failed{phase:steady_20}` | 0.00 % | 0 | 4562 |
| `checks` | 100.00 % | 12397 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 4130 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 2067 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 2067 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 4130 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.00/s |
| `booking_conflict` | 687 | 1.63/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 5512 | 13.05/s |
| `http_reqs{phase:ramp_down}` | 492 | 1.16/s |
| `http_reqs{phase:ramp_up}` | 454 | 1.07/s |
| `http_reqs{phase:steady_20}` | 4562 | 10.80/s |
| `iterations` | 2065 | 4.89/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 2065 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 2065 | 0 |
| availability: status 200 | 2065 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 2065 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 689 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 689 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 689 | 0 |
| booking_list: status 200 | 689 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 689 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 689 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
