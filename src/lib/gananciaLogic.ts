/**
 * Reporte de ganancia neta del año (intereses + alquileres cobrados) como página imprimible.
 * No calcula deudas por su cuenta: reparte cada pago con lo que ya dice el motor de préstamos.
 */
import { buildPaymentSchedule, round2, toNumber } from "./loanLogic.js";
import { proximoCobroPrestamo } from "./proximoCobro.js";

export interface DatosGanancia {
  clientes: any[];
  prestamos: any[];
  amortizaciones: any[];
  ajustes: any[];
  alquileres: any[];
  pagosAlquiler: any[];
}

interface Cobro {
  fecha: string;
  clienteId: string;
  alquiler: boolean;
  pago: number;
  ganancia: number;
}

const URL_APP = "https://prestafacilito.vercel.app/";
const MESES = "Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(" ");

const sumar = (cobros: Cobro[]) => round2(cobros.reduce((s, c) => s + c.ganancia, 0));

/** Cobros del 1 de enero a `hoy` y la foto de la cartera a hoy. */
export function calcularGanancia(d: DatosGanancia, hoy: string, cuotasEstancado: number) {
  const desde = `${hoy.slice(0, 4)}-01-01`;
  const referenceDate = new Date(`${hoy}T12:00:00`);
  const cobros: Cobro[] = [];
  const actual = { prestado: 0, interesMensual: 0, interesEstancado: 0, alquilerMensual: 0, contratos: 0 };

  const agregar = (fechaPago: string, clienteId: string, alquiler: boolean, pago: number, ganancia: number) => {
    const fecha = String(fechaPago).slice(0, 10);
    if (fecha >= desde && fecha <= hoy) cobros.push({ fecha, clienteId, alquiler, pago, ganancia });
  };

  for (const p of d.prestamos) {
    const deuda = buildPaymentSchedule(
      p,
      d.amortizaciones.filter((a) => a.prestamo_id === p.id),
      { ajustes: d.ajustes.filter((a) => a.prestamo_id === p.id), referenceDate }
    );

    for (const cuota of deuda.cuotas) {
      // Lo que la cuota cobró de interés (del mes y atrasado) se asigna a sus pagos en orden
      let interes = round2((cuota.interesPagado || 0) + (cuota.interesAtrasadoPagado || 0));
      for (const g of cuota.pagosRecibidos) {
        const parte = Math.min(g.monto, interes);
        interes = round2(interes - parte);
        if (parte > 0) agregar(g.fecha, p.cliente_id, false, g.monto, parte);
      }
    }

    if (p.estado === "pagado" || p.estado === "liquidado") continue;
    const capital = deuda.resumen.capitalPendiente;
    const prox = proximoCobroPrestamo(deuda, p.fecha_emision, hoy);
    const interesMes = prox.cuota?.congelada ? 0 : round2((capital * toNumber(p.tasa_interes_porcentaje)) / 100);
    actual.prestado = round2(actual.prestado + capital);
    actual.interesMensual = round2(actual.interesMensual + interesMes);
    if (prox.cuotasAtrasadas >= cuotasEstancado) actual.interesEstancado = round2(actual.interesEstancado + interesMes);
  }

  for (const q of d.alquileres) {
    if (q.estado !== "activo") continue;
    actual.alquilerMensual = round2(actual.alquilerMensual + toNumber(q.monto_mensual));
    actual.contratos++;
  }

  const clienteDeAlquiler = new Map(d.alquileres.map((q) => [q.id, q.cliente_id]));
  for (const g of d.pagosAlquiler) {
    agregar(g.fecha_pago, clienteDeAlquiler.get(g.alquiler_id), true, toNumber(g.monto), toNumber(g.monto));
  }

  cobros.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { cobros, actual };
}

// Siempre 2 decimales (columnas alineadas) y sin salto entre "S/" y el número
const soles = (n: number) =>
  "S/ " + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Los nombres los escribe el usuario: se escapan antes de entrar al HTML
