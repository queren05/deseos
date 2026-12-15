import { useSyncExternalStore } from "react";

/** Preferencias de este dispositivo (no se comparten con la pareja). */
export type Prefs = {
  tema: "auto" | "claro" | "oscuro";
  acento: string;
  tamano: "compacto" | "normal" | "grande";
  ver: { tienda: boolean; ganas: boolean; cuando: boolean; grafica: boolean };
  animaciones: boolean;
};

export const ACENTOS = [
  { id: "grafito", nombre: "Grafito", claro: "#17181a", oscuro: "#ececec" },
  { id: "azul", nombre: "Azul", claro: "#2f5fb3", oscuro: "#86aaf0" },
  { id: "verde", nombre: "Verde", claro: "#1f6b4f", oscuro: "#62c79b" },
  { id: "burdeos", nombre: "Burdeos", claro: "#8a2c3b", oscuro: "#e48c9a" },
  { id: "tierra", nombre: "Tierra", claro: "#7a5530", oscuro: "#d8b07f" },
  { id: "violeta", nombre: "Violeta", claro: "#54458c", oscuro: "#ad9eea" },
];

const LS = "deseos.prefs";
const BASE: Prefs = { tema: "auto", acento: "grafito", tamano: "normal", ver: { tienda: true, ganas: true, cuando: true, grafica: true }, animaciones: true };

function leer(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(LS) || "{}");
    return { ...BASE, ...p, ver: { ...BASE.ver, ...(p.ver || {}) } };
  } catch {
    return BASE;
  }
}

let actual = leer();
const oyentes = new Set<() => void>();

export function aplicar(p: Prefs = actual) {
  const r = document.documentElement;
  r.dataset.tema = p.tema;
  r.dataset.tamano = p.tamano;
  r.classList.toggle("sin-animaciones", !p.animaciones);
  const a = ACENTOS.find((x) => x.id === p.acento) ?? ACENTOS[0];
  r.style.setProperty("--acento-claro", a.claro);
  r.style.setProperty("--acento-oscuro", a.oscuro);
  const oscuro = p.tema === "oscuro" || (p.tema === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", oscuro ? "#121315" : "#f6f6f4"));
}

export function cambiarPrefs(c: Partial<Prefs>) {
  actual = { ...actual, ...c, ver: { ...actual.ver, ...(c.ver || {}) } };
  localStorage.setItem(LS, JSON.stringify(actual));
  aplicar(actual);
  oyentes.forEach((f) => f());
}

export function usePrefs(): Prefs {
  return useSyncExternalStore((f) => { oyentes.add(f); return () => oyentes.delete(f); }, () => actual);
}

matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => aplicar());
