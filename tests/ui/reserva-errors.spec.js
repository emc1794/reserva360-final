"use strict";
/**
 * UI-06..UI-08: negativos con valor SOLO de UI (cómo la pantalla comunica errores reales de los
 * servicios). Los códigos/cuerpos HTTP ya se afirman en tests/integration y tests/contract; aquí
 * solo se verifica lo que ve el usuario.
 */
const { test, expect, http } = require("./fixtures");

test.describe("Reserva360 UI – errores de servicio visibles", () => {
  test("UI-06 la habitación se agota entre la carga y el envío: se muestra el error de la API", async ({ reservaPage, stack, bookingPosts }) => {
    await expect(reservaPage.roomOption("R101")).toHaveCount(1);

    // Otro cliente reserva R101 por la API después de que la pantalla cargó (setup vía API real).
    const other = await http(`${stack.booking.url}/bookings`, { method: "POST", json: { customerName: "Otro Cliente", roomId: "R101", nights: 1 } });
    expect(other.status).toBe(201);

    await reservaPage.book({ customerName: "QA Tester", roomId: "R101", nights: 2 });

    await expect(reservaPage.message).toHaveText("La habitación no está disponible");
    expect(bookingPosts).toHaveLength(1);
    // En error el formulario NO se reinicia: el usuario conserva lo escrito para corregir.
    await expect(reservaPage.customerName).toHaveValue("QA Tester");
  });

  test("UI-08 Inventory cae tras la carga: la reserva muestra 'No fue posible comunicarse con Inventario'", async ({ reservaPage, stack }) => {
    await expect(reservaPage.systemStatus).toHaveText("Servicios operativos");
    await stack.inventory.stop();

    await reservaPage.book({ customerName: "QA Tester", roomId: "R102", nights: 2 });

    await expect(reservaPage.message).toHaveText("No fue posible comunicarse con Inventario");
    await expect(reservaPage.bookingList).toHaveText("Todavía no hay reservas.");
  });
});

test.describe("Reserva360 UI – Inventory no disponible al cargar", () => {
  test.use({ stackOptions: { withInventory: false } });

  test("UI-07 sin Inventory la pantalla indica 'Servicio no disponible' y no ofrece habitaciones", async ({ reservaPage }) => {
    await expect(reservaPage.systemStatus).toHaveText("Servicio no disponible");
    await expect(reservaPage.message).toHaveText("Servicio temporalmente no disponible");
    await expect(reservaPage.roomCards).toHaveCount(0);
    await expect(reservaPage.roomOptions()).toHaveText(["Selecciona una habitación"]);
  });
});
