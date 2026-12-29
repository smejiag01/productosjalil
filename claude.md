# CLAUDE.md — Sistema de Pedidos WhatsApp · Productos Jalil

> Contexto del proyecto para Claude Code. Leer completo antes de empezar a trabajar.

---

## Resumen del proyecto

Sistema de automatización de pedidos vía WhatsApp para una **carnicería** llamada **Productos Jalil**, ubicada en Colombia. Cliente: PRODUCTOS JALIL TRADICION ARTESANAL.

- **País:** Colombia
- **Moneda:** Pesos colombianos (COP) — siempre formatear precios con símbolo `$` y separador de miles con punto (ej: $1.250.000)
- **Idioma del sistema:** Español (UI, variables, comentarios, mensajes de error, todo)

El cliente maneja ~150 clientes organizados por rutas de entrega. Cada día se les envía un mensaje recordatorio por WhatsApp para que hagan su pedido; el cliente arma el pedido seleccionando opciones (no texto libre), y el pedido queda registrado en el dashboard. El sistema exporta los pedidos del día en Excel (detalle, consolidado diario, resumen por cliente) y un PDF de despacho.

**Desarrollado por:** SMEJIA (Gustavo Upegui Gómez y Sebastián Mejía Garcés)

## Diseños de referencia

En la carpeta `/disenos` de la raíz del proyecto hay imágenes de las pantallas diseñadas en Claude Design:
- `pedidos.png` — pantalla principal de pedidos del día
- `detalle-pedido.png` — detalle de un pedido
- `clientes.png` — módulo de clientes con precios personalizados
- `login.png` — pantalla de login

Respetar el estilo visual, paleta de colores y estructura de esas pantallas al implementar. Las pantallas no diseñadas explícitamente (inventario, rutas, empleados) deben seguir el mismo patrón visual.

---

## Stack técnico

- **Framework:** Next.js 15 (App Router) + TypeScript
- **ORM:** Prisma
- **Base de datos:** Neon PostgreSQL (serverless)
- **Autenticación:** NextAuth / Auth.js (con credenciales contra tabla `usuarios`)
- **Almacenamiento de imágenes:** Vercel Blob (optimizar a JPEG al subir, con sharp — WebP no es compatible con mensajes de imagen de WhatsApp Business API)
- **Deploy:** Vercel
- **Automatización WhatsApp:** n8n self-hosted (Contabo VPS) — proyecto SEPARADO, no parte de este repo
- **WhatsApp:** Meta WhatsApp Cloud API (oficial)

---

## Arquitectura general

```
Dashboard (este repo, Next.js en Vercel)
    └── conectado a Neon PostgreSQL

n8n (Contabo VPS, separado)
    ├── conectado a la misma Neon PostgreSQL
    ├── recibe webhooks de WhatsApp (Meta Cloud API)
    └── consume la API de este dashboard cuando lo necesita

Meta WhatsApp Cloud API
    └── envía/recibe mensajes, dispara webhooks a n8n
```

La base de datos Neon es el punto de integración entre el dashboard y n8n. Ambos leen y escriben en ella.

> Nota: el n8n tiene su PROPIO PostgreSQL en el VPS solo para sus flujos internos. La base de datos del NEGOCIO (clientes, productos, pedidos) es la de Neon. No confundir.

---

## Modelo de datos (ya creado en Neon)

Las tablas ya existen en Neon (ver `modelo_db.sql`). Usar `prisma db pull` para introspeccionar y generar el schema, NO crear las tablas desde cero.

