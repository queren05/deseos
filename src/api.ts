const SB = "https://crigyravdsifkffpchlg.supabase.co";
const KEY = "sb_publishable_6GUqiZP5JAf43jBGrjZ1YA_jmZ6n8R7";

export type Quien = "a" | "b";
export type Persona = { nombre: string; emoji: string; color: string };
export type Ajustes = { a: Persona; b: Persona; categorias?: string[] };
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
  crear: (codigo: string, ajustes: Ajustes) => rpc<boolean>("wl_crear", { p_codigo: codigo, p_ajustes: ajustes }),
  ajustes: (codigo: string, ajustes?: Ajustes) => rpc<Ajustes>("wl_ajustes", { p_codigo: codigo, p_ajustes: ajustes ?? null }),
  lista: async (codigo: string, yo: Quien) => (await rpc<Item[]>("wl_lista", { p_codigo: codigo, p_yo: yo })).map(arreglar),
  guardar: async (codigo: string, item: Partial<Item>) => arreglar(await rpc<Item>("wl_guardar", { p_codigo: codigo, p_item: item })),
  borrar: (codigo: string, id: string) => rpc<boolean>("wl_borrar", { p_codigo: codigo, p_id: id }),
  revisar: (codigo: string, id: string) => rpc<boolean>("wl_revisar", { p_codigo: codigo, p_id: id }),
};

export function nuevoCodigo() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  return btoa(String.fromCharCode(...a)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
