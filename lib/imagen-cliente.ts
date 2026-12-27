/**
 * Reduce una foto del celular (suele pesar 3-10 MB) antes de subirla: lado
 * mayor de 1400 px y JPEG de calidad 0,8, normalmente por debajo de 500 KB.
 * Solo se usa en el navegador. Si algo falla devuelve la foto original.
 */
export async function comprimirFoto(archivo: File, ladoMax = 1400, calidad = 0.8): Promise<File> {
  try {
    const bitmap = await createImageBitmap(archivo, { imageOrientation: "from-image" });
    const escala = Math.min(1, ladoMax / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", calidad));
    if (!blob) return archivo;
    return new File([blob], "entrega.jpg", { type: "image/jpeg" });
  } catch {
    return archivo;
  }
}
