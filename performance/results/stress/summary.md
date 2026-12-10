# k6 — escenario stress

- BASE_URL: `http://127.0.0.1:45271`
- Duración real: 512.4 s · iteraciones: 4472 · VUs máx: 60
- http_reqs: 11930 (23.28 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `http_req_duration{method:GET}` | `p(95)<1600` | PASS |
| `checks` | `rate>0.95` | PASS |
| `http_req_failed` | `rate<0.05` | PASS |
| `http_req_duration{endpoint:booking_create}` | `p(95)<3000` | PASS |
| `booking_unexpected` | `count==0` | PASS |
| `booking_confirmed` | `count<=2` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 3.4 | 3.1 | 4.1 | 4.5 | 8.5 | 71.4 |
| `booking_create_duration{outcome:confirmed}` | 42.2 | 42.2 | 65.6 | 68.5 | 70.8 | 71.4 |
| `booking_create_duration{outcome:conflict}` | 3.3 | 3.1 | 4.1 | 4.5 | 7.6 | 27.9 |
| `booking_flow_duration` | 5.2 | 5.0 | 6.0 | 7.0 | 16.0 | 76.0 |
| `http_req_duration` | 1.8 | 1.4 | 3.0 | 3.5 | 6.0 | 71.4 |
| `http_req_duration{endpoint:availability}` | 1.5 | 1.3 | 2.0 | 2.3 | 5.5 | 18.2 |
| `http_req_duration{endpoint:booking_create}` | 3.4 | 3.1 | 4.1 | 4.5 | 8.5 | 71.4 |
| `http_req_duration{endpoint:booking_list}` | 1.5 | 1.3 | 1.8 | 2.2 | 6.7 | 27.4 |
| `http_req_duration{endpoint:rooms_list}` | 1.5 | 1.3 | 2.0 | 2.4 | 5.3 | 19.0 |
| `http_req_duration{expected_response:true}` | 1.8 | 1.4 | 3.0 | 3.5 | 6.0 | 71.4 |
| `http_req_duration{method:GET}` | 1.5 | 1.3 | 2.0 | 2.3 | 5.6 | 27.4 |
| `http_req_duration{phase:ramp_10,endpoint:booking_create}` | 10.6 | 5.7 | 10.5 | 30.5 | 63.2 | 71.4 |
| `http_req_duration{phase:ramp_10,method:GET}` | 2.6 | 2.4 | 3.7 | 4.2 | 5.6 | 5.7 |
| `http_req_duration{phase:ramp_20,endpoint:booking_create}` | 3.7 | 3.6 | 4.2 | 4.2 | 4.6 | 4.6 |
| `http_req_duration{phase:ramp_20,method:GET}` | 1.8 | 1.7 | 2.2 | 2.4 | 3.2 | 4.7 |
| `http_req_duration{phase:ramp_40,endpoint:booking_create}` | 4.9 | 3.7 | 9.0 | 11.0 | 15.6 | 27.9 |
| `http_req_duration{phase:ramp_40,method:GET}` | 2.9 | 1.7 | 6.3 | 9.0 | 15.2 | 27.4 |
| `http_req_duration{phase:ramp_60,endpoint:booking_create}` | 3.2 | 3.1 | 3.8 | 4.2 | 5.8 | 7.0 |
| `http_req_duration{phase:ramp_60,method:GET}` | 1.3 | 1.2 | 1.7 | 1.9 | 3.1 | 17.4 |
| `http_req_duration{phase:ramp_down,endpoint:booking_create}` | 2.9 | 2.9 | 3.4 | 3.7 | 4.2 | 4.3 |
| `http_req_duration{phase:ramp_down,method:GET}` | 1.3 | 1.2 | 1.6 | 1.8 | 2.5 | 4.6 |
| `http_req_duration{phase:step_10,endpoint:booking_create}` | 4.2 | 4.1 | 4.8 | 5.1 | 5.9 | 6.9 |
| `http_req_duration{phase:step_10,method:GET}` | 2.0 | 1.9 | 2.5 | 2.7 | 3.2 | 3.7 |
| `http_req_duration{phase:step_20,endpoint:booking_create}` | 3.4 | 3.4 | 3.9 | 4.1 | 4.4 | 5.0 |
| `http_req_duration{phase:step_20,method:GET}` | 1.5 | 1.5 | 1.9 | 2.0 | 2.5 | 5.6 |
| `http_req_duration{phase:step_40,endpoint:booking_create}` | 3.1 | 3.0 | 3.6 | 3.8 | 5.5 | 11.7 |
| `http_req_duration{phase:step_40,method:GET}` | 1.4 | 1.2 | 1.6 | 1.9 | 4.7 | 18.1 |
| `http_req_duration{phase:step_60,endpoint:booking_create}` | 3.0 | 3.0 | 3.5 | 3.9 | 4.5 | 6.5 |
| `http_req_duration{phase:step_60,method:GET}` | 1.3 | 1.3 | 1.7 | 1.9 | 2.6 | 6.3 |
| `iteration_duration` | 3499.4 | 3297.7 | 4776.1 | 5032.2 | 5461.0 | 5859.1 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 11930 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 4472 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 1491 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 1491 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 4472 |
| `http_req_failed{phase:ramp_10}` | 0.00 % | 0 | 118 |
| `http_req_failed{phase:ramp_20}` | 0.00 % | 0 | 344 |
| `http_req_failed{phase:ramp_40}` | 0.00 % | 0 | 702 |
| `http_req_failed{phase:ramp_60}` | 0.00 % | 0 | 1160 |
| `http_req_failed{phase:ramp_down}` | 0.00 % | 0 | 690 |
| `http_req_failed{phase:step_10}` | 0.00 % | 0 | 690 |
| `http_req_failed{phase:step_20}` | 0.00 % | 0 | 1376 |
| `http_req_failed{phase:step_40}` | 0.00 % | 0 | 2728 |
| `http_req_failed{phase:step_60}` | 0.00 % | 0 | 4118 |
| `checks` | 100.00 % | 26837 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 8944 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 4473 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 4473 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 8944 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.00/s |
| `booking_conflict` | 1489 | 2.91/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 11930 | 23.28/s |
| `http_reqs{phase:ramp_10}` | 118 | 0.23/s |
| `http_reqs{phase:ramp_20}` | 344 | 0.67/s |
| `http_reqs{phase:ramp_40}` | 702 | 1.37/s |
| `http_reqs{phase:ramp_60}` | 1160 | 2.26/s |
| `http_reqs{phase:ramp_down}` | 690 | 1.35/s |
| `http_reqs{phase:step_10}` | 690 | 1.35/s |
| `http_reqs{phase:step_20}` | 1376 | 2.69/s |
| `http_reqs{phase:step_40}` | 2728 | 5.32/s |
| `http_reqs{phase:step_60}` | 4118 | 8.04/s |
| `iterations` | 4472 | 8.73/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 4472 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 4472 | 0 |
| availability: status 200 | 4472 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 4472 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 1491 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 1491 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 1491 | 0 |
| booking_list: status 200 | 1491 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 1491 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 1491 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