Tablas:
- **usuarios** — login del dashboard (password con bcrypt, rol, activo)
- **empleados** — personal del negocio
- **rutas** — rutas de entrega (`dias_semana` es un array de días SMALLINT[], `frecuencia` puede ser 'semanal' o 'quincenal', repartidor asignado). Algunas rutas salen más de un día a la semana (ej: Pereira sale martes y viernes)
- **clientes** — nombre, teléfono WhatsApp (único), dirección, ruta asignada, `codigo_mekano` (identificador del cliente para exportar a Mekano)
- **productos** — catálogo (nombre, imagen_url, unidad, precio_base, orden)
- **precios_cliente** — precio propio por cliente y producto (UNIQUE cliente+producto)
- **pedidos** — cabecera (cliente, ruta, estado, total, fecha_pedido)
- **pedido_items** — detalle (guarda nombre y precio al momento del pedido)
- **inventario** — stock por producto (stock_actual, stock_minimo)
- **conversaciones_wpp** — estado del flujo de WhatsApp por cliente (estado_flujo, carrito JSONB)
- **configuracion** — parámetros generales del negocio (un solo registro siempre). Incluye: datos del negocio (nombre, NIT, dirección, teléfono), configuración de mensajes WhatsApp (hora_recordatorio, horas_espera_followup, mensaje_recordatorio, mensaje_followup)

Estados de pedido: `pendiente`, `en_proceso`, `confirmado`, `en_reparto`, `entregado`, `devuelto`, `cancelado` (ver `lib/pedidos.ts`)

---

## Módulos del dashboard a construir

1. **Autenticación** — login con NextAuth contra tabla `usuarios`. Un solo usuario admin por ahora.
2. **Módulo de pedidos** — vista principal. Pedidos del día por estado, detalle de cada pedido (productos, cantidades, precios), exportación a Excel del consolidado.
3. **Módulo de inventario** — control de productos y existencias, alertas de stock mínimo. `/inventarios` muestra directamente el producto terminado (tarjeta compacta de alertas arriba). Cada producto nace con su ítem en `inventario_items` (cantidad y mínimo se piden al crearlo; 0 por defecto) y comparte nombre y unidad con el catálogo.
4. **Módulo de clientes** — CRUD de clientes, asignación de precios individuales por producto.
5. **Módulo de rutas** — crear/editar rutas, asignar clientes y día.
6. **Módulo de empleados** — CRUD del personal.
7. **Exportaciones** — Excel de pedidos, consolidado diario (una hoja por ruta; al final valor de factura y casillas Contado/Crédito/Trans para marcar a mano), resumen por cliente, informes por rango y PDF de despacho. (La integración específica con Mekano quedó fuera de alcance.)
8. **Módulo de configuración** — parámetros generales del negocio editables por el cliente: datos del negocio, textos y horarios de mensajes WhatsApp, cambio de contraseña del admin. Las credenciales sensibles (tokens Meta, API keys) van SOLO en variables de entorno, nunca en este módulo.

---

## Decisiones de diseño tomadas

- **Precios:** cada cliente tiene su precio propio por producto (tabla `precios_cliente`). Si no existe precio para un cliente+producto, usar `precio_base` del producto como fallback.
- **Imágenes:** se suben a Vercel Blob, se optimizan a JPEG (calidad 85) con sharp, se guarda solo la URL. JPEG en vez de WebP porque la API de WhatsApp Business para mensajes tipo "image" no soporta WebP (reservado para stickers).
- **Flujo de WhatsApp:** todo por SELECCIÓN de opciones (botones/listas interactivas), nunca texto libre ni audios. Esto reduce errores y mantiene el alcance controlado.
- **pedido_items** guarda nombre y precio históricos para que los pedidos viejos no cambien si se editan los productos.
- **Imágenes de producto** se muestran en el catálogo de WhatsApp durante la selección.
- **codigo_mekano** en la tabla `clientes` es el identificador que usa el software contable Mekano. Se incluye en la exportación de facturas para que Mekano asocie cada factura al cliente correcto.

---

## Convenciones de código

- TypeScript estricto.
- App Router (carpeta `app/`), Server Components por defecto, Client Components solo cuando se necesite interactividad.
- Route Handlers en `app/api/` para los endpoints que consume n8n.
- Validar inputs con Zod en los endpoints.
- Respuestas de API consistentes: `{ success, data, error }`.
- Variables sensibles en `.env` (nunca commitear): `DATABASE_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`, `BLOB_READ_WRITE_TOKEN`, `API_SECRET_KEY`, `N8N_UPLOAD_SECRET`, `TIENDA_SESSION_SECRET`, `N8N_PEDIDO_WEBHOOK_URL`, `N8N_PEDIDO_WEBHOOK_SECRET`, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (opcional, pública), `TWA_PACKAGE_NAME` y `TWA_SHA256_FINGERPRINTS` (públicas, para la APK).
- Nombres de variables y comentarios en español (es el idioma del equipo y del cliente).

