import { normalizarNit } from "./validaciones-tienda";

/**
 * Reglas de la contraseña de la tienda (funciones puras, con tests).
 * Mientras el cliente no la cambie, su contraseña es su mismo NIT o documento.
 */

export const LARGO_MINIMO_CLAVE = 6;
export const LARGO_MAXIMO_CLAVE = 72; // límite de bcrypt

/** ¿Lo escrito es la clave inicial (el NIT normalizado)? Tolera puntos, espacios y dígito de verificación. */
export function esClaveInicial(escrita: string, nit: string): boolean {
  return nit.length > 0 && normalizarNit(escrita) === nit;
}

/** Mensaje de error si la contraseña nueva no sirve; null si está bien. */
export function validarClaveNueva(nueva: string, confirmacion: string, nit: string | null): string | null {
  if (nueva.length < LARGO_MINIMO_CLAVE) return `La contraseña debe tener al menos ${LARGO_MINIMO_CLAVE} caracteres.`;
  if (nueva.length > LARGO_MAXIMO_CLAVE) return `La contraseña no puede pasar de ${LARGO_MAXIMO_CLAVE} caracteres.`;
  if (nueva !== confirmacion) return "Las contraseñas no coinciden.";
  if (nit && esClaveInicial(nueva, nit)) return "Elige una contraseña distinta a tu NIT o documento.";
  return null;
}
