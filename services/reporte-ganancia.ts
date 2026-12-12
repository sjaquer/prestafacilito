import { supabase } from "../src/lib/supabase.js";
import { htmlReporteGanancia } from "../src/lib/gananciaLogic.js";
import { CUOTAS_ESTANCADO, hoyLima } from "./calendario-eventos.js";
import { todas } from "./consultas.js";

/** Página del reporte de ganancia del año. Falla si alguna tabla no se puede leer (nunca cifras a medias). */
export async function generarReporteGanancia(): Promise<string> {
  const leer = async (tabla: string) => {
    const { data, error } = await todas(() => supabase.from(tabla).select("*"));
    if (error) throw new Error(`No se pudo leer ${tabla}: ${error.message}`);
    return data;
  };
  const [clientes, prestamos, amortizaciones, ajustes, alquileres, pagosAlquiler] = await Promise.all(
    ["clientes", "prestamos", "amortizaciones", "ajustes_prestamo", "alquileres", "pagos_alquiler"].map(leer)
  );
  return htmlReporteGanancia(
    { clientes, prestamos, amortizaciones, ajustes, alquileres, pagosAlquiler },
    hoyLima(),
    CUOTAS_ESTANCADO
  );
}