---

## Endpoints que n8n necesitará (diseñar pensando en esto)

- `GET /api/clientes/por-ruta?fecha=YYYY-MM-DD` → clientes con ruta ese día
- `GET /api/productos` → catálogo activo con precios (puede recibir cliente_id para precios personalizados)
- `POST /api/pedidos` → crear un pedido desde el flujo de WhatsApp
- `GET /api/pedidos/estado?cliente_id=&fecha=` → saber si un cliente ya hizo pedido
- `PATCH /api/pedidos/:id` → actualizar estado del pedido

Estos endpoints deben poder autenticarse con un API key o token de servicio (no con la sesión de NextAuth, que es para el dashboard humano).

---

## Tienda en línea para clientes (`/tienda`)

Los clientes hacen su pedido en la web (reemplaza el flujo de pedidos por WhatsApp). Vive en este mismo repo.

- **Sesión independiente del admin**: cookie `tienda_session` (httpOnly, secure, sameSite=lax) firmada con `TIENDA_SESSION_SECRET` usando `encode/decode` de `next-auth/jwt`. `middleware.ts` resuelve la rama `/tienda` con return temprano, ANTES de la lógica admin (que se preserva igual).
- **Login**: usuario = NIT (normalizado: sin puntos, espacios ni dígito de verificación; debe haber un único cliente activo con ese NIT) + contraseña. Mientras el cliente no tenga contraseña propia (sin fila en `cliente_credenciales`, `prisma/sql/20261229_clientes_password.sql`), su contraseña es su mismo NIT (`lib/clave-tienda.ts`, con tests) y al entrar le sale un modal no cerrable (`ModalCambioClave`, montado en `app/tienda/layout.tsx`) para crear una propia (`POST /api/tienda/auth/cambiar-clave`, mínimo 6 caracteres y distinta del NIT; después de la primera vez exige la actual). `POST /api/tienda/pedidos` rechaza pedir hasta que la cambie. El hash vive en tabla aparte para que nunca viaje con los datos del cliente. En el editor de clientes, "Restablecer contraseña de la tienda" (`POST /api/clientes/:id/restablecer-clave`, admin o coordinador, queda en el historial) la devuelve al NIT. Mensaje de error genérico y límite de intentos en BD (`tienda_login_intentos`: 5 fallos por NIT / 20 por IP en 15 min). Riesgo asumido: quien conozca el NIT de un cliente que aún no ha cambiado su clave puede entrar y fijarla; por eso conviene que los clientes entren pronto.
- **Cambiar contraseña desde la cuenta**: ícono de candado en el encabezado de la tienda (`ModalMiClave`), pide la actual, la nueva y su confirmación (`POST /api/tienda/auth/cambiar-clave`).
- **Botón "Soy cliente nuevo"** en el login: abre WhatsApp al número de `configuracion.whatsapp_atencion` (editable en Configuración → Negocio; vacío = se oculta).
- **Catálogo y carrito**: precios por cliente (`lib/precios.ts`); el carrito persiste en la cookie httpOnly `tienda_carrito` (solo producto_id + cantidad, sin precios).
- **Destacados y Tus habituales**: arriba del catálogo. Destacados = `productos.destacado` + `orden_destacado` (máx. 8, `prisma/sql/20261110_productos_destacados.sql`), se marcan con la estrella en Productos y se ordenan en el bloque "Destacados en la tienda" (`PUT /api/productos/destacados` reemplaza la lista). Tus habituales = productos activos que aparecen en ≥2 de los últimos 10 pedidos del cliente (`calcularHabituales` en `lib/destacados.ts`, con tests). Ambas franjas se ocultan al buscar o si están vacías.
- **Pedido** (`POST /api/tienda/pedidos`): transaccional; el servidor recalcula TODO (precios, subtotales, total) y valida que `fecha_entrega` esté entre las fechas reales de la ruta del cliente (`lib/fechas-entrega.ts`), que `sede_id` sea del cliente y esté activa, que el cliente tenga ruta y que los productos sigan activos. Máximo 10 pedidos por hora por cliente.
- **Aviso a n8n**: tras crear el pedido se hace un POST best-effort (nunca afecta al pedido) a `N8N_PEDIDO_WEBHOOK_URL` con `{ pedido_id, telefono }` y el header `x-internal-secret` (`N8N_PEDIDO_WEBHOOK_SECRET`) para que n8n envíe el WhatsApp de confirmación.