const escapar = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const nombrePropio = (s: string) =>
  s.trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|[\s"-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

const tabla = (cabecera: string[], filas: string[][], pies: string[][] = []) => {
  const fila = (celdas: string[], clase = "") => `<tr${clase}>${celdas.map((c) => `<td>${c}</td>`).join("")}</tr>`;
  return `<table><thead><tr>${cabecera.map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${filas
    .map((f) => fila(f))
    .join("")}${pies.map((f, i) => fila(f, i === 0 ? " class=t" : "")).join("")}</tbody></table>`;
};

const ESTILO = `
  @page{size:A4;margin:18mm 18mm 16mm}body{font:10.5pt/1.45 Inter,"Noto Sans",system-ui,sans-serif;color:#1a1a1a;margin:0}
  h1{font-size:12pt;margin:0;font-weight:600}.g{color:#777;font-size:9pt}
  .big{font-size:40pt;font-weight:700;color:#0a7d55;margin:22px 0 0;line-height:1.1;white-space:nowrap}
  .dos{display:flex;flex-wrap:wrap;gap:10px 40px;margin:18px 0}.dos b{display:block;font-size:15pt}
  .hoy{background:#f4f4f5;border-radius:8px;padding:10px 14px;margin:0 0 20px}.hoy .dos{margin:8px 0}.hoy p{margin:0}
  h2{font-size:10pt;margin:26px 0 6px;text-transform:uppercase;letter-spacing:.08em;color:#555;break-after:avoid}
  table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
  th{text-align:right;font-weight:500;color:#777;font-size:9pt;border-bottom:1px solid #999;padding:4px 0}
  td{text-align:right;padding:4px 0;border-bottom:1px solid #eee}th:first-child,td:first-child,.d th:nth-child(-n+3),.d td:nth-child(-n+3){text-align:left}
  tr{break-inside:avoid}tr.t td{font-weight:700;border-top:1px solid #999;border-bottom:0}
  .p{break-before:page}.d{font-size:9pt}.d td{padding:2.5px 6px 2.5px 0}.d td:last-child{padding-right:0}
  .barra{display:flex;justify-content:space-between;align-items:center;margin-bottom:20px}
  .barra a{color:#4f46e5;font-weight:600;text-decoration:none}
  .barra button{background:#059669;color:#fff;border:0;border-radius:10px;padding:10px 16px;font:600 14px system-ui,sans-serif;cursor:pointer}
  @media screen{body{max-width:760px;margin:0 auto;padding:16px}.big{font-size:clamp(28px,11vw,53px)}}
  @media print{.barra{display:none}.hoy{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;

export function htmlReporteGanancia(d: DatosGanancia, hoy: string, cuotasEstancado: number): string {
  const { cobros, actual } = calcularGanancia(d, hoy, cuotasEstancado);
  const [anio, mes, dia] = hoy.split("-").map(Number);
  const nombreMes = MESES[mes - 1].toLowerCase();
  const nombres = new Map(d.clientes.map((c) => [c.id, c.nombre_completo]));
  const quien = (id: string) => escapar(nombrePropio(nombres.get(id) || "Sin nombre"));

  const prestamos = cobros.filter((c) => !c.alquiler);
  const alquileres = cobros.filter((c) => c.alquiler);
  const interes = sumar(prestamos);
  const rentas = sumar(alquileres);
  const total = round2(interes + rentas);
  const promedio = (n: number) => soles(round2(n / mes));

  const filasMes = MESES.slice(0, mes).map((nombre, i) => {
    const delMes = (lista: Cobro[]) => sumar(lista.filter((c) => Number(c.fecha.slice(5, 7)) === i + 1));
    const a = delMes(prestamos);
    const b = delMes(alquileres);
    return [i === mes - 1 ? `${nombre} (al día ${dia})` : nombre, soles(a), soles(b), soles(round2(a + b))];
  });

  const porCliente = (lista: Cobro[]) =>
    [...new Set(lista.map((c) => c.clienteId))]
      .map((id) => ({ id, monto: sumar(lista.filter((c) => c.clienteId === id)) }))
      .sort((a, b) => b.monto - a.monto)
      .map((x) => [quien(x.id), soles(x.monto)]);

  return `<!doctype html><html lang=es><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Ganancia neta ${anio}</title><style>${ESTILO}</style>
  <div class=barra><a href="/">← Volver a la app</a><button type=button onclick="print()">Guardar como PDF</button></div>
  <h1>Ganancia neta ${anio}</h1><div class=g>1 de enero al ${dia} de ${nombreMes} de ${anio}</div>
  <div class=big>${soles(total)}</div><div class=g>Dinero ganado y ya cobrado</div>
  <div class=dos><div><span class=g>Intereses de préstamos</span><b>${soles(interes)}</b></div><div><span class=g>Alquileres</span><b>${soles(rentas)}</b></div><div><span class=g>Promedio mensual</span><b>${promedio(total)}</b></div></div>
  <div class=hoy><b>Cómo estamos hoy (${dia} de ${nombreMes})</b>
  <div class=dos><div><span class=g>Prestado ahora</span><b>${soles(actual.prestado)}</b></div><div><span class=g>Interés por mes</span><b>${soles(actual.interesMensual)}</b></div><div><span class=g>Alquiler por mes (${actual.contratos} contrato${actual.contratos === 1 ? "" : "s"})</span><b>${soles(actual.alquilerMensual)}</b></div></div>
  <p class=g>Es lo que entraría cada mes si todos pagan; no es el promedio del año.${actual.interesEstancado > 0 ? ` Del interés, ${soles(actual.interesEstancado)} son de préstamos con ${cuotasEstancado} o más cuotas atrasadas.` : ""}</p></div>
  ${tabla(["Mes", "Intereses", "Alquileres", "Ganancia"], filasMes, [
    ["Total", soles(interes), soles(rentas), soles(total)],
    ["Promedio mensual", promedio(interes), promedio(rentas), promedio(total)],
  ])}
  <p class=g>Ganancia neta = intereses cobrados + alquileres cobrados. El capital que devuelven no es ganancia y no está incluido. No se restan gastos.</p>
  <p class=g>Promedio mensual = total ÷ ${mes} ${mes === 1 ? "mes" : "meses"} (${nombreMes} va solo hasta el día ${dia}).<br>Para ver el detalle en la app: <a href="${URL_APP}">prestafacilito.vercel.app</a></p>
  <div class=p></div><h1>De dónde salió</h1>
  <h2>Préstamos: intereses por cliente</h2>${tabla(["Cliente", "Ganancia"], porCliente(prestamos), [["Total", soles(interes)]])}
  <h2>Alquileres: por inquilino</h2>${tabla(["Inquilino", "Ganancia"], porCliente(alquileres), [["Total", soles(rentas)]])}
  <div class=p></div><h1>Cada cobro de ${anio}</h1><div class=g>"Pagó" es lo que entregó; "Ganancia" es la parte que no es devolución de capital.</div>
  <div class=d>${tabla(
    ["Fecha", "Cliente / inquilino", "Tipo", "Pagó", "Ganancia"],
    cobros.map((c) => [
      `${c.fecha.slice(8)}/${c.fecha.slice(5, 7)}`,
      quien(c.clienteId),
      c.alquiler ? "Alquiler" : "Interés",
      soles(c.pago),
      soles(c.ganancia),
    ]),
    [["", "Total", "", "", soles(total)]]
  )}</div>`;
}
