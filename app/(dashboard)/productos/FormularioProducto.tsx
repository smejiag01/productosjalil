"use client";

import { useState, FormEvent, useRef } from "react";
import { useRouter } from "next/navigation";
import { UNIDADES } from "@/lib/validaciones-producto";

import { ImageIcon } from "@/components/ui/icons";
import Spinner from "@/components/ui/Spinner";
import { buttonClass, inputClass, textareaClass } from "@/components/ui/clases";
interface DatosProducto {
  id?: string;
  nombre?: string;
  descripcion?: string | null;
  unidad?: string;
  precio_base?: number;
  activo?: boolean;
  imagen_url?: string | null;
  categoria_id?: string | null;
}

interface CategoriaOption {
  id: string;
  nombre: string;
  emoji: string | null;
}

interface Props {
  productoInicial?: DatosProducto;
  categorias?: CategoriaOption[];
}

export default function FormularioProducto({ productoInicial, categorias = [] }: Props) {
  const router = useRouter();
  const esEdicion = !!productoInicial?.id;
  const inputArchivoRef = useRef<HTMLInputElement>(null);

  const [nombre, setNombre] = useState(productoInicial?.nombre ?? "");
  const [descripcion, setDescripcion] = useState(
    productoInicial?.descripcion ?? ""
  );
  const [unidad, setUnidad] = useState(productoInicial?.unidad ?? "kg");
  const [precioBase, setPrecioBase] = useState(
    productoInicial?.precio_base?.toString() ?? ""
  );
  const [activo, setActivo] = useState(productoInicial?.activo ?? true);
  const [stockInicial, setStockInicial] = useState("");
  const [stockMinimo, setStockMinimo] = useState("");
  const [categoriaId, setCategoriaId] = useState(
    productoInicial?.categoria_id ?? ""
  );
  const [imagenUrl] = useState(
    productoInicial?.imagen_url ?? null
  );
  const [previewImagen, setPreviewImagen] = useState<string | null>(null);
  const [archivoImagen, setArchivoImagen] = useState<File | null>(null);

  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState("");
  const [cargando, setCargando] = useState(false);
  const [subiendoImagen, setSubiendoImagen] = useState(false);

  function handleImagenSeleccionada(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const tiposPermitidos = ["image/jpeg", "image/png", "image/webp"];
    if (!tiposPermitidos.includes(archivo.type)) {
      setErrores((prev) => ({
        ...prev,
        imagen: "Formato no soportado. Usa JPG, PNG o WebP",
      }));
      return;
    }

    setArchivoImagen(archivo);
    setErrores((prev) => {
      const nuevo = { ...prev };
      delete nuevo.imagen;
      return nuevo;
    });

    const reader = new FileReader();
    reader.onload = (ev) => setPreviewImagen(ev.target?.result as string);
    reader.readAsDataURL(archivo);
  }

  async function subirImagen(productoId: string): Promise<boolean> {
    if (!archivoImagen) return true;

    setSubiendoImagen(true);
    const formData = new FormData();
    formData.append("imagen", archivoImagen);

    try {
      const res = await fetch(`/api/productos/${productoId}/imagen`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!data.success) {
        setErrorGeneral(data.error || "Error al subir la imagen");
        return false;
      }
      return true;
    } catch {
      setErrorGeneral("Error de conexión al subir la imagen");
      return false;
    } finally {
      setSubiendoImagen(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrores({});
    setErrorGeneral("");
    setCargando(true);

    const precio = parseFloat(precioBase);
    if (isNaN(precio) || precio <= 0) {
      setErrores({ precio_base: "El precio debe ser mayor a 0" });
      setCargando(false);
      return;
    }

    const body = {
      nombre,
      descripcion: descripcion || null,
      unidad,
      precio_base: precio,
      activo,
      categoria_id: categoriaId || null,
      ...(!esEdicion && {
        stock_inicial: parseFloat(stockInicial) || 0,
        stock_minimo: parseFloat(stockMinimo) || 0,
      }),
    };

    try {
      const url = esEdicion
        ? `/api/productos/${productoInicial!.id}`
        : "/api/productos";
      const method = esEdicion ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!data.success) {
        if (data.errores) {
          const mapa: Record<string, string> = {};
          for (const err of data.errores) mapa[err.campo] = err.mensaje;
          setErrores(mapa);
        } else {
          setErrorGeneral(data.error || "Error al guardar");
        }
        setCargando(false);
        return;
      }

      const productoId = data.data.id;

      if (archivoImagen) {
        const ok = await subirImagen(productoId);
        if (!ok) {
          setCargando(false);
          return;
        }
      }

      router.push("/productos");
      router.refresh();
    } catch {
      setErrorGeneral("Error de conexión. Intenta de nuevo.");
      setCargando(false);
    }
  }

  const imagenMostrar = previewImagen ?? imagenUrl;

  return (
    <form onSubmit={handleSubmit} className="max-w-2xl space-y-6">
      {errorGeneral && (
        <div role="alert" className="p-3 bg-danger-soft border border-danger/30 rounded-control text-danger text-sm">
          {errorGeneral}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Columna izquierda: imagen */}
        <div>
          <label className="block text-sm font-medium text-ink-800 mb-2">
            Imagen del producto
          </label>
          <div
            onClick={() => inputArchivoRef.current?.click()}
            className="aspect-square bg-ink-50 border-2 border-dashed border-ink-200 rounded-card overflow-hidden cursor-pointer hover:border-brand/50 transition-colors flex items-center justify-center"
          >
            {imagenMostrar ? (
              <img
                src={imagenMostrar}
                alt="Preview"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-center text-ink-500 p-4">
                <ImageIcon aria-hidden="true" className="w-12 h-12 mx-auto mb-2" />
                <p className="text-sm">Clic para seleccionar imagen</p>
                <p className="text-xs mt-1">JPG, PNG o WebP</p>
              </div>
            )}
          </div>
          <input
            ref={inputArchivoRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImagenSeleccionada}
            className="hidden"
          />
          {errores.imagen && (
            <p className="text-danger text-xs mt-1">{errores.imagen}</p>
          )}
          {previewImagen && (
            <p className="text-xs text-ok mt-1">
              Imagen seleccionada — se subirá al guardar
            </p>
          )}
        </div>

        {/* Columna derecha: campos */}
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-ink-800 mb-1.5">
              Nombre <span className="text-danger">*</span>
            </label>
            <input
              type="text"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required
              className={inputClass()}
              placeholder="Nombre del producto"
            />
            {errores.nombre && (
              <p className="text-danger text-xs mt-1">{errores.nombre}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-ink-800 mb-1.5">
              Descripción
            </label>
            <textarea
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              rows={2}
              className={textareaClass({ className: "resize-none" })}
              placeholder="Descripción opcional"
            />
          </div>

          {categorias.length > 0 && (
            <div>
              <label className="block text-sm font-medium text-ink-800 mb-1.5">
                Categoría
              </label>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className={inputClass()}
              >
                <option value="">Sin categoría</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji ? `${c.emoji} ` : ""}{c.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-ink-800 mb-1.5">
                Unidad <span className="text-danger">*</span>
              </label>
              <select
                value={unidad}
                onChange={(e) => setUnidad(e.target.value)}
                className={inputClass()}
              >
                {UNIDADES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-ink-800 mb-1.5">
                Precio base (COP) <span className="text-danger">*</span>
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-500 text-sm">
                  $
                </span>
                <input
                  type="number"
                  value={precioBase}
                  onChange={(e) => setPrecioBase(e.target.value)}
                  required
                  min="1"
                  className="w-full pl-7 pr-3 py-2 border border-ink-300 rounded-control text-sm outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand"
                  placeholder="0"
                />
              </div>
              {errores.precio_base && (
                <p className="text-danger text-xs mt-1">
                  {errores.precio_base}
                </p>
              )}
            </div>
          </div>

          {!esEdicion && (
            <fieldset className="grid grid-cols-2 gap-3">
              <legend className="sr-only">Inventario inicial</legend>
              <div>
                <label htmlFor="stock-inicial" className="block text-sm font-medium text-ink-800 mb-1.5">
                  Cantidad en inventario
                </label>
                <input
                  id="stock-inicial"
                  type="number"
                  value={stockInicial}
                  onChange={(e) => setStockInicial(e.target.value)}
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className={inputClass()}
                  placeholder="0"
                />
                {errores.stock_inicial && <p className="text-danger text-xs mt-1">{errores.stock_inicial}</p>}
              </div>
              <div>
                <label htmlFor="stock-minimo" className="block text-sm font-medium text-ink-800 mb-1.5">
                  Avisar cuando queden
                </label>
                <input
                  id="stock-minimo"
                  type="number"
                  value={stockMinimo}
                  onChange={(e) => setStockMinimo(e.target.value)}
                  min="0"
                  step="0.01"
                  inputMode="decimal"
                  className={inputClass()}
                  placeholder="0"
                />
                {errores.stock_minimo && <p className="text-danger text-xs mt-1">{errores.stock_minimo}</p>}
              </div>
              <p className="col-span-2 text-xs text-ink-500">
                El producto se agrega a Inventarios con esta cantidad. Después se cambia allá con «Ajustar stock».
              </p>
            </fieldset>
          )}

          {esEdicion && (
            <div className="flex items-center gap-3">
              <label className="text-sm font-medium text-ink-800">
                Estado
              </label>
              <button
                type="button"
                onClick={() => setActivo(!activo)}
                className={`relative w-10 h-5 rounded-full transition-colors ${
                  activo ? "bg-ok" : "bg-ink-300"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full transition-transform ${
                    activo ? "translate-x-5" : ""
                  }`}
                />
              </button>
              <span className="text-sm text-ink-700">
                {activo ? "Activo" : "Inactivo"}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Botones */}
      <div className="flex justify-end gap-3 pt-4 border-t border-ink-100">
        <button
          type="button"
          onClick={() => router.push("/productos")}
          className={buttonClass({ variant: "secondary" })}
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={cargando || subiendoImagen}
          className="px-6 py-2 bg-brand text-white rounded-control text-sm font-medium hover:bg-brand-700 transition-colors disabled:opacity-50 flex items-center gap-2"
        >
          {(cargando || subiendoImagen) && (
            <Spinner size="sm" />
          )}
          {subiendoImagen
            ? "Subiendo imagen..."
            : esEdicion
              ? "Guardar cambios"
              : "Crear producto"}
        </button>
      </div>
    </form>
  );
}
