import { prisma } from "./prisma";
import { addDias, hoyStr, toDbDate } from "./analiticas/periodos";
import { ESTADOS, type EstadoPedido } from "./pedidos";
import {
  estadoRuta,
  ordenarAlertas,
  porcentaje,
  PRIORIDAD_RUTA,
  resumirCobro,
  rutaSaleEseDia,
  variacion,
  type Alerta,
  type Cobro,
  type EstadoRuta,
  type Variacion,
} from "./gerencia";

const ORDEN_ESTADOS: EstadoPedido[] = ["pendiente", "en_proceso", "confirmado", "en_reparto", "entregado", "devuelto", "cancelado"];

export interface RutaResumen {
  id: string;
  nombre: string;
  repartidor: string | null;
  estado: EstadoRuta;
  total: number;
  porConfirmar: number;
  confirmados: number;
  enReparto: number;
  entregados: number;
  devueltos: number;
  monto: number;
  avance: number;
  ultimaEntregaAt: string | null;
}

export interface ResumenGerencia {
  fecha: string;
  hoy: string;
  generadoAt: string;
  kpis: {
    ventas: number;
    pedidos: number;
    ticket: number;
    entregados: number;
    devueltos: number;
    pctEntregado: number;
    variacionVentas: Variacion;
    variacionPedidos: Variacion;
    cobro: Cobro;
  };
  embudo: { estado: EstadoPedido; etiqueta: string; cantidad: number; monto: number }[];
  rutas: RutaResumen[];
  alertas: Alerta[];
  campo: {
    repartidores: { id: string | null; nombre: string; rutas: string[]; total: number; entregados: number; devueltos: number; pendientes: number; avance: number }[];
    vendedores: { id: string; nombre: string; estado: "sin_iniciar" | "en_jornada" | "finalizada"; ciudad: string | null; inicioAt: string | null; finAt: string | null; visitas: number }[];
  };
}