## Nuevo pedido desde el panel (`/pedidos/nuevo`)

- Admin y Coordinador toman pedidos por teléfono/WhatsApp: buscan el cliente, agregan productos (precio del cliente o base) y eligen fecha y sede. `POST /api/pedidos` (`requireOperacion`) y `GET /api/pedidos/contexto?cliente_id=` (fechas de su ruta, sedes y lista de precios).
- La tienda y el panel comparten `lib/pedido-servidor.ts` (`crearPedidoConPrecios`, `resolverSedeEntrega`): el servidor recalcula precios y total, suma productos repetidos y exige sede si hay varias. El panel permite fechas fuera de los días de la ruta (avisa) entre hoy y 60 días (`lib/pedido-panel.ts`, con tests).
- La nota del pedido queda como `[Panel · nombre] ...` para saber quién lo tomó. Tras crearlo se avisa a n8n igual que en la tienda (`lib/notificaciones/notificarPedido.ts`).

## Cartera (`/cartera`, solo admin)

- Deuda = pedidos `entregado` con `forma_pago = credito`. Los abonos (`abonos_cartera`, `prisma/sql/20261226_cartera_abonos.sql`) son del CLIENTE, no de un pedido, y se aplican siempre a la factura más antigua (`calcularCartera` en `lib/cartera.ts`, con tests). Tramos de antigüedad: 0-30, 31-60, 61-90, 90+ días desde la entrega (`fecha_pedido`).
- `/cartera` lista los clientes con saldo y totales por tramo; `/cartera/[clienteId]` muestra facturas pendientes, abonos (eliminables) y el formulario de abono. Consultas en `lib/cartera-servidor.ts`; `POST /api/cartera/abonos` y `DELETE /api/cartera/abonos/:id` (`requireAdmin`; el abono no puede tener fecha futura).
- Un abono mayor que la deuda queda como saldo a favor. No hay plazo de crédito por cliente: la antigüedad se cuenta desde la entrega.

## Importar precios (`/importar`, solo admin)

- Sube un Excel con precios por cliente y muestra una vista previa (nuevos, cambios, iguales y avisos) antes de guardar. Formato: primera fila = encabezados; primera columna = cliente (nombre, NIT, teléfono o código Mekano); las demás columnas = nombre exacto de un producto; celda vacía = no tocar. La plantilla (`GET /api/importar/precios/plantilla`) trae los precios actuales de todos los clientes activos.
- `POST /api/importar/precios` (`requireAdmin`, multipart `archivo` + `modo`): `vista-previa` solo calcula; `aplicar` vuelve a leer el archivo y recalcula contra la BD antes de guardar. Reglas puras en `lib/importar-precios.ts` (con tests): precios al estilo colombiano (`$33.390`), clientes repetidos o no encontrados se omiten y se avisan. No redondea (la regla de 33.390 → 33.400 se aplicó a mano en un caso puntual).

## Historial de cambios (`/historial`, solo admin)

