const SB = "https://crigyravdsifkffpchlg.supabase.co";
const KEY = "sb_publishable_6GUqiZP5JAf43jBGrjZ1YA_jmZ6n8R7";

export type Quien = "a" | "b";
export type Persona = { nombre: string; color: string; emoji?: string; cumple?: string };
export type Sesion = { token: string; quien: Quien };
export type Usuarios = { a: string | null; b: string | null };
export type Ajustes = { a: Persona; b: Persona; categorias?: string[]; aniversario?: string };
export type Estado = "quiero" | "conseguido" | "descartado";
export type Item = {
  id: string;
  dueno: Quien;
  url: string | null;
  titulo: string;
  imagen: string | null;
  tienda: string | null;
  precio: number | null;
  moneda: string | null;
  descripcion: string;
  porque: string;
  cuando: string;
  fecha: string | null;
  ganas: number;
  categoria: string;
  opciones: string;
  precio_objetivo: number | null;
  precio_manual?: boolean;
  padre?: string | null;
  estado: Estado;
  reservado_por: Quien | null;
  pendiente: boolean;
  error: string | null;
  revisado: string | null;
  creado: string;
  actualizado: string;
  historial: [string, number][];
};

async function rpc<T>(nombre: string, datos: Record<string, unknown>): Promise<T> {
  const r = await fetch(`${SB}/rest/v1/rpc/${nombre}`, {
    method: "POST",
    headers: { apikey: KEY, "Content-Type": "application/json" },
    body: JSON.stringify(datos),
  });
  const t = await r.text();
  if (!r.ok) {
    let m = t;
    try { m = JSON.parse(t).message || t; } catch { /* nada */ }
    throw new Error(m);
  }
  return (t ? JSON.parse(t) : null) as T;
}

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v));
const arreglar = (i: Item): Item => ({
  ...i,
  precio: num(i.precio),
  precio_objetivo: num(i.precio_objetivo),
  historial: (i.historial || []).map(([f, p]) => [f, Number(p)] as [string, number]),
});

export const api = {
  alta: (usuario: string, clave: string, ajustes: Ajustes) => rpc<Sesion>("wl_alta", { p_usuario: usuario, p_clave: clave, p_ajustes: ajustes }),
  entrar: (usuario: string, clave: string) => rpc<Sesion>("wl_entrar", { p_usuario: usuario, p_clave: clave }),
  salir: (token: string) => rpc<boolean>("wl_salir", { p_token: token }),
  usuarios: (codigo: string) => rpc<Usuarios>("wl_usuarios_de", { p_codigo: codigo }),
  registro: (codigo: string, quien: Quien, usuario: string, clave: string) => rpc<Sesion>("wl_registro", { p_codigo: codigo, p_quien: quien, p_usuario: usuario, p_clave: clave }),
  invitacion: (codigo: string, quien: Quien) => rpc<string>("wl_invitacion", { p_codigo: codigo, p_quien: quien }),
  invitado: (inv: string) => rpc<{ quien: Quien; ajustes: Ajustes }>("wl_invitado", { p_inv: inv }),
  registroInv: (inv: string, usuario: string, clave: string) => rpc<Sesion>("wl_registro_inv", { p_inv: inv, p_usuario: usuario, p_clave: clave }),
  cambiarClave: (codigo: string, quien: Quien, vieja: string, nueva: string) => rpc<boolean>("wl_cambiar_clave", { p_codigo: codigo, p_quien: quien, p_vieja: vieja, p_nueva: nueva }),
  pushAlta: (codigo: string, quien: Quien, sub: PushSubscriptionJSON) => rpc<boolean>("wl_push_alta", { p_codigo: codigo, p_quien: quien, p_sub: sub }),
  pushBaja: (codigo: string, endpoint: string) => rpc<boolean>("wl_push_baja", { p_codigo: codigo, p_endpoint: endpoint }),
  pushPrueba: (codigo: string, quien: Quien) => rpc<boolean>("wl_push_prueba", { p_codigo: codigo, p_quien: quien }),
  ajustes: (codigo: string, ajustes?: Ajustes) => rpc<Ajustes>("wl_ajustes", { p_codigo: codigo, p_ajustes: ajustes ?? null }),
  lista: async (codigo: string, yo: Quien) => (await rpc<Item[]>("wl_lista", { p_codigo: codigo, p_yo: yo })).map(arreglar),
  guardar: async (codigo: string, item: Partial<Item>) => arreglar(await rpc<Item>("wl_guardar", { p_codigo: codigo, p_item: item })),
  borrar: (codigo: string, id: string) => rpc<boolean>("wl_borrar", { p_codigo: codigo, p_id: id }),
  revisar: (codigo: string, id: string) => rpc<boolean>("wl_revisar", { p_codigo: codigo, p_id: id }),
};
