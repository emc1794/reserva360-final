# k6 — escenario stress

- BASE_URL: `http://127.0.0.1:37663`
- Duración real: 510.0 s · iteraciones: 513568 · VUs máx: 60
- http_reqs: 1369520 (2685.17 req/s) · http_req_failed: 0.00 % · checks: 100.00 %
- Thresholds en FAIL: 0

## Thresholds (criterios; se omiten los de solo visibilidad)
| Métrica | Expresión | Resultado |
|---|---|---|
| `http_req_duration{endpoint:booking_create}` | `p(95)<3000` | PASS |
| `booking_confirmed` | `count<=2` | PASS |
| `booking_unexpected` | `count==0` | PASS |
| `http_req_failed` | `rate<0.05` | PASS |
| `checks` | `rate>0.95` | PASS |
| `http_req_duration{method:GET}` | `p(95)<1600` | PASS |

## Latencias (ms)
| Métrica | avg | med | p90 | p95 | p99 | max |
|---|---|---|---|---|---|---|
| `booking_create_duration` | 10.2 | 8.5 | 19.2 | 20.7 | 23.9 | 73.5 |
| `booking_create_duration{outcome:confirmed}` | 35.3 | 35.3 | 54.7 | 57.1 | 59.0 | 59.5 |
| `booking_create_duration{outcome:conflict}` | 10.2 | 8.5 | 19.2 | 20.7 | 23.9 | 73.5 |
| `booking_flow_duration` | 21.7 | 17.0 | 42.0 | 44.0 | 50.0 | 124.0 |
| `http_req_duration` | 11.2 | 8.9 | 22.0 | 23.6 | 27.2 | 88.9 |
| `http_req_duration{endpoint:availability}` | 11.4 | 9.0 | 22.2 | 23.7 | 27.3 | 85.2 |
| `http_req_duration{endpoint:booking_create}` | 10.2 | 8.5 | 19.2 | 20.7 | 23.9 | 73.5 |
| `http_req_duration{endpoint:booking_list}` | 11.3 | 8.8 | 22.4 | 24.2 | 28.1 | 78.4 |
| `http_req_duration{endpoint:rooms_list}` | 11.4 | 9.0 | 22.3 | 23.7 | 27.4 | 88.9 |
| `http_req_duration{expected_response:true}` | 11.2 | 8.9 | 22.0 | 23.6 | 27.2 | 88.9 |
| `http_req_duration{method:GET}` | 11.4 | 9.0 | 22.3 | 23.7 | 27.5 | 88.9 |
| `http_req_duration{phase:ramp_10,endpoint:booking_create}` | 2.5 | 2.3 | 3.4 | 3.9 | 5.1 | 59.5 |
| `http_req_duration{phase:ramp_10,method:GET}` | 1.9 | 1.8 | 3.0 | 3.4 | 4.7 | 8.6 |
| `http_req_duration{phase:ramp_20,endpoint:booking_create}` | 5.1 | 5.0 | 6.7 | 7.3 | 8.5 | 13.5 |
| `http_req_duration{phase:ramp_20,method:GET}` | 5.1 | 5.0 | 6.8 | 7.5 | 8.7 | 15.8 |
| `http_req_duration{phase:ramp_40,endpoint:booking_create}` | 9.6 | 9.5 | 12.4 | 13.2 | 15.1 | 24.5 |
| `http_req_duration{phase:ramp_40,method:GET}` | 10.5 | 10.3 | 13.7 | 14.6 | 16.9 | 32.3 |
| `http_req_duration{phase:ramp_60,endpoint:booking_create}` | 16.1 | 15.8 | 19.5 | 20.6 | 23.4 | 35.7 |
| `http_req_duration{phase:ramp_60,method:GET}` | 18.5 | 18.2 | 22.5 | 23.5 | 26.5 | 40.6 |
| `http_req_duration{phase:ramp_down,endpoint:booking_create}` | 10.5 | 10.5 | 18.0 | 19.4 | 21.7 | 27.1 |
| `http_req_duration{phase:ramp_down,method:GET}` | 11.6 | 11.6 | 20.6 | 22.1 | 24.5 | 33.7 |
| `http_req_duration{phase:step_10,endpoint:booking_create}` | 3.7 | 3.5 | 4.6 | 5.2 | 6.2 | 11.0 |
| `http_req_duration{phase:step_10,method:GET}` | 3.5 | 3.3 | 4.4 | 5.0 | 5.9 | 15.8 |
| `http_req_duration{phase:step_20,endpoint:booking_create}` | 6.8 | 6.6 | 8.1 | 8.6 | 10.1 | 15.0 |
| `http_req_duration{phase:step_20,method:GET}` | 7.1 | 6.9 | 8.5 | 8.9 | 10.5 | 19.2 |
| `http_req_duration{phase:step_40,endpoint:booking_create}` | 13.0 | 12.8 | 14.9 | 15.7 | 17.9 | 23.9 |
| `http_req_duration{phase:step_40,method:GET}` | 14.7 | 14.4 | 16.6 | 17.3 | 20.2 | 25.4 |
| `http_req_duration{phase:step_60,endpoint:booking_create}` | 19.6 | 19.3 | 22.5 | 24.1 | 28.5 | 73.5 |
| `http_req_duration{phase:step_60,method:GET}` | 22.8 | 22.4 | 25.8 | 27.7 | 32.7 | 88.9 |
| `iteration_duration` | 30.3 | 27.3 | 59.4 | 83.6 | 93.9 | 219.1 |

