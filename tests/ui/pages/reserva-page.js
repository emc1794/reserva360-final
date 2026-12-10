"use strict";
/**
 * Page Object ligero de la única pantalla de Reserva360 (public/index.html).
 * Solo centraliza locators accesibles (rol / label / texto) y la acción "reservar", que se
 * repite en varios escenarios. Las aserciones viven en los specs.
 * IDs (#system-status, #booking-list) solo donde la UI no expone rol ni nombre accesible.
 */
class ReservaPage {
  constructor(page) {
    this.page = page;
    this.heading = page.getByRole("heading", { name: "Habitaciones disponibles", level: 1 });
    // #system-status es un <div> sin rol: no hay alternativa accesible.
    this.systemStatus = page.locator("#system-status");
    this.roomCards = page.getByRole("article");
    this.customerName = page.getByLabel("Nombre del huésped");
    this.roomSelect = page.getByLabel("Habitación");
    this.nights = page.getByLabel("Noches");
    this.submit = page.getByRole("button", { name: "Confirmar reserva" });
    // #message tiene role="status".
    this.message = page.getByRole("status");
    // #booking-list es un <div> sin rol: no hay alternativa accesible.
    this.bookingList = page.locator("#booking-list");
  }

  async goto(url) {
    await this.page.goto(url);
    // Estado observable de fin de init(): health + rooms + bookings resueltos (OK o error).
    await this.page.getByText(/^(Servicios operativos|Servicio no disponible)$/).waitFor();
  }

  /**
   * Tarjeta de habitación identificada por su línea visible "R101 · Suite · Capacidad 2".
   * (No se usa hasText sobre el article completo: su textContent concatena "Suite AndinaR101…".)
   */
  roomCard(roomId) {
    return this.roomCards.filter({ has: this.page.getByText(new RegExp(`^${roomId} · `)) });
  }

  /** Píldora de disponibilidad de una tarjeta (texto exacto para no confundir "Disponible" con "No disponible"). */
  availability(roomId, text) {
    return this.roomCard(roomId).getByText(text, { exact: true });
  }

  roomOptions() {
    return this.roomSelect.getByRole("option");
  }

  roomOption(roomId) {
    return this.roomSelect.getByRole("option", { name: new RegExp(`^${roomId} `) });
  }

  async fillForm({ customerName, roomId, nights }) {
    if (customerName !== undefined) await this.customerName.fill(customerName);
    if (roomId !== undefined) await this.roomSelect.selectOption(roomId);
    if (nights !== undefined) await this.nights.fill(String(nights));
  }

  async book(data) {
    await this.fillForm(data);
    await this.submit.click();
  }
}

module.exports = { ReservaPage };