- Tabla `historial_cambios` (`prisma/sql/20261227_historial_cambios.sql`): quién, qué, cuándo y los valores antes/después. `registrarCambio` (`lib/historial-servidor.ts`) es best-effort: si falla no rompe la operación. Reglas puras (`diferencias`, `resumenDiferencias`) en `lib/historial.ts`, con tests.
- Se registra: precios de cliente (crear/editar/eliminar), importación de precios, productos (editar/archivar), clientes (editar/archivar/eliminar con respaldo), pedidos (crear, cambio de estado, cambio de productos), abonos de cartera, usuarios (nunca la contraseña, solo que cambió) y rutas. Para registrar otra operación nueva, llamar `registrarCambio` tras guardar.
- No hay papelera aparte: productos, clientes y rutas ya se archivan (`activo=false`) y se reactivan desde su pantalla. Lo eliminado de verdad (cliente sin pedidos, abono) deja un `respaldo` en el detalle del historial.

## Preparación del día (`/preparacion`, admin y coordinador)

- Qué alistar por producto y por ruta para una fecha de entrega (por defecto mañana), con las existencias de producto terminado y cuánto falta. No cuenta cancelados ni devueltos; los ya entregados suman al total pero no se comparan con el inventario (ya salió). Reglas puras en `lib/preparacion.ts` (con tests); consulta en `lib/preparacion-servidor.ts`; Excel en `GET /api/preparacion/exportar?fecha=`; imprimir con el botón de la pantalla.
- **Hora límite de pedidos**: `configuracion.hora_limite_pedidos` (HH:MM, hora de Colombia, por defecto 17:00; editable en Configuración → Negocio, `prisma/sql/20261228_hora_limite_pedidos.sql`). No bloquea: un pedido de la tienda para la entrega de mañana que llega pasada la hora se acepta, queda con `pedidos.fuera_de_hora = true` (etiqueta "Fuera de hora" en la lista y el detalle) y el cliente ve un aviso antes de confirmar y en la confirmación ("haremos todo lo posible por despacharlo en la ruta"). El servidor recalcula la marca. Los pedidos tomados desde el panel no se marcan (admin y coordinador pueden tomar pedidos tardíos). Reglas en `lib/hora-limite.ts` (con tests).

## Ubicación en Google Maps (clientes y sedes)

- `components/UbicacionMapa.tsx` reemplaza los campos manuales de latitud/longitud: dirección + buscador de lugares + mapa con pin arrastrable. Lo usan `ModalCliente` y `ModalSede`; `clientes` y `sedes` guardan `latitud`/`longitud` (la pantalla solo muestra "Ver en Google Maps").
- Variable pública `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` (en `.env` y en Vercel): clave de Google Cloud con **Maps JavaScript API** y **Places API (New)** habilitadas, restringida por dominio (HTTP referrer). Es opcional: sin ella el formulario funciona en modo alterno (se pega un enlace de Google Maps o `lat, lng` y se ve una vista previa).
- `POST /api/ubicacion/resolver` (solo admin) convierte enlaces de Google Maps, incluidos los cortos `maps.app.goo.gl`, en coordenadas; solo sigue redirecciones hacia dominios de Google (`lib/ubicacion.ts`, con tests).
- El repartidor navega con las coordenadas de la sede; si no hay sede o es la principal, usa las del cliente.

## Gerencia (`/gerencia`, solo admin)

- Centro de operaciones del día: indicadores (ventas, pedidos, ticket, % entregado y cobro por forma de pago, comparados con el mismo día de la semana pasada), estado de los pedidos, tarjetas por ruta, alertas que piden acción y equipo en campo (repartidores y vendedores). Se filtra por fecha de entrega (`pedidos.fecha_pedido`) y se refresca solo cada minuto.
- Reglas puras en `lib/gerencia.ts` (con tests); consultas en `lib/gerencia-servidor.ts`, compartidas por la página y por `GET /api/gerencia?fecha=` (solo admin). Los cancelados no cuentan como venta.
- Debajo del centro de operaciones va la sección **Comercial · últimos 30 días** (`SeccionComercial`, renderizada en el servidor): ventas, pedidos, clientes y ticket frente a los 30 días anteriores, ventas por día, mejores clientes y productos, clientes activos sin pedir hace más de 21 días y el saldo de cartera. Reglas puras en `lib/gerencia-comercial.ts` (con tests); consulta en `lib/gerencia-comercial-servidor.ts`. No cuenta cancelados ni devueltos.

