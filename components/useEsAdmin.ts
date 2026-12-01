"use client";

import { useSession } from "next-auth/react";

/** Para ocultar botones; el permiso de verdad lo valida cada endpoint. */
export function useEsAdmin(): boolean {
  const { data } = useSession();
  return data?.user?.rol === "admin";
}
