import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { calcularGanancia, htmlReporteGanancia } from "../gananciaLogic.js";

const prestamo = (id: string, estado: string, fecha_emision: string) =>
  ({ id, cliente_id: "c1", estado, fecha_emision, monto_capital: 1000, tasa_interes_porcentaje: 10 });
const pago = (prestamo_id: string, monto: number, fecha_pago: string) => ({ id: prestamo_id + fecha_pago, prestamo_id, monto, fecha_pago });

const datos = {
  clientes: [{ id: "c1", nombre_completo: "ana  <script>" }],
  prestamos: [prestamo("a", "activo", "2026-09-10"), prestamo("viejo", "activo", "2026-05-10"), prestamo("z", "liquidado", "2026-09-10")],
  amortizaciones: [pago("a", 100, "2026-10-10"), pago("a", 600, "2026-11-10"), pago("z", 1100, "2026-10-10")],
  ajustes: [],
  alquileres: [{ id: "q", cliente_id: "c1", estado: "activo", monto_mensual: 550 }],
  pagosAlquiler: [
    { alquiler_id: "q", monto: 550, fecha_pago: "2026-11-01" },
    { alquiler_id: "q", monto: 550, fecha_pago: "2025-12-31" },
  ],
};

describe("reporte de ganancia", () => {
  it("cuenta solo el interés (no el capital) y los alquileres del año", () => {
    const { cobros } = calcularGanancia(datos, "2026-12-12", 5);
    assert.deepEqual(
      cobros.map((c) => [c.fecha, c.pago, c.ganancia]),
      [["2026-10-10", 100, 100], ["2026-10-10", 1100, 100], ["2026-11-01", 550, 550], ["2026-11-10", 600, 100]]
    );
  });

  it("la foto de hoy excluye lo liquidado y separa lo estancado", () => {
    const { actual } = calcularGanancia(datos, "2026-12-12", 5);
    assert.deepEqual(actual, { prestado: 1500, interesMensual: 150, interesEstancado: 100, alquilerMensual: 550, contratos: 1 });
  });

  it("escapa los nombres y promedia sobre los meses transcurridos", () => {
    const html = htmlReporteGanancia(datos, "2026-12-12", 5);
    assert.ok(!html.includes("<script>"));
    assert.ok(html.includes("Ana &lt;script&gt;"));
    assert.ok(html.includes("÷ 12 meses"));
    assert.ok(html.includes("S/ 70.83")); // 850 / 12
  });
});
