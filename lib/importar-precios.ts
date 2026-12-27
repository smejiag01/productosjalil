/**
 * Importación de precios por cliente desde Excel (funciones puras, con tests).
 *
 * Formato: primera fila = encabezados. La primera columna identifica al cliente
 * (NIT, teléfono, código Mekano o nombre) y cada columna siguiente lleva el
 * nombre de un producto del catálogo; las celdas son el precio. Celda vacía =
 * no tocar. Nada se guarda aquí: solo se calcula qué cambiaría.
 */

export interface ClienteImportable {
  id: string;
  nombre: string;
  nit: string | null;
  telefono: string;
  codigo_mekano: string | null;
}
export interface ProductoImportable {
  id: string;
  nombre: string;
}

export interface CambioPrecio {
  cliente_id: string;
  cliente: string;
  producto_id: string;
  producto: string;
  anterior: number | null;
  nuevo: number;
}

export interface PlanImportacion {
  cambios: CambioPrecio[];
  iguales: number;
  clientesNoEncontrados: string[];
  clientesAmbiguos: string[];
  productosNoEncontrados: string[];
  celdasInvalidas: { fila: number; producto: string; valor: string }[];
  filasLeidas: number;
}

export function normalizarTexto(v: unknown): string {
  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const soloDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");

/** Precio escrito a la colombiana ("$33.390", "33.390,50", 33390) → número, o null si no es válido. */
export function parsearPrecio(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null;
  let t = String(v ?? "").replace(/[$\s]/g, "");
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d+$/.test(t)) t = t.replace(",", ".");
  else if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** Clientes que coinciden con lo escrito en la primera columna (por NIT, teléfono, código o nombre). */
export function buscarClientes(texto: string, clientes: ClienteImportable[]): ClienteImportable[] {
  const porCodigo = clientes.filter((c) => c.codigo_mekano && c.codigo_mekano.trim().toLowerCase() === texto.trim().toLowerCase());
  if (porCodigo.length) return porCodigo;
  const dig = soloDigitos(texto);
  if (dig.length >= 6) {
    const nitSinDv = (c: ClienteImportable) => soloDigitos(c.nit);
    const porNumero = clientes.filter(
      (c) => nitSinDv(c) === dig || nitSinDv(c) === dig.slice(0, -1) || soloDigitos(c.telefono).endsWith(dig.slice(-10))
    );
    if (porNumero.length) return porNumero;
  }
  const n = normalizarTexto(texto);
  if (!n) return [];
  return clientes.filter((c) => normalizarTexto(c.nombre) === n);
}

export function planificarImportacion(
  filas: unknown[][],
  clientes: ClienteImportable[],
  productos: ProductoImportable[],
  preciosActuales: Map<string, number>
): PlanImportacion {
  const plan: PlanImportacion = { cambios: [], iguales: 0, clientesNoEncontrados: [], clientesAmbiguos: [], productosNoEncontrados: [], celdasInvalidas: [], filasLeidas: 0 };
  if (filas.length < 2) return plan;

  const porNombre = new Map(productos.map((p) => [normalizarTexto(p.nombre), p]));
  const encabezados = filas[0];
  const columnas: { indice: number; producto: ProductoImportable }[] = [];
  for (let i = 1; i < encabezados.length; i++) {
    const nombre = String(encabezados[i] ?? "").trim();
    if (!nombre) continue;
    const producto = porNombre.get(normalizarTexto(nombre));
    if (producto) columnas.push({ indice: i, producto });
    else plan.productosNoEncontrados.push(nombre);
  }

  const vistos = new Set<string>();
  for (let r = 1; r < filas.length; r++) {
    const fila = filas[r];
    const identificador = String(fila?.[0] ?? "").trim();
    if (!identificador) continue;
    plan.filasLeidas++;

    const encontrados = buscarClientes(identificador, clientes);
    if (encontrados.length === 0) {
      plan.clientesNoEncontrados.push(identificador);
      continue;
    }
    if (encontrados.length > 1) {
      plan.clientesAmbiguos.push(identificador);
      continue;
    }
    const cliente = encontrados[0];

    for (const { indice, producto } of columnas) {
      const crudo = fila[indice];
      if (crudo === undefined || crudo === null || String(crudo).trim() === "") continue;
      const precio = parsearPrecio(crudo);
      if (precio === null) {
        plan.celdasInvalidas.push({ fila: r + 1, producto: producto.nombre, valor: String(crudo) });
        continue;
      }
      const clave = `${cliente.id}|${producto.id}`;
      if (vistos.has(clave)) continue; // si el cliente está repetido, vale la primera fila
      vistos.add(clave);
      const anterior = preciosActuales.get(clave) ?? null;
      if (anterior !== null && anterior === precio) plan.iguales++;
      else plan.cambios.push({ cliente_id: cliente.id, cliente: cliente.nombre, producto_id: producto.id, producto: producto.nombre, anterior, nuevo: precio });
    }
  }
  return plan;
}
