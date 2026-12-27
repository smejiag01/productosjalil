import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { del, put } from "@vercel/blob";
import sharp from "sharp";
import { prisma } from "@/lib/prisma";
import { authOptions } from "@/lib/auth";
import { esOperacion } from "@/lib/permisos";

const MAX_BYTES = 4 * 1024 * 1024; // la plataforma limita el cuerpo de la petición a 4,5 MB
const TIPOS = ["image/jpeg", "image/png", "image/webp"];

/**
 * Guarda la foto de la entrega de un pedido ya entregado. Puede subirla el
 * repartidor de esa ruta, el coordinador o el administrador. Reemplaza la anterior.
 */
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const falla = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) return falla("No autenticado", 401);
    const rol = session.user.rol;
    if (!esOperacion(rol) && rol !== "repartidor") return falla("No autorizado", 403);

    const pedido = await prisma.pedidos.findUnique({ where: { id: params.id }, include: { ruta: true } });
    if (!pedido) return falla("Pedido no encontrado", 404);
    if (rol === "repartidor" && pedido.ruta?.repartidor_id !== session.user.id) return falla("No tienes acceso a este pedido", 403);
    if (pedido.estado !== "entregado") return falla("La foto solo se puede guardar en un pedido entregado.", 409);

    const archivo = (await request.formData().catch(() => null))?.get("foto");
    if (!(archivo instanceof File)) return falla("No se envió ninguna foto.");
    if (!TIPOS.includes(archivo.type)) return falla("Formato no soportado. Usa JPG, PNG o WebP.");
    if (archivo.size > MAX_BYTES) return falla("La foto pesa demasiado (máximo 4 MB).");

    const imagen = await sharp(Buffer.from(await archivo.arrayBuffer()))
      .rotate() // respeta la orientación con la que se tomó
      .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();

    const blob = await put(`entregas/${params.id}-${Date.now()}.jpg`, imagen, {
      access: "public",
      contentType: "image/jpeg",
      addRandomSuffix: true,
    });

    await prisma.pedidos.update({ where: { id: params.id }, data: { foto_entrega_url: blob.url } });
    if (pedido.foto_entrega_url) await del(pedido.foto_entrega_url).catch(() => undefined);

    return NextResponse.json({ success: true, data: { foto_entrega_url: blob.url } });
  } catch (error) {
    console.error("Error al guardar la foto de entrega:", error);
    return falla("No se pudo procesar la foto.", 500);
  }
}