## Rol Coordinador y bandeja de chats (`/chats`)

- Rol `coordinador`: atiende clientes, mueve pedidos y organiza rutas. Sus pantallas están en `lib/permisos.ts` (lista de lo permitido, con tests; empieza en `/chats`). Los endpoints que comparte con el admin usan `requireOperacion`; precios, catálogo, cambios de inventario, modificar productos de un pedido, archivar/eliminar clientes o rutas y las cuentas de usuarios son solo del admin (en Repartidores solo asigna rutas).
- Bandeja: tablas `chats_wpp` y `mensajes_wpp` (`prisma/sql/20261201_bandeja_whatsapp.sql`); reglas en `lib/chats.ts` (con tests). n8n registra lo que entra y sale con `POST /api/wpp/eventos` (header `x-internal-secret` = `N8N_PEDIDO_WEBHOOK_SECRET`), que responde `bot_pausado`. Las respuestas del panel salen por el webhook de n8n `jalil-chat-enviar` (la llave de Meta solo está en n8n).
- Solo se puede responder dentro de las 24 h del último mensaje del cliente. "Asesor", "PQR" y "Nuevo cliente" dejan el chat en atención (bot en pausa); si el equipo ya respondió y pasan 24 h, el bot retoma solo.
- "accepted" de Meta no significa entregado: el estado real llega por los reportes del webhook.

## App del vendedor (`/vendedor`)