## Tasas (http_req_failed, checks)
| Métrica | rate | passes (http_req_failed: nº fallidas) | fails (http_req_failed: nº OK) |
|---|---|---|---|
| `http_req_failed` | 0.00 % | 0 | 1369520 |
| `http_req_failed{endpoint:availability}` | 0.00 % | 0 | 513568 |
| `http_req_failed{endpoint:booking_create}` | 0.00 % | 0 | 171190 |
| `http_req_failed{endpoint:booking_list}` | 0.00 % | 0 | 171190 |
| `http_req_failed{endpoint:rooms_list}` | 0.00 % | 0 | 513568 |
| `http_req_failed{phase:ramp_10}` | 0.00 % | 0 | 63036 |
| `http_req_failed{phase:ramp_20}` | 0.00 % | 0 | 82392 |
| `http_req_failed{phase:ramp_40}` | 0.00 % | 0 | 84018 |
| `http_req_failed{phase:ramp_60}` | 0.00 % | 0 | 80980 |
| `http_req_failed{phase:ramp_down}` | 0.00 % | 0 | 79064 |
| `http_req_failed{phase:step_10}` | 0.00 % | 0 | 244922 |
| `http_req_failed{phase:step_20}` | 0.00 % | 0 | 249920 |
| `http_req_failed{phase:step_40}` | 0.00 % | 0 | 245788 |
| `http_req_failed{phase:step_60}` | 0.00 % | 0 | 239364 |
| `checks` | 100.00 % | 3081415 | 0 |
| `checks{endpoint:availability}` | 100.00 % | 1027136 | 0 |
| `checks{endpoint:booking_create}` | 100.00 % | 513570 | 0 |
| `checks{endpoint:booking_list}` | 100.00 % | 513570 | 0 |
| `checks{endpoint:consistency}` | 100.00 % | 3 | 0 |
| `checks{endpoint:rooms_list}` | 100.00 % | 1027136 | 0 |

## Contadores
| Métrica | count | rate |
|---|---|---|
| `booking_confirmed` | 2 | 0.00/s |
| `booking_conflict` | 171188 | 335.64/s |
| `booking_unexpected` | 0 | 0.00/s |
| `http_reqs` | 1369520 | 2685.17/s |
| `http_reqs{phase:ramp_10}` | 63036 | 123.59/s |
| `http_reqs{phase:ramp_20}` | 82392 | 161.54/s |
| `http_reqs{phase:ramp_40}` | 84018 | 164.73/s |
| `http_reqs{phase:ramp_60}` | 80980 | 158.77/s |
| `http_reqs{phase:ramp_down}` | 79064 | 155.02/s |
| `http_reqs{phase:step_10}` | 244922 | 480.21/s |
| `http_reqs{phase:step_20}` | 249920 | 490.01/s |
| `http_reqs{phase:step_40}` | 245788 | 481.91/s |
| `http_reqs{phase:step_60}` | 239364 | 469.31/s |
| `iterations` | 513568 | 1006.94/s |

## Checks por nombre
| Check | passes | fails |
|---|---|---|
| rooms_list: status 200 | 513568 | 0 |
| rooms_list: data[] con 3 habitaciones {id,name,pricePerNight,available} | 513568 | 0 |
| availability: status 200 | 513568 | 0 |
| availability: {roomId igual, available:boolean, checkedAt ISO} sin envelope data | 513568 | 0 |
| booking_create: status 201 o 409 (contención esperada) | 171190 | 0 |
| booking_create: 201 → data {id B####, status CONFIRMED, roomId, customerName, nights} | 171190 | 0 |
| booking_create: 409 → error.code ROOM_UNAVAILABLE | 171190 | 0 |
| booking_list: status 200 | 171190 | 0 |
| booking_list: data[] con <= 2 reservas (sin overbooking) | 171190 | 0 |
| booking_list: la reserva confirmada aparece en el listado | 171190 | 0 |
| consistency: <= 2 reservas y sin habitación duplicada | 1 | 0 |
| consistency: toda habitación reservada figura available:false en Inventory | 1 | 0 |
| consistency: ninguna habitación reservable HELD sin reserva (D-05) | 1 | 0 |
