# k6 — escenario soak

- BASE_URL: `http://127.0.0.1:34945`
- Duración real: 931.8 s · iteraciones: 2575 · VUs máx: 10
- http_reqs: 6872 (7.38 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `booking_unexpected` | `count==0` | PASS |
| `booking_confirmed` | `count<=2` | PASS |
| `checks` | `rate>0.99` | PASS |
| `http_req_failed` | `rate<0.01` | PASS |
| `http_req_duration{method:GET}` | `p(95)<800` | PASS |
| `http_req_duration{endpoint:booking_create}` | `p(95)<1500` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 3.7 | 3.5 | 4.3 | 4.7 | 5.9 | 72.6 |
| `booking_create_duration{outcome:confirmed}` | 43.1 | 43.1 | 66.7 | 69.6 | 72.0 | 72.6 |
| `booking_create_duration{outcome:conflict}` | 3.6 | 3.5 | 4.3 | 4.7 | 5.7 | 12.0 |
| `booking_flow_duration` | 5.5 | 5.0 | 6.0 | 7.0 | 8.4 | 77.0 |
| `http_req_duration` | 1.9 | 1.7 | 3.2 | 3.7 | 4.6 | 72.6 |
| `http_req_duration{endpoint:availability}` | 1.7 | 1.6 | 2.2 | 2.5 | 3.1 | 7.7 |
| `http_req_duration{endpoint:booking_create}` | 3.7 | 3.5 | 4.3 | 4.7 | 5.9 | 72.6 |
| `http_req_duration{endpoint:booking_list}` | 1.5 | 1.4 | 1.9 | 2.1 | 2.8 | 7.5 |
| `http_req_duration{endpoint:rooms_list}` | 1.7 | 1.6 | 2.2 | 2.4 | 3.2 | 10.7 |
| `http_req_duration{expected_response:true}` | 1.9 | 1.7 | 3.2 | 3.7 | 4.6 | 72.6 |
| `http_req_duration{method:GET}` | 1.7 | 1.6 | 2.2 | 2.4 | 3.1 | 22.0 |
| `http_req_duration{phase:ramp_down,endpoint:booking_create}` | 3.5 | 3.5 | 3.8 | 4.0 | 4.4 | 4.5 |
| `http_req_duration{phase:ramp_down,method:GET}` | 1.6 | 1.6 | 1.9 | 2.0 | 2.2 | 2.4 |
| `http_req_duration{phase:ramp_up,endpoint:booking_create}` | 11.0 | 5.8 | 11.6 | 34.3 | 64.9 | 72.6 |
| `http_req_duration{phase:ramp_up,method:GET}` | 2.6 | 2.5 | 3.8 | 4.3 | 5.4 | 6.7 |
| `http_req_duration{phase:third_1,endpoint:booking_create}` | 4.0 | 3.9 | 4.7 | 5.0 | 5.8 | 12.0 |
| `http_req_duration{phase:third_1,method:GET}` | 1.9 | 1.8 | 2.4 | 2.6 | 3.7 | 10.7 |
| `http_req_duration{phase:third_2,endpoint:booking_create}` | 3.4 | 3.4 | 3.9 | 4.1 | 4.6 | 4.7 |
| `http_req_duration{phase:third_2,method:GET}` | 1.6 | 1.5 | 2.0 | 2.1 | 2.5 | 3.7 |
| `http_req_duration{phase:third_3,endpoint:booking_create}` | 3.3 | 3.3 | 3.8 | 4.1 | 4.5 | 5.0 |
| `http_req_duration{phase:third_3,method:GET}` | 1.5 | 1.4 | 1.9 | 2.0 | 2.4 | 4.9 |
| `iteration_duration` | 3500.4 | 3258.8 | 4770.6 | 5032.7 | 5392.2 | 5797.0 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 6872 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 2575 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 859 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 859 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 2575 |
| `http_req_failed{phase:ramp_down}` | 0.00 % | 0 | 124 |
| `http_req_failed{phase:ramp_up}` | 0.00 % | 0 | 112 |
| `http_req_failed{phase:third_1}` | 0.00 % | 0 | 2072 |
| `http_req_failed{phase:third_2}` | 0.00 % | 0 | 2272 |
| `http_req_failed{phase:third_3}` | 0.00 % | 0 | 2288 |
| `checks` | 100.00 % | 15457 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 5150 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 2577 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 2577 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 5150 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.00/s |
| `booking_conflict` | 857 | 0.92/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 6872 | 7.38/s |
| `http_reqs{phase:ramp_down}` | 124 | 0.13/s |
| `http_reqs{phase:ramp_up}` | 112 | 0.12/s |
| `http_reqs{phase:third_1}` | 2072 | 2.22/s |
| `http_reqs{phase:third_2}` | 2272 | 2.44/s |
| `http_reqs{phase:third_3}` | 2288 | 2.46/s |
| `iterations` | 2575 | 2.76/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 2575 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 2575 | 0 |
| availability: status 200 | 2575 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 2575 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 859 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 859 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 859 | 0 |
| booking_list: status 200 | 859 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 859 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 859 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
