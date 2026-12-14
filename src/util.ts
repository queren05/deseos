import type { Item } from "./api";

export const CUANDO: { id: string; txt: string; emoji: string }[] = [
  { id: "ya", txt: "Cuanto antes", emoji: "⚡" },
  { id: "mes", txt: "Este mes", emoji: "🗓️" },
  { id: "cumple", txt: "Cumpleaños", emoji: "🎂" },
  { id: "navidad", txt: "Navidad", emoji: "🎄" },
  { id: "reyes", txt: "Reyes", emoji: "👑" },
  { id: "sanvalentin", txt: "San Valentín", emoji: "💌" },
  { id: "aniversario", txt: "Aniversario", emoji: "💞" },
  { id: "algun-dia", txt: "Algún día", emoji: "☁️" },
  { id: "fecha", txt: "Fecha concreta", emoji: "📌" },
];
export const cuandoDe = (id: string) => CUANDO.find((c) => c.id === id) ?? CUANDO[7];

/** Días que faltan para la ocasión de un deseo (null si no se sabe). */
export function diasPara(cuando: string, fecha: string | null, cumple?: string, aniversario?: string): number | null {
  const fijo: Record<string, string | undefined> = { navidad: "12-25", reyes: "01-06", sanvalentin: "02-14", cumple: cumple?.slice(5), aniversario: aniversario?.slice(5) };
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  if (cuando === "fecha" && fecha) return Math.round((+new Date(fecha + "T00:00:00") - +hoy) / 864e5);
  const md = fijo[cuando];
  if (!md || !/^\d\d-\d\d$/.test(md)) return null;
  let d = new Date(`${hoy.getFullYear()}-${md}T00:00:00`);
  if (d < hoy) d = new Date(`${hoy.getFullYear() + 1}-${md}T00:00:00`);
  return Math.round((+d - +hoy) / 864e5);
}
export function faltan(n: number | null) {
  if (n === null) return "";
  if (n < 0) return "ya pasó";
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  return `${n} días`;
}
export const ORDEN_CUANDO: Record<string, number> = { ya: 0, fecha: 1, mes: 2, cumple: 3, aniversario: 4, navidad: 5, reyes: 6, sanvalentin: 7, "algun-dia": 9 };

export const GANAS = ["", "Capricho", "Me haría ilusión", "Lo quiero", "Lo quiero mucho", "Lo necesito"];

export const CATEGORIAS: { id: string; emoji: string }[] = [
  { id: "Ropa", emoji: "👗" },
  { id: "Tecnología", emoji: "🎧" },
  { id: "Casa", emoji: "🪴" },
  { id: "Belleza", emoji: "💄" },
  { id: "Libros", emoji: "📚" },
  { id: "Juegos", emoji: "🎮" },
  { id: "Deporte", emoji: "🏃" },
  { id: "Joyas", emoji: "💍" },
  { id: "Planes", emoji: "🎟️" },
  { id: "Viajes", emoji: "✈️" },
  { id: "Comida", emoji: "🍰" },
  { id: "Otros", emoji: "✨" },
];
export const emojiCat = (c: string) => CATEGORIAS.find((x) => x.id === c)?.emoji ?? "✨";

export const COLORES = ["#33506E", "#6A4C6E", "#3D6B58", "#8A5B40", "#4F5A8F", "#5B5F66"];
const VIEJOS = ["#E8789A", "#8C86E6", "#4FB3A3", "#F0A05A", "#5A9BE8", "#C77DD1"];
export const colorDe = (c?: string) => { const k = VIEJOS.indexOf((c || "").toUpperCase()); return k >= 0 ? COLORES[k] : c || COLORES[5]; };
export const inicial = (n?: string) => ((n || "").trim()[0] || "?").toUpperCase();

const fmtCache: Record<string, Intl.NumberFormat> = {};
export function euros(n: number | null | undefined, moneda?: string | null, dec = true) {
  if (n === null || n === undefined || isNaN(n)) return "—";
  const m = moneda || "EUR";
  const k = m + dec;
  try {
    fmtCache[k] ??= new Intl.NumberFormat("es-ES", { style: "currency", currency: m, minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
    return fmtCache[k].format(n);
  } catch {
    return n.toFixed(2) + " " + m;
  }
}

export type Resumen = { min: number; max: number; media: number; antes: number | null; puntos: number; desde: string } | null;
export function resumen(i: Item): Resumen {
  const h = i.historial;
  if (!h.length) return null;
  const ps = h.map((x) => x[1]);
  const media = ps.reduce((a, b) => a + b, 0) / ps.length;
  // precio anterior distinto al actual (para la flecha)
  let antes: number | null = null;
  for (let k = h.length - 2; k >= 0; k--) if (h[k][1] !== h[h.length - 1][1]) { antes = h[k][1]; break; }
  return { min: Math.min(...ps), max: Math.max(...ps), media, antes, puntos: h.length, desde: h[0][0] };
}

/** Señal del precio actual frente a su historia */
export function senal(i: Item): { tipo: "baja" | "sube" | "minimo" | "objetivo"; txt: string } | null {
  const r = resumen(i);
  if (i.precio == null) return null;
  if (i.precio_objetivo != null && i.precio <= i.precio_objetivo) return { tipo: "objetivo", txt: "¡A tu precio!" };
  if (!r || r.puntos < 2) return null;
  if (r.antes != null && i.precio < r.antes) {
    const pc = Math.round((1 - i.precio / r.antes) * 100);
    if (i.precio <= r.min && r.max > r.min) return { tipo: "minimo", txt: `Mínimo · −${pc}%` };
    return { tipo: "baja", txt: `−${pc}%` };
  }
  if (r.antes != null && i.precio > r.antes) return { tipo: "sube", txt: `+${Math.round((i.precio / r.antes - 1) * 100)}%` };
  return null;
}

export function hace(f: string | null) {
  if (!f) return "";
  const s = (Date.now() - new Date(f).getTime()) / 1000;
  if (s < 90) return "ahora mismo";
  if (s < 3600) return `hace ${Math.round(s / 60)} min`;
  if (s < 86400) return `hace ${Math.round(s / 3600)} h`;
  const d = Math.round(s / 86400);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

export const fechaCorta = (f: string) => new Date(f).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

export function dominio(u: string | null) {
  if (!u) return "";
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
}

export function urlValida(s: string) {
  const t = s.trim();
  const m = t.match(/https?:\/\/\S+/);
  return m ? m[0] : null;
}
