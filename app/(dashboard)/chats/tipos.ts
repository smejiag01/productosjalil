export interface ChatResumen {
  id: string;
  telefono: string;
  nombre: string;
  es_cliente: boolean;
  en_atencion: boolean;
  motivo_atencion: string | null;
  sin_responder: boolean;
  no_leidos: number;
  ha_escrito: boolean;
  ultimo_texto: string | null;
  ultimo_mensaje_at: string;
}

export interface MensajeChat {
  id: string;
  direccion: "entrante" | "saliente";
  origen: "cliente" | "bot" | "equipo" | "automatico";
  texto: string;
  estado: string | null;
  error: string | null;
  autor: string | null;
  created_at: string;
}

export interface DetalleChat {
  chat: {
    id: string;
    telefono: string;
    nombre: string;
    nombre_perfil: string | null;
    en_atencion: boolean;
    motivo_atencion: string | null;
    atendido_por: string | null;
    no_leidos: number;
    ultimo_entrante_at: string | null;
    puede_responder: boolean;
  };
  cliente: { id: string; nombre: string; nit: string | null; ruta: string | null } | null;
  pedidos: { id: string; estado: string; total: number; fecha_pedido: string }[];
  mensajes: MensajeChat[];
}