/** Todo lo que necesita el centro de operaciones para una fecha de entrega. */
export async function obtenerResumenGerencia(fecha: string): Promise<ResumenGerencia> {
  const hoy = hoyStr();
  const dbFecha = toDbDate(fecha);
  const dbSemanaAntes = toDbDate(addDias(fecha, -7));

  const [pedidos, anterior, rutasActivas, vendedores, jornadas, atrasados, stockBajo, chatsPorResponder, pqrs, porContactar, clientesSinRuta] =
    await Promise.all([
      prisma.pedidos.findMany({
        where: { fecha_pedido: dbFecha },
        select: {
          estado: true,
          total: true,
          forma_pago: true,
          ruta_id: true,
          entregado_at: true,
          ruta: { select: { nombre: true, repartidor: { select: { id: true, nombre: true } } } },
        },
      }),
      prisma.pedidos.aggregate({
        where: { fecha_pedido: dbSemanaAntes, estado: { not: "cancelado" } },
        _sum: { total: true },
        _count: { id: true },
      }),
      prisma.rutas.findMany({
        where: { activa: true },
        select: { id: true, nombre: true, dias_semana: true, frecuencia: true, fecha_base: true, repartidor: { select: { id: true, nombre: true } } },
      }),
      prisma.usuarios.findMany({ where: { rol: "vendedor", activo: true }, select: { id: true, nombre: true }, orderBy: { nombre: "asc" } }),
      prisma.jornadas_visita.findMany({
        where: { fecha: dbFecha },
        select: { vendedor_id: true, ciudad: true, inicio_at: true, fin_at: true, _count: { select: { visitas: true } } },
      }),
      prisma.pedidos.count({
        where: { fecha_pedido: { lt: toDbDate(hoy) }, estado: { in: ["pendiente", "en_proceso", "confirmado", "en_reparto"] } },
      }),
      prisma.$queryRaw<{ n: number }[]>`
        SELECT COUNT(*)::int AS n FROM inventario_items
        WHERE activo = true AND tipo::text = 'producto_terminado' AND stock_actual <= stock_minimo`,
      prisma.chats_wpp.count({ where: { en_atencion: true, atendido_por: null } }),
      prisma.pqr.count({ where: { estado: { in: ["pendiente", "en_revision"] } } }),
      prisma.contactos_pendientes.count({ where: { atendido: false } }),
      prisma.clientes.count({ where: { activo: true, ruta_id: null } }),
    ]);

  // --- Indicadores (los cancelados no cuentan como venta) ---
  const activos = pedidos.filter((p) => p.estado !== "cancelado");
  const ventas = activos.reduce((s, p) => s + Number(p.total), 0);
  const entregadosLista = activos.filter((p) => p.estado === "entregado");
  const devueltos = activos.filter((p) => p.estado === "devuelto").length;

  const embudo = ORDEN_ESTADOS.map((estado) => {
    const l = pedidos.filter((p) => p.estado === estado);
    return { estado, etiqueta: ESTADOS[estado].label, cantidad: l.length, monto: l.reduce((s, p) => s + Number(p.total), 0) };
  });

  // --- Rutas del día ---
  const porRuta = new Map<string, typeof activos>();
  for (const p of activos) {
    const k = p.ruta_id ?? "sin-ruta";
    porRuta.set(k, [...(porRuta.get(k) ?? []), p]);
  }
  const rutas: RutaResumen[] = [];
  const armar = (id: string, nombre: string, repartidor: string | null, lista: typeof activos) => {
    const cuenta = (e: EstadoPedido[]) => lista.filter((p) => e.includes(p.estado as EstadoPedido)).length;
    const c = {
      total: lista.length,
      porConfirmar: cuenta(["pendiente", "en_proceso"]),
      confirmados: cuenta(["confirmado"]),
      enReparto: cuenta(["en_reparto"]),
      entregados: cuenta(["entregado"]),
      devueltos: cuenta(["devuelto"]),
    };
    const ultima = lista.map((p) => p.entregado_at?.getTime() ?? 0).reduce((a, b) => Math.max(a, b), 0);
    rutas.push({
      id, nombre, repartidor, estado: estadoRuta(c), ...c,
      monto: lista.reduce((s, p) => s + Number(p.total), 0),
      avance: porcentaje(c.entregados + c.devueltos, c.total),
      ultimaEntregaAt: ultima ? new Date(ultima).toISOString() : null,
    });
  };
  for (const r of rutasActivas) {
    const lista = porRuta.get(r.id) ?? [];
    // Rutas con pedidos, y las que salen ese día aunque nadie haya pedido
    if (lista.length > 0 || rutaSaleEseDia({ ...r, dias_semana: r.dias_semana ?? [] }, fecha)) armar(r.id, r.nombre, r.repartidor?.nombre ?? null, lista);
    porRuta.delete(r.id);
  }
  // Pedidos de rutas ya inactivas o sin ruta
  for (const [k, lista] of porRuta) armar(k, lista[0]?.ruta?.nombre ?? "Sin ruta", lista[0]?.ruta?.repartidor?.nombre ?? null, lista);
  rutas.sort((a, b) => PRIORIDAD_RUTA[a.estado] - PRIORIDAD_RUTA[b.estado] || a.nombre.localeCompare(b.nombre, "es"));

  // --- Equipo en campo ---
  const repMapa = new Map<string, { id: string | null; nombre: string; rutas: string[]; total: number; entregados: number; devueltos: number }>();
  for (const r of rutas.filter((x) => x.total > 0)) {
    const dato = rutasActivas.find((x) => x.id === r.id)?.repartidor ?? null;
    const clave = dato?.id ?? "sin-repartidor";
    const x = repMapa.get(clave) ?? { id: dato?.id ?? null, nombre: dato?.nombre ?? "Sin repartidor asignado", rutas: [], total: 0, entregados: 0, devueltos: 0 };
    x.rutas.push(r.nombre);
    x.total += r.total;
    x.entregados += r.entregados;
    x.devueltos += r.devueltos;
    repMapa.set(clave, x);
  }
  const repartidores = [...repMapa.values()].map((x) => ({
    ...x,
    pendientes: x.total - x.entregados - x.devueltos,
    avance: porcentaje(x.entregados + x.devueltos, x.total),
  }));

  const jornadaDe = new Map(jornadas.map((j) => [j.vendedor_id, j]));
  const vendedoresDia = vendedores.map((v) => {
    const j = jornadaDe.get(v.id);
    return {
      id: v.id,
      nombre: v.nombre,
      estado: (!j ? "sin_iniciar" : j.fin_at ? "finalizada" : "en_jornada") as "sin_iniciar" | "en_jornada" | "finalizada",
      ciudad: j?.ciudad ?? null,
      inicioAt: j?.inicio_at.toISOString() ?? null,
      finAt: j?.fin_at?.toISOString() ?? null,
      visitas: j?._count.visitas ?? 0,
    };
  });

  // --- Alertas que piden acción ---
  const q = `?fecha=${fecha}`;
  const alertas = ordenarAlertas([
    { clave: "atrasados", titulo: "Pedidos atrasados", detalle: "De días anteriores, sin entregar ni devolver", cantidad: atrasados, tono: "danger", href: "/pedidos?vista=todos" },
    { clave: "devoluciones", titulo: "Devoluciones del día", detalle: "Revisa el motivo de cada una", cantidad: devueltos, tono: "danger", href: `/pedidos${q}` },
    { clave: "chats", titulo: "Chats por responder", detalle: "Clientes que piden una persona", cantidad: chatsPorResponder, tono: "danger", href: "/chats" },
    { clave: "por_confirmar", titulo: "Pedidos por confirmar", detalle: "Pendientes o en proceso de la fecha", cantidad: pedidos.filter((p) => p.estado === "pendiente" || p.estado === "en_proceso").length, tono: "warn", href: `/pedidos${q}` },
    { clave: "por_despachar", titulo: "Rutas por despachar", detalle: "Con pedidos confirmados que aún no salen", cantidad: rutas.filter((r) => r.estado === "sin_despachar").length, tono: "warn", href: `/pedidos${q}` },
    { clave: "sin_repartidor", titulo: "Rutas sin repartidor", detalle: "Nadie las ve en su app", cantidad: rutasActivas.filter((r) => !r.repartidor).length, tono: "warn", href: "/repartidores" },
    { clave: "stock", titulo: "Productos con stock bajo", detalle: "En o por debajo del mínimo", cantidad: stockBajo[0]?.n ?? 0, tono: "warn", href: "/inventarios" },
    { clave: "pqrs", titulo: "PQR abiertas", detalle: "Sin resolver", cantidad: pqrs, tono: "info", href: "/pqrs" },
    { clave: "por_contactar", titulo: "Por contactar", detalle: "Clientes nuevos esperando respuesta", cantidad: porContactar, tono: "info", href: "/contactos-pendientes" },
    { clave: "sin_ruta", titulo: "Clientes sin ruta", detalle: "No se les puede entregar", cantidad: clientesSinRuta, tono: "info", href: "/clientes" },
  ]);

  return {
    fecha,
    hoy,
    generadoAt: new Date().toISOString(),
    kpis: {
      ventas,
      pedidos: activos.length,
      ticket: activos.length ? Math.round(ventas / activos.length) : 0,
      entregados: entregadosLista.length,
      devueltos,
      pctEntregado: porcentaje(entregadosLista.length, activos.length),
      variacionVentas: variacion(ventas, Number(anterior._sum.total ?? 0)),
      variacionPedidos: variacion(activos.length, anterior._count.id),
      cobro: resumirCobro(entregadosLista.map((p) => ({ total: Number(p.total), forma_pago: p.forma_pago }))),
    },
    embudo,
    rutas,
    alertas,
    campo: { repartidores, vendedores: vendedoresDia },
  };
}