- Rol `vendedor` (se crea en Usuarios). `lib/rutas-acceso.ts` (`redireccionPorRol`) deja a repartidor y vendedor solo en su app y saca al admin de ellas.
- (Repartidor) Al marcar **Entregado** el repartidor elige cómo pagó el cliente (`lib/pagos.ts`, `pedidos.forma_pago`, `prisma/sql/20261204_forma_pago_pedidos.sql`); se ve en el detalle del pedido y marca la X de Contado/Crédito/Trans en el consolidado diario. Deshacer la entrega la borra.
- (Repartidor) **Entrega parcial**: en el modal de entrega puede marcar cuánto NO recibió el cliente de cada producto (`devoluciones` en `PATCH /api/pedidos/:id/estado`, reglas en `lib/devolucion-parcial.ts`, `prisma/sql/20261227_devolucion_parcial.sql`). La línea queda con lo entregado (`cantidad`, `subtotal`), lo devuelto en `pedido_items.cantidad_devuelta` y el pedido con el nuevo `total` y `total_original`; exportables, cartera e inventario ya usan lo entregado. Si no recibió nada se usa Devolver. Deshacer la entrega (solo admin) restaura el pedido original. Prueba de la ruta con base y sesión simuladas en `lib/__tests__/estado-parcial-ruta.test.ts`.
- (Repartidor) **Foto de la entrega** (opcional) en el modal de entrega: el celular la reduce (`lib/imagen-cliente.ts`) y se sube aparte, después de registrar la entrega, a `POST /api/pedidos/:id/foto-entrega` (repartidor de la ruta, coordinador o admin; solo pedidos entregados; JPG a 1400 px en Vercel Blob público con sufijo aleatorio; reemplaza y borra la anterior). Columna `pedidos.foto_entrega_url` (`prisma/sql/20261227_foto_entrega.sql`); se ve en el detalle del pedido. Tests de la ruta en `lib/__tests__/foto-entrega-ruta.test.ts`.
- (Repartidor) **Sin señal**: Entregado y Devuelto primero se intentan enviar; si no hay conexión (o el servidor falla) la operación queda en una cola en `localStorage` (`lib/repartidor-sync.ts`, reglas en `lib/repartidor-cola.ts`, con tests), la tarjeta muestra la entrega con la etiqueta "Por enviar" y un aviso indica cuántas hay pendientes. Se envían solas en orden al volver la señal (evento `online`, al abrir y cada 30 s). Las fotos esperan en el celular (reducidas) y suben después del estado. Un rechazo definitivo del servidor (4xx) descarta la operación y avisa; los reintentos son seguros porque `PATCH /api/pedidos/:id/estado` responde éxito si el repartidor repite el estado que el pedido ya tiene. La pantalla abre sin señal gracias a `public/sw.js` (última copia guardada). Limitación: sin señal no se ven pedidos nuevos ni cambios del panel hasta reconectar.
- Al deshacer una entrega (solo admin) las unidades vuelven al inventario con un movimiento de entrada (motivo `ajuste_manual`, referencia al pedido).
- Cada visita del día tiene botón **Eliminar** (con confirmación; operación `eliminar_visita`; el admin también elimina con `DELETE /api/visitas/:id`). Las reglas de la cola y de unión con el servidor están en `lib/vendedor-cola.ts` (con tests): una visita borrada no puede "revivir" y los borrados/correcciones del panel se ven al abrir la app.
- Cada visita del día tiene botón **Editar** (operación `editar_visita` en la cola, funciona sin señal; la hora y la ubicación originales no cambian).
- Reemplaza el "Informe diario de visitas" en papel: **Iniciar día de visitas** (ciudad, hora y ubicación de ingreso) → **Registrar visita** (nicho, negocio, dirección, teléfono, contacto, observaciones; hora y ubicación automáticas) → **Finalizar día**.
- Funciona sin señal: el estado y una cola de operaciones viven en `localStorage` (`lib/vendedor-local.ts`) y se envían en orden a `POST /api/vendedor/sincronizar`, idempotente porque los ids los genera el celular. Tablas `jornadas_visita` y `visitas` (`prisma/sql/20261109_visitas_vendedores.sql`). Validación en `lib/visitas.ts` (con tests).
- `Permissions-Policy` permite `geolocation=(self)` para la ubicación.
- Panel admin **Visitas** (`/visitas`): botón **Editar** en cada visita (`PATCH /api/visitas/:id` sin `cliente_id`; no cambia hora ni ubicación; reutiliza `FormularioVisita`). Incluye filtros por rango y vendedor (`resolverRangoVisitas`, máx. ~3 meses), mapa Leaflet con mosaicos de OpenStreetMap, Excel (`GET /api/visitas/exportar`, `lib/exportaciones/visitas-excel.ts`), **Pasar a cliente** (abre `ModalCliente` precargado y enlaza `visitas.cliente_id` con `PATCH /api/visitas/:id`) y **Por contactar** (`POST /api/visitas/:id/por-contactar`, motivo `visita_vendedor`, no duplica).

## App instalable / APK (repartidor y vendedor)

- Una sola APK para ambos roles, hecha con **Capacitor** en este repo (`capacitor.config.ts`, carpeta `android/`, id `co.productosjalil.app`): un WebView nativo que abre `https://productosjalil.vercel.app` y el middleware lleva a cada rol a su app. Sin señal y sin copia guardada muestra `capacitor-www/sin-senal.html`. Pide permiso de ubicación (declarado en `AndroidManifest.xml`).
- **Compilar:** `npm run apk` (scripts/apk.mjs) → `apk/productos-jalil.apk` (ignorada por git). Requiere JDK 21 (`winget install Microsoft.OpenJDK.21`) y el SDK de Android (Android Studio). Para publicar una versión nueva de la APK subir `versionCode`/`versionName` en `android/app/build.gradle`; los cambios de la web NO requieren nueva APK.
- **Firma:** `android/keystore/jalil-release.jks` + `android/keystore/clave.txt` + `android/keystore.properties`, solo en el equipo de desarrollo e ignorados por git. Hay que respaldarlos: sin esa llave no se puede actualizar la APK instalada. Ícono y pantalla de carga: `node scripts/generar-recursos-android.mjs`.
- Dos PWA instalables (`lib/manifiestos.ts`): personal `/manifest.webmanifest` (abre `/`) y clientes `/manifest-tienda.webmanifest` ("Jalil Pedidos", abre `/tienda`); cada layout lo enlaza con `metadata.manifest`. Íconos en `public/iconos/` (`node scripts/generar-iconos-app.mjs`).
- Aviso **Instalar app** (`components/AvisoInstalarApp.tsx`, reglas en `lib/instalar-app.ts` con tests): solo en celular/tablet, nunca instalada ni dentro de la APK; en Android usa `beforeinstallprompt` (capturado temprano por un script del layout raíz) y en iPhone/iPad explica Compartir → Agregar a pantalla de inicio. "Ahora no" lo oculta 14 días (localStorage).
- `public/sw.js` (registrado por `components/RegistroServiceWorker.tsx`, solo en producción): caché de `/_next/static` y copia de las pantallas `/vendedor` y `/repartidor` para abrir sin señal; nunca guarda `/api` ni datos RSC. Al cerrar sesión se borra con `borrarCacheApp()` (`lib/pwa.ts`). Si cambia la estrategia, subir `VERSION` en `sw.js`.
- `/.well-known/assetlinks.json` (variables `TWA_PACKAGE_NAME` y `TWA_SHA256_FINGERPRINTS`) solo sirve si algún día se usa una TWA; la APK de Capacitor no lo necesita.

