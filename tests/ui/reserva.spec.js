"use strict";
/**
 * UI-01..UI-05 (test-strategy §5.4): recorridos críticos J-01..J-04 desde el navegador contra
 * gateway + Booking + Inventory reales. Cada test recibe una pila nueva (fixture `stack`).
 * Bloqueantes: no llevan marca de known defect.
 */
const { test, expect } = require("./fixtures");

const SUCCESS = /^Reserva B\d{4} confirmada correctamente\.$/;

test.describe("Reserva360 UI – flujos críticos", () => {
  test("UI-01 la pantalla carga, muestra 3 habitaciones y 'Servicios operativos'", async ({ reservaPage }) => {
    await expect(reservaPage.heading).toBeVisible();
    await expect(reservaPage.systemStatus).toHaveText("Servicios operativos");
    await expect(reservaPage.roomCards).toHaveCount(3);
    for (const [id, name] of [["R101", "Suite Andina"], ["R102", "Habitación Ejecutiva"], ["R103", "Habitación Familiar"]]) {
      await expect(reservaPage.roomCard(id).getByRole("heading", { name, level: 3 })).toBeVisible();
    }
    await expect(reservaPage.availability("R101", "Disponible")).toBeVisible();
    await expect(reservaPage.availability("R102", "Disponible")).toBeVisible();
    await expect(reservaPage.bookingList).toHaveText("Todavía no hay reservas.");
  });

  test("UI-02 R103 aparece 'No disponible' y no es opción del select 'Habitación'", async ({ reservaPage }) => {
    await expect(reservaPage.availability("R103", "No disponible")).toBeVisible();
    await expect(reservaPage.availability("R103", "Disponible")).toHaveCount(0);
    // Placeholder + solo las disponibles, en el orden del inventario.
    await expect(reservaPage.roomOptions()).toHaveText([
      "Selecciona una habitación",
      "R101 – Suite Andina",
      "R102 – Habitación Ejecutiva"
    ]);
    await expect(reservaPage.roomOption("R103")).toHaveCount(0);
  });

  test("UI-03 una reserva válida muestra 'Reserva Bxxxx confirmada correctamente.'", async ({ reservaPage, bookingPosts }) => {
    await reservaPage.book({ customerName: "QA Tester", roomId: "R101", nights: 3 });

    await expect(reservaPage.message).toHaveText(SUCCESS);
    expect(bookingPosts).toHaveLength(1);
    expect(bookingPosts[0].postDataJSON()).toEqual({ customerName: "QA Tester", roomId: "R101", nights: 3 });
    // El formulario se reinicia (noches vuelve a 2) para la siguiente reserva.
    await expect(reservaPage.customerName).toHaveValue("");
    await expect(reservaPage.roomSelect).toHaveValue("");
    await expect(reservaPage.nights).toHaveValue("2");
  });

  test("UI-05 tras reservar, la habitación queda 'No disponible', sale del select y aparece en 'Reservas registradas'", async ({ reservaPage }) => {
    await expect(reservaPage.availability("R102", "Disponible")).toBeVisible();
    await expect(reservaPage.roomOption("R102")).toHaveCount(1);

    await reservaPage.book({ customerName: "QA Tester", roomId: "R102", nights: 4 });
    await expect(reservaPage.message).toHaveText(SUCCESS);
    const bookingId = (await reservaPage.message.textContent()).match(/B\d{4}/)[0];

    await expect(reservaPage.availability("R102", "No disponible")).toBeVisible();
    await expect(reservaPage.roomOption("R102")).toHaveCount(0);
    await expect(reservaPage.roomOption("R101")).toHaveCount(1); // la otra sigue disponible
    await expect(reservaPage.bookingList.getByText(`${bookingId} · QA Tester · R102 · 4 noches · CONFIRMED`, { exact: true })).toBeVisible();
  });
});

/**
 * UI-04 – validación nativa HTML5 (D-10). No se compara el texto del navegador (depende del
 * locale); se comprueba el flag de ValidityState, que validationMessage no esté vacío, que el
 * navegador lleva el foco al campo inválido y que NO sale ningún POST /api/bookings/bookings.
 * Control positivo: al corregir el campo, sale exactamente 1 POST; como los eventos de request
 * llegan en orden, eso prueba que el intento inválido no envió nada.
 */
const VALID = { customerName: "QA Tester", roomId: "R101", nights: 2 };
const INVALID_CASES = [
  { id: "nombre vacío", field: "customerName", data: { ...VALID, customerName: "" }, flag: "valueMissing" },
  { id: "nombre de 1 carácter (minlength=2)", field: "customerName", data: { ...VALID, customerName: "Q" }, flag: "tooShort" },
  { id: "sin habitación", field: "roomSelect", data: { ...VALID, roomId: "" }, flag: "valueMissing" },
  { id: "0 noches (min=1)", field: "nights", data: { ...VALID, nights: 0 }, flag: "rangeUnderflow" },
  { id: "31 noches (max=30)", field: "nights", data: { ...VALID, nights: 31 }, flag: "rangeOverflow" }
];

test.describe("UI-04 formulario incompleto o inválido: validación nativa y sin envío", () => {
  for (const c of INVALID_CASES) {
    test(`UI-04 ${c.id}`, async ({ reservaPage, bookingPosts, page }) => {
      await reservaPage.book(c.data);

      const field = reservaPage[c.field];
      await expect(field).toBeFocused();
      const validity = await field.evaluate(el => ({
        valid: el.validity.valid,
        valueMissing: el.validity.valueMissing,
        tooShort: el.validity.tooShort,
        rangeUnderflow: el.validity.rangeUnderflow,
        rangeOverflow: el.validity.rangeOverflow,
        message: el.validationMessage,
        formValid: el.form.checkValidity()
      }));
      expect(validity.valid).toBe(false);
      expect(validity[c.flag]).toBe(true);
      expect(validity.message.trim()).not.toBe("");
      expect(validity.formValid).toBe(false);
      // El handler de submit no se ejecutó: no hay "Procesando reserva…" ni petición.
      await expect(reservaPage.message).toHaveText("");
      expect(bookingPosts).toHaveLength(0);

      // Control positivo: corregir el campo y enviar.
      const response = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/bookings/bookings");
      await reservaPage.book(VALID);
      expect((await response).status()).toBe(201);
      await expect(reservaPage.message).toHaveText(SUCCESS);
      expect(bookingPosts).toHaveLength(1);
    });
  }
});
