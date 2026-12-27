/**
 * Qué puede hacer cada rol del panel (funciones puras, con tests).
 *
 * El Coordinador atiende a los clientes, mueve los pedidos y organiza las
 * rutas. Sus permisos son una lista de lo PERMITIDO: una pantalla nueva queda
 * cerrada para él hasta que se agregue aquí. Precios, catálogo, cambios de
 * inventario, analíticas, visitas, empleados, usuarios y configuración son
 * solo del administrador, igual que eliminar o archivar clientes y rutas.
 */

export const ROLES = ["admin", "coordinador", "repartidor", "vendedor"] as const;
export type Rol = (typeof ROLES)[number];

export const NOMBRE_ROL: Record<string, string> = {
  admin: "Administrador",
  coordinador: "Coordinador",
  repartidor: "Repartidor",
  vendedor: "Vendedor",
};

/** Roles que trabajan en el panel (los demás tienen su propia app). */
export function esOperacion(rol: string | undefined): boolean {
  return rol === "admin" || rol === "coordinador";
}

const PAGINAS_COORDINADOR: RegExp[] = [
  /^\/chats(\/[^/]+)?$/,
  /^\/pedidos(\/[^/]+)?$/,
  /^\/preparacion$/,
  /^\/rutas(\/[^/]+)?$/,
  /^\/repartidores$/,
  /^\/clientes(\/[^/]+)?$/,
  /^\/contactos-pendientes$/,
  /^\/pqrs(\/[^/]+)?$/,
  // Inventario solo para consultar existencias y su historial
  /^\/inventarios$/,
  /^\/inventarios\/producto-terminado(\/[^/]+)?$/,
];

export function puedeVerPagina(rol: string | undefined, pathname: string): boolean {
  if (rol === "admin") return true;
  if (rol !== "coordinador") return false;
  const ruta = pathname.length > 1 ? pathname.replace(/\/$/, "") : pathname;
  return PAGINAS_COORDINADOR.some((patron) => patron.test(ruta));
}