## Ingreso al panel

- Login de `/login` (admin, repartidor, vendedor) con **número de documento** + contraseña (`usuarios.documento`, normalizado sin puntos/espacios, índice único parcial; `lib/documento.ts` con tests; `prisma/sql/20261110_usuarios_documento.sql`). Mientras haya usuarios sin documento, escribir el correo en ese campo también funciona. El documento se asigna en Usuarios (obligatorio al crear); el correo es opcional (`usuarios.correo` acepta vacío, `prisma/sql/20261218_usuarios_correo_opcional.sql`).

## Pruebas, base de datos y dependencias

- `npm test` (Jest, funciones puras en `lib/__tests__/`) y `npm run build` (corre ESLint y tipos como Vercel) antes de subir.
- `npm run check:ui` (scripts/check-ui.ts) vigila el sistema de diseño: falla ante `gray-*`, colores crudos de Tailwind, `confirm()`/`alert()` nativos, `<svg` sueltos (los íconos salen de `components/ui/icons.ts`) y radios crudos (usar `rounded-control`/`rounded-card`). Los colores y tokens viven en `lib/design/tokens.ts`; los componentes compartidos en `components/ui/`.
- **Cambios de BD**: el proyecto NO usa Prisma Migrate (usa introspección). Se escribe SQL idempotente en `prisma/sql/`, se aplica con `npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/<archivo>.sql`, se refleja en `schema.prisma` y se corre `npx prisma generate`. Solo cambios aditivos sin confirmar antes.
- **Seguridad de dependencias**: `npm audit --omit=dev` debe dar 0. `xlsx` se instala desde el CDN oficial de SheetJS (la versión de npm está sin parche) y hay `overrides` en `package.json` para `postcss` (dentro de Next) y `zod` (dentro de `@vercel/cli-config`). El resto de avisos de `npm audit` son de herramientas de desarrollo (ESLint/Jest) por `minimatch`, sin versión corregida disponible en esas herramientas.
- Los secretos de producción nunca se pegan en el chat ni se commitean: se generan a un archivo local ignorado por git y se copian a Vercel.

---

## Pendientes / por confirmar con el cliente

- Catálogo real de productos con sus variantes y precios
- Listado real de clientes con teléfonos y rutas
- Horario exacto para enviar los mensajes recordatorios
- Tiempo de espera antes del segundo mensaje (seguimiento)

---

## Primeros pasos sugeridos para Claude Code

1. Inicializar proyecto Next.js 15 + TypeScript + Tailwind.
2. Instalar y configurar Prisma, hacer `prisma db pull` contra Neon.
3. Configurar NextAuth con provider de credenciales contra tabla `usuarios`.
4. Crear un script de seed para insertar el primer usuario admin (con hash bcrypt).
5. Montar el layout base del dashboard con navegación entre módulos.
6. Empezar por el módulo de pedidos (es el core).