import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ACENTOS, cambiarPrefs, usePrefs, type Prefs } from "./prefs";
import { api, type Ajustes, type Item, type Persona, type Quien, type Estado, type Sesion, type Usuarios } from "./api";
import { CATEGORIAS, COLORES, CUANDO, GANAS, ORDEN_CUANDO, colorDe, cuandoDe, diasPara, faltan, dominio, euros, hace, inicial, resumen, senal, urlValida } from "./util";
import { Grafica, Mini } from "./Grafica";

const LS_C = "deseos.codigo", LS_YO = "deseos.yo";
const otro = (q: Quien): Quien => (q === "a" ? "b" : "a");
const msg = (e: unknown) => String((e as Error)?.message || e).replace(/^Error:\s*/, "");

function leerHash() {
  const m = location.hash.match(/c=([A-Za-z0-9_-]{16,})/);
  const i = location.hash.match(/inv=([a-f0-9]{48})/);
  if (m) localStorage.setItem(LS_C, m[1]);
  if (m || i) history.replaceState(null, "", location.pathname + location.search);
  return i ? i[1] : null;
}
const invInicial = leerHash();

export default function App() {
  const [inv, setInv] = useState<string | null>(invInicial);
  const [codigo, setCodigo] = useState<string | null>(() => localStorage.getItem(LS_C));
  const [yo, setYo] = useState<Quien | null>(() => localStorage.getItem(LS_YO) as Quien | null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [us, setUs] = useState<Usuarios | null>(null);
  const [fallo, setFallo] = useState(false);
  const [vuelta, setVuelta] = useState(0);

  const olvidar = () => { localStorage.removeItem(LS_C); localStorage.removeItem(LS_YO); setCodigo(null); setYo(null); setAj(null); setUs(null); };
  const entrar = (s: Sesion) => {
    localStorage.setItem(LS_C, s.token); localStorage.setItem(LS_YO, s.quien);
    setInv(null); setAj(null); setUs(null); setYo(s.quien); setCodigo(s.token);
  };
  const salir = () => { if (codigo) api.salir(codigo).catch(() => {}); olvidar(); };

  useEffect(() => {
    if (!codigo) return;
    let vivo = true;
    setFallo(false);
    Promise.all([api.ajustes(codigo), api.usuarios(codigo)])
      .then(([a, u]) => { if (vivo) { setAj(a); setUs(u); } })
      .catch((e) => { if (!vivo) return; if (/no existe/.test(msg(e))) olvidar(); else setFallo(true); });
    return () => { vivo = false; };
  }, [codigo, vuelta]);

  if (inv) return <Invitado inv={inv} onListo={entrar} onCancelar={() => setInv(null)} />;
  if (!codigo) return <Entrada onListo={entrar} />;
  if (fallo)
    return (
      <div className="centro"><div className="vacio"><h2>No se ha podido conectar</h2><button className="btn" onClick={() => setVuelta((v) => v + 1)}>Reintentar</button></div></div>
    );
  if (!aj || !us) return <div className="centro"><div className="cargando" /></div>;
  if (!yo) return <QuienEres aj={aj} onElegir={(q) => { localStorage.setItem(LS_YO, q); setYo(q); }} />;
  if (!us[yo]) return <CrearUsuario aj={aj} yo={yo} codigo={codigo} onListo={entrar} onVolver={() => { localStorage.removeItem(LS_YO); setYo(null); }} />;
  return <Principal codigo={codigo} yo={yo} aj={aj} setAj={setAj} us={us} setUs={setUs} salir={salir} />;
}

/* ---------------- Acceso ---------------- */
function Avatar({ p, tam = "sm", className = "" }: { p: Persona; tam?: "xs" | "sm" | "md" | "xl"; className?: string }) {
  return <span className={`avatar ${tam} ${className}`} style={{ background: colorDe(p.color) }} title={p.nombre}>{inicial(p.nombre)}</span>;
}

function Caja({ children }: { children: React.ReactNode }) {
  return (
    <div className="acceso">
      <motion.div className="acceso-caja" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
        <Logo />
        {children}
      </motion.div>
    </div>
  );
}

function Entrada({ onListo }: { onListo: (s: Sesion) => void }) {
  const [modo, setModo] = useState<"entrar" | "alta">("entrar");
  const [u, setU] = useState(""), [c, setC] = useState(""), [c2, setC2] = useState("");
  const [n1, setN1] = useState(""), [n2, setN2] = useState("");
  const [err, setErr] = useState(""), [env, setEnv] = useState(false);
  const alta = modo === "alta";
  const listo = u.trim() && c && (!alta || (n1.trim() && n2.trim() && c2));
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (alta && c !== c2) { setErr("Las contraseñas no coinciden"); return; }
    setEnv(true); setErr("");
    try {
      onListo(alta
        ? await api.alta(u, c, { a: { nombre: n1.trim(), color: COLORES[0] }, b: { nombre: n2.trim(), color: COLORES[1] } })
        : await api.entrar(u, c));
    } catch (x) { setErr(msg(x)); setEnv(false); }
  };
  const cambiar = (m: "entrar" | "alta") => { setModo(m); setErr(""); };
  return (
    <Caja>
      <h1>{alta ? "Crear cuenta" : "Iniciar sesión"}</h1>
      <form className="form" onSubmit={enviar}>
        {alta && (
          <div className="dos-col">
            <div><label className="et">Tu nombre</label><input className="campo" value={n1} maxLength={24} onChange={(e) => setN1(e.target.value)} /></div>
            <div><label className="et">Nombre de tu pareja</label><input className="campo" value={n2} maxLength={24} onChange={(e) => setN2(e.target.value)} /></div>
          </div>
        )}
        <label className="et">Usuario</label>
        <input className="campo" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={u} onChange={(e) => setU(e.target.value)} />
        <label className="et">Contraseña</label>
        <input className="campo" type="password" name="password" autoComplete={alta ? "new-password" : "current-password"} value={c} onChange={(e) => setC(e.target.value)} />
        {alta && <><label className="et">Repite la contraseña</label><input className="campo" type="password" autoComplete="new-password" value={c2} onChange={(e) => setC2(e.target.value)} /></>}
        {err && <div className="aviso-error">{err}</div>}
        <button className="btn grande ancho" disabled={!listo || env}>{env ? "Un momento…" : alta ? "Crear cuenta" : "Entrar"}</button>
      </form>
      <div className="cambio-modo">
        {alta ? <>¿Ya tienes cuenta? <button className="enlace" onClick={() => cambiar("entrar")}>Iniciar sesión</button></>
          : <>¿No tenéis cuenta? <button className="enlace" onClick={() => cambiar("alta")}>Crear cuenta</button></>}
      </div>
    </Caja>
  );
}

function FormUsuario({ boton, onEnviar }: { boton: string; onEnviar: (u: string, c: string) => Promise<void> }) {
  const [u, setU] = useState(""), [c, setC] = useState(""), [c2, setC2] = useState("");
  const [err, setErr] = useState(""), [env, setEnv] = useState(false);
  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (c !== c2) { setErr("Las contraseñas no coinciden"); return; }
    setEnv(true); setErr("");
    try { await onEnviar(u, c); } catch (x) { setErr(msg(x)); setEnv(false); }
  };
  return (
    <form className="form" onSubmit={enviar}>
      <label className="et">Usuario</label>
      <input className="campo" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={u} onChange={(e) => setU(e.target.value)} />
      <label className="et">Contraseña</label>
      <input className="campo" type="password" autoComplete="new-password" value={c} onChange={(e) => setC(e.target.value)} />
      <label className="et">Repite la contraseña</label>
      <input className="campo" type="password" autoComplete="new-password" value={c2} onChange={(e) => setC2(e.target.value)} />
      {err && <div className="aviso-error">{err}</div>}
      <button className="btn grande ancho" disabled={!u.trim() || !c || !c2 || env}>{env ? "Un momento…" : boton}</button>
    </form>
  );
}

function Invitado({ inv, onListo, onCancelar }: { inv: string; onListo: (s: Sesion) => void; onCancelar: () => void }) {
  const [d, setD] = useState<{ quien: Quien; ajustes: Ajustes } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { api.invitado(inv).then(setD).catch((e) => setErr(msg(e))); }, [inv]);
  if (err) return <Caja><h1>Invitación</h1><div className="aviso-error">{err}</div><button className="btn grande ancho" onClick={onCancelar}>Iniciar sesión</button></Caja>;
  if (!d) return <div className="centro"><div className="cargando" /></div>;
  const yo = d.ajustes[d.quien], el = d.ajustes[otro(d.quien)];
  return (
    <Caja>
      <h1>Hola, {yo.nombre}</h1>
      <p className="sub">Lista de deseos de {el.nombre} y {yo.nombre}</p>
      <FormUsuario boton="Crear mi usuario" onEnviar={async (u, c) => onListo(await api.registroInv(inv, u, c))} />
    </Caja>
  );
}

function CrearUsuario({ aj, yo, codigo, onListo, onVolver }: { aj: Ajustes; yo: Quien; codigo: string; onListo: (s: Sesion) => void; onVolver: () => void }) {
  return (
    <Caja>
      <h1>Crea tu usuario</h1>
      <p className="sub">{aj[yo].nombre}</p>
      <FormUsuario boton="Guardar y entrar" onEnviar={async (u, c) => onListo(await api.registro(codigo, yo, u, c))} />
      <div className="cambio-modo"><button className="enlace" onClick={onVolver}>No soy {aj[yo].nombre}</button></div>
    </Caja>
  );
}

function QuienEres({ aj, onElegir }: { aj: Ajustes; onElegir: (q: Quien) => void }) {
  return (
    <Caja>
      <h1>¿Quién eres?</h1>
      <div className="quien">
        {(["a", "b"] as Quien[]).map((q) => (
          <button key={q} className="quien-op" onClick={() => onElegir(q)}>
            <Avatar p={aj[q]} tam="md" />
            <b>{aj[q].nombre}</b>
          </button>
        ))}
      </div>
    </Caja>
  );
}

function Logo() {
  return (
    <div className="logo">
      <svg viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--tinta)" />
        <path d="M11 8.5h10a1 1 0 0 1 1 1v14.2l-6-3.9-6 3.9V9.5a1 1 0 0 1 1-1z" fill="var(--tarjeta)" />
      </svg>
      <span>Deseos</span>
    </div>
  );
}

/* ---------------- Principal ---------------- */
type Vista = Quien | "todo";
type Orden = "ganas" | "reciente" | "barato" | "caro" | "cuando" | "bajadas" | "az";
type Toast = { txt: string; accion?: { txt: string; fn: () => void } };

function Principal({ codigo, yo, aj, setAj, us, setUs, salir }: { codigo: string; yo: Quien; aj: Ajustes; setAj: (a: Ajustes) => void; us: Usuarios; setUs: (u: Usuarios) => void; salir: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [vista, setVista] = useState<Vista>(yo);
  const [estado, setEstado] = useState<Estado>("quiero");
  const [orden, setOrden] = useState<Orden>(() => (localStorage.getItem("deseos.orden") as Orden) || "ganas");
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const [cuando, setCuando] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [editando, setEditando] = useState<Partial<Item> | null>(null);
  const [ajustesAb, setAjustesAb] = useState(false);
  const [precioDe, setPrecioDe] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const prefs = usePrefs();
  const [ocultos, setOcultos] = useState<Set<string>>(new Set());
  const buscador = useRef<HTMLInputElement>(null);
  const [visto] = useState(() => localStorage.getItem("deseos.visto." + yo) ?? new Date().toISOString());
  useEffect(() => {
    const t = setTimeout(() => localStorage.setItem("deseos.visto." + yo, new Date().toISOString()), 4000);
    return () => clearTimeout(t);
  }, [yo]);
  const esNuevo = (i: Item) => i.dueno !== yo && !i.padre && i.creado > visto;
  const t0 = useRef<number>();

  const avisar = useCallback((txt: string, accion?: Toast["accion"]) => {
    setToast({ txt, accion }); clearTimeout(t0.current); t0.current = window.setTimeout(() => setToast(null), accion ? 5500 : 2600);
  }, []);

  const cargar = useCallback(async () => {
    try { setItems(await api.lista(codigo, yo)); } catch { /* reintenta luego */ }
  }, [codigo, yo]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    const mirar = () => {
      const m = location.hash.match(/item=([0-9a-f-]{36})/);
      if (m) { setAbierto(m[1]); history.replaceState(null, "", location.pathname + location.search); }
    };
    mirar(); addEventListener("hashchange", mirar);
    return () => removeEventListener("hashchange", mirar);
  }, []);
  const hayPendientes = items?.some((i) => i.pendiente) ?? false;
  useEffect(() => {
    const ms = hayPendientes ? 2500 : 20000;
    const id = setInterval(() => { if (document.visibilityState === "visible") cargar(); }, ms);
    const vis = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, [cargar, hayPendientes]);
  useEffect(() => { localStorage.setItem("deseos.orden", orden); }, [orden]);
  const [modo, setModo] = useState<"cuadricula" | "lista">(() => (localStorage.getItem("deseos.modo") as "lista") || "cuadricula");
  useEffect(() => { localStorage.setItem("deseos.modo", modo); }, [modo]);
  const algoAbierto = !!(abierto || editando || ajustesAb || precioDe);
  useEffect(() => {
    const pegar = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (algoAbierto || (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable))) return;
      const u = urlValida(e.clipboardData?.getData("text") ?? "");
      if (u) { e.preventDefault(); setEditando({ dueno: vista === "todo" ? yo : vista, url: u }); }
    };
    addEventListener("paste", pegar);
    return () => removeEventListener("paste", pegar);
  }, [algoAbierto, vista, yo]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (algoAbierto || e.metaKey || e.ctrlKey || e.altKey || (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT"))) return;
      if (e.key === "n" || e.key === "N") { e.preventDefault(); setEditando({ dueno: vista === "todo" ? yo : vista }); }
      else if (e.key === "/") { e.preventDefault(); buscador.current?.focus(); }
      else if (e.key === "1") setVista(yo); else if (e.key === "2") setVista(otro(yo)); else if (e.key === "3") setVista("todo");
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, [algoAbierto, vista, yo]);

  const limpio = (i: Item): Item => (i.dueno === yo ? { ...i, reservado_por: null } : i);
  const guardar = async (cambios: Partial<Item>, msg?: string) => {
    const it = limpio(await api.guardar(codigo, cambios));
    setItems((xs) => {
      const l = xs ?? [];
      return l.some((x) => x.id === it.id) ? l.map((x) => (x.id === it.id ? it : x)) : [it, ...l];
    });
    if (msg) avisar(msg);
    return it;
  };
  const hacerPrincipal = async (main: Item, x: Item) => {
    const { ganas, cuando, fecha, porque, categoria, estado: est, precio_objetivo, opciones } = main;
    await guardar({ id: x.id, padre: null, ganas, cuando, fecha, porque, categoria, estado: est, precio_objetivo, opciones });
    await guardar({ id: main.id, padre: x.id });
    for (const o of alts[main.id] ?? []) if (o.id !== x.id) await guardar({ id: o.id, padre: x.id });
    setAbierto(x.id); avisar("Ahora es la opción principal");
  };
  const borrarAlt = async (id: string) => {
    await api.borrar(codigo, id);
    setItems((xs) => (xs ?? []).filter((x) => x.id !== id));
    avisar("Alternativa borrada");
  };
  const borradoPendiente = useRef<Record<string, number>>({});
  const borrar = (id: string) => {
    setAbierto(null);
    setOcultos((o) => new Set(o).add(id));
    borradoPendiente.current[id] = window.setTimeout(async () => {
      delete borradoPendiente.current[id];
      try { await api.borrar(codigo, id); setItems((xs) => (xs ?? []).filter((x) => x.id !== id && x.padre !== id)); }
      catch { avisar("No se ha podido borrar"); }
      setOcultos((o) => { const n = new Set(o); n.delete(id); return n; });
    }, 5000);
    avisar("Borrado", { txt: "Deshacer", fn: () => {
      clearTimeout(borradoPendiente.current[id]); delete borradoPendiente.current[id];
      setOcultos((o) => { const n = new Set(o); n.delete(id); return n; });
      setToast(null);
    } });
  };
  useEffect(() => () => { for (const [id, t] of Object.entries(borradoPendiente.current)) { clearTimeout(t); api.borrar(codigo, id).catch(() => {}); } }, [codigo]);
  const mover = async (i: Item) => {
    const a = otro(i.dueno);
    await guardar({ id: i.id, dueno: a, reservado_por: null });
    for (const x of alts[i.id] ?? []) await guardar({ id: x.id, dueno: a });
    avisar(a === yo ? "Ahora está en tu lista" : `Ahora está en la lista de ${aj[a].nombre}`);
  };
  const duplicar = async (i: Item) => {
    const { titulo, url, imagen, tienda, descripcion, porque, cuando, fecha, ganas, categoria, opciones, precio_objetivo, dueno, precio } = i;
    const c: Partial<Item> = { titulo: titulo ? `${titulo} (copia)` : "", url, imagen, tienda, descripcion, porque, cuando, fecha, ganas, categoria, opciones, precio_objetivo, dueno };
    if (precio != null && (!url || i.precio_manual)) c.precio = precio;
    const n = await guardar(c, "Duplicado");
    setAbierto(n.id);
  };
  const textoLista = (q: Quien) => {
    const l = (items ?? []).filter((i) => !i.padre && i.dueno === q && i.estado === "quiero").sort((x, y) => y.ganas - x.ganas);
    return `Lista de deseos de ${aj[q].nombre}\n\n` + l.map((i) => {
      const p = textoPrecio(i, alts[i.id] ?? []);
      return `• ${i.titulo || "Sin nombre"}${p ? ` — ${p}` : ""}${i.opciones ? ` (${i.opciones})` : ""}${i.url ? `\n  ${i.url}` : ""}`;
    }).join("\n");
  };

  const alts = useMemo(() => {
    const m: Record<string, Item[]> = {};
    for (const x of items ?? []) if (x.padre) (m[x.padre] ??= []).push(x);
    for (const k in m) m[k].sort((a, b) => +new Date(a.creado) - +new Date(b.creado));
    return m;
  }, [items]);
  const rango = (i: Item) => rangoDe(i, alts[i.id]);
  const deVista = (items ?? []).filter((i) => !i.padre && !ocultos.has(i.id) && (vista === "todo" || i.dueno === vista));
  const cuenta = (e: Estado) => deVista.filter((i) => i.estado === e).length;
  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase();
    let l = deVista.filter((i) => i.estado === estado);
    if (cat) l = l.filter((i) => i.categoria === cat);
    if (cuando) l = l.filter((i) => i.cuando === cuando);
    if (q) l = l.filter((i) => [i.titulo, i.descripcion, i.porque, i.tienda, i.categoria, i.opciones].join(" ").toLowerCase().includes(q));
    const p = (i: Item) => rango(i)?.min ?? Infinity;
    const s = [...l];
    switch (orden) {
      case "ganas": s.sort((x, y) => y.ganas - x.ganas || +new Date(y.creado) - +new Date(x.creado)); break;
      case "reciente": s.sort((x, y) => +new Date(y.creado) - +new Date(x.creado)); break;
      case "barato": s.sort((x, y) => p(x) - p(y)); break;
      case "caro": s.sort((x, y) => (rango(y)?.max ?? -1) - (rango(x)?.max ?? -1)); break;
      case "cuando": s.sort((x, y) => (ORDEN_CUANDO[x.cuando] ?? 8) - (ORDEN_CUANDO[y.cuando] ?? 8) || (x.fecha ?? "9").localeCompare(y.fecha ?? "9")); break;
      case "az": s.sort((x, y) => (x.titulo || "").localeCompare(y.titulo || "", "es", { sensitivity: "base" })); break;
      case "bajadas": s.sort((x, y) => (senal(y)?.tipo === "baja" || senal(y)?.tipo === "minimo" || senal(y)?.tipo === "objetivo" ? 1 : 0) - (senal(x)?.tipo === "baja" || senal(x)?.tipo === "minimo" || senal(x)?.tipo === "objetivo" ? 1 : 0) || y.ganas - x.ganas); break;
    }
    return s;
  }, [deVista, estado, cat, cuando, busca, orden, alts]);

  const total = visibles.reduce((a, i) => a + (rango(i)?.min ?? 0), 0);
  const bajadas = deVista.filter((i) => i.estado === "quiero" && ["baja", "minimo", "objetivo"].includes(senal(i)?.tipo ?? "")).length;
  const catsUsadas = CATEGORIAS.filter((c) => deVista.some((i) => i.categoria === c.id && i.estado === estado));
  const cuandosUsados = CUANDO.filter((c) => deVista.some((i) => i.cuando === c.id && i.estado === estado));
  const sel = items?.find((i) => i.id === abierto) ?? null;

  return (
    <MotionConfig reducedMotion={prefs.animaciones ? "user" : "always"}>
    <div className={"app" + (prefs.ver.tienda ? "" : " sin-tienda") + (prefs.ver.ganas ? "" : " sin-ganas") + (prefs.ver.cuando ? "" : " sin-cuando") + (prefs.ver.grafica ? "" : " sin-grafica")}>
      <header className="cabecera">
        <div className="cabecera-fila">
          <Logo />
          <div className="pestanas" role="tablist">
            {([yo, otro(yo), "todo"] as Vista[]).map((v) => (
              <button key={v} role="tab" aria-selected={vista === v} className={"pestana" + (vista === v ? " activa" : "")} onClick={() => setVista(v)}>
                {vista === v && <motion.span layoutId="pestana-fondo" className="pestana-fondo" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                <span className="pestana-txt">
                  {v === "todo" ? "Juntos" : v === yo ? "Mis deseos" : aj[v].nombre}
                  {v === otro(yo) && (items ?? []).some((i) => esNuevo(i) && i.estado === "quiero") && <span className="punto-nuevo" aria-label="Novedades" />}
                </span>
              </button>
            ))}
          </div>
          <button className="boton-yo" onClick={() => setAjustesAb(true)} aria-label="Ajustes"><Avatar p={aj[yo]} tam="md" /></button>
        </div>
      </header>

      <main className="contenido">
        <section className="resumen-fila">
          <div className="dato"><span className="dato-num">{cuenta("quiero")}</span><span className="dato-txt">deseos</span></div>
          <div className="dato"><span className="dato-num">{euros(total, "EUR", false)}</span><span className="dato-txt">en total</span></div>
          {bajadas > 0 && (
            <button className={"dato dato-bajada" + (orden === "bajadas" ? " activo" : "")} onClick={() => setOrden(orden === "bajadas" ? "ganas" : "bajadas")}>
              <span className="dato-num">↓ {bajadas}</span><span className="dato-txt">han bajado</span>
            </button>
          )}
        </section>

        <section className="herramientas">
          <div className="buscador">
            <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input ref={buscador} value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" onKeyDown={(e) => e.key === "Escape" && (setBusca(""), e.currentTarget.blur())} />
            {busca && <button className="x" onClick={() => setBusca("")} aria-label="Borrar búsqueda">×</button>}
          </div>
          <select className="orden" value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Ordenar">
            <option value="ganas">Más ganas</option>
            <option value="reciente">Más recientes</option>
            <option value="cuando">Por fecha</option>
            <option value="barato">Más baratos</option>
            <option value="caro">Más caros</option>
            <option value="bajadas">Bajadas de precio</option>
            <option value="az">De la A a la Z</option>
          </select>
          <div className="modo" role="group" aria-label="Vista">
            <button className={modo === "cuadricula" ? "activo" : ""} onClick={() => setModo("cuadricula")} aria-label="Cuadrícula" title="Cuadrícula">
              <svg viewBox="0 0 24 24" aria-hidden><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></svg>
            </button>
            <button className={modo === "lista" ? "activo" : ""} onClick={() => setModo("lista")} aria-label="Lista" title="Lista">
              <svg viewBox="0 0 24 24" aria-hidden><rect x="4" y="5" width="16" height="4" rx="1.5" /><rect x="4" y="10.5" width="16" height="4" rx="1.5" /><rect x="4" y="16" width="16" height="4" rx="1.5" /></svg>
            </button>
          </div>
        </section>

        <div className="segmentos">
          {([["quiero", "Lo queremos"], ["conseguido", "Conseguidos"], ["descartado", "Descartados"]] as [Estado, string][]).map(([e, t]) => (
            <button key={e} className={"segmento" + (estado === e ? " activo" : "")} onClick={() => setEstado(e)}>
              {e === "quiero" && vista !== "todo" ? (vista === yo ? "Lo quiero" : "Lo quiere") : t}<span className="contador">{cuenta(e)}</span>
            </button>
          ))}
        </div>

        {(catsUsadas.length > 1 || cuandosUsados.length > 1 || cat || cuando) && (
          <div className="chips-scroll">
            {cuandosUsados.length > 1 && cuandosUsados.map((c) => (
              <button key={c.id} className={"chip" + (cuando === c.id ? " activo" : "")} onClick={() => setCuando(cuando === c.id ? null : c.id)}>{c.txt}</button>
            ))}
            {cuandosUsados.length > 1 && catsUsadas.length > 1 && <span className="separador" />}
            {catsUsadas.length > 1 && catsUsadas.map((c) => (
              <button key={c.id} className={"chip" + (cat === c.id ? " activo" : "")} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.id}</button>
            ))}
          </div>
        )}

        {items === null ? (
          <div className={"rejilla " + modo}>{[0, 1, 2, 3].map((k) => <div key={k} className="tarjeta esqueleto" />)}</div>
        ) : visibles.length === 0 ? (
          <Vacio estado={estado} buscando={!!(busca || cat || cuando)} propia={vista === yo} nombre={vista !== "todo" ? aj[vista].nombre : ""} onAnadir={() => setEditando({ dueno: vista === "todo" ? yo : vista })}
            invitar={estado === "quiero" && !busca && !cat && !cuando && !us[otro(yo)] ? aj[otro(yo)].nombre : null} onInvitar={() => setAjustesAb(true)} />
        ) : (
          <motion.div key={`${vista}-${estado}`} className={"rejilla " + modo} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}>
            <AnimatePresence initial={false}>
              {visibles.map((i, n) => (
                <Tarjeta key={i.id} n={n} i={i} alts={alts[i.id] ?? []} nuevo={esNuevo(i)} aj={aj} yo={yo} mostrarDueno={vista === "todo"} onAbrir={() => setAbierto(i.id)}
                  onEditar={() => setEditando(i)} onPrecio={() => setPrecioDe(i.id)} onGuardar={guardar} onBorrar={() => borrar(i.id)}
                  onMover={() => mover(i)} onDuplicar={() => duplicar(i)} nombreOtro={aj[otro(i.dueno)].nombre} esMio={otro(i.dueno) !== yo} />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </main>

      <motion.button className="fab" whileTap={{ scale: 0.94 }} onClick={() => setEditando({ dueno: vista === "todo" ? yo : vista })}>
        <span className="fab-mas">+</span> Añadir
      </motion.button>

      <AnimatePresence>
        {sel && (
          <Hoja key="ficha" onCerrar={() => setAbierto(null)} ancha>
            <Ficha i={sel} alts={alts[sel.id] ?? []} aj={aj} yo={yo} codigo={codigo} onPrecioDe={setPrecioDe} onBorrarAlt={borrarAlt} onHacerPrincipal={(x) => hacerPrincipal(sel, x)}
              onEditar={() => { setEditando(sel); }} onPrecio={() => setPrecioDe(sel.id)}
              onGuardar={guardar} onBorrar={() => borrar(sel.id)} avisar={avisar} recargar={cargar} />
          </Hoja>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {editando && (
          <Hoja key="editor" onCerrar={() => setEditando(null)} encima>
            <Editor inicial={editando} aj={aj} yo={yo}
              onCancelar={() => setEditando(null)}
              onGuardar={async (c) => {
                const nuevo = !c.id;
                const it = await guardar(c, nuevo ? "¡Deseo guardado!" : "Guardado");
                setEditando(null);
                if (nuevo) { setVista(it.dueno === yo ? yo : it.dueno); setEstado("quiero"); }
              }} />
          </Hoja>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {ajustesAb && (
          <Hoja key="ajustes" onCerrar={() => setAjustesAb(false)}>
            <AjustesVista aj={aj} yo={yo} us={us} codigo={codigo} avisar={avisar} textoLista={textoLista}
              onGuardar={async (n) => { setAj(await api.ajustes(codigo, n)); avisar("Guardado"); }}
              recargarUs={async () => setUs(await api.usuarios(codigo))} salir={salir} />
          </Hoja>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {precioDe && items?.find((x) => x.id === precioDe) && (
          <Hoja key="precio" onCerrar={() => setPrecioDe(null)} encima>
            <PrecioVista i={items.find((x) => x.id === precioDe)!} onCerrar={() => setPrecioDe(null)}
              onGuardar={async (c, m) => { await guardar(c, m); setPrecioDe(null); }} />
          </Hoja>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div key={toast.txt} className="toast" role="status" initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: "spring", stiffness: 520, damping: 34 }}>
            <span>{toast.txt}</span>
            {toast.accion && <button className="toast-accion" onClick={toast.accion.fn}>{toast.accion.txt}</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </MotionConfig>
  );
}

function Vacio({ estado, buscando, propia, nombre, onAnadir, invitar, onInvitar }: { estado: Estado; buscando: boolean; propia: boolean; nombre: string; onAnadir: () => void; invitar: string | null; onInvitar: () => void }) {
  let t = "Todavía no hay deseos";
  if (buscando) t = "No hay nada con esos filtros";
  else if (estado === "conseguido") t = "Aún no habéis conseguido nada";
  else if (estado === "descartado") t = "Nada descartado";
  else if (!propia && nombre) t = `${nombre} aún no ha añadido deseos`;
  return (
    <motion.div className="vacio" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <h2>{t}</h2>
      {estado === "quiero" && !buscando && (
        <div className="acciones centradas">
          <button className="btn grande" onClick={onAnadir}>Añadir un deseo</button>
          {invitar && <button className="btn grande suave" onClick={onInvitar}>Invitar a {invitar}</button>}
        </div>
      )}
    </motion.div>
  );
}

/* ---------------- Tarjeta ---------------- */
function Foto({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  const [mal, setMal] = useState(false);
  useEffect(() => setMal(false), [src]);
  if (!src || mal) return <div className={"foto-vacia " + (className ?? "")}><svg viewBox="0 0 24 24" aria-hidden><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="M20.5 16l-5-5-8 8.5" /></svg></div>;
  return <img className={className} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setMal(true)} />;
}

function Tarjeta({ n, i, alts, nuevo, aj, yo, mostrarDueno, onAbrir, onEditar, onPrecio, onGuardar, onBorrar, onMover, onDuplicar, nombreOtro, esMio }: {
  n: number; onMover: () => void; onDuplicar: () => void; nombreOtro: string; esMio: boolean; i: Item; alts: Item[]; nuevo: boolean; aj: Ajustes; yo: Quien; mostrarDueno: boolean; onAbrir: () => void; onEditar: () => void; onPrecio: () => void;
  onGuardar: (c: Partial<Item>, msg?: string) => Promise<Item>; onBorrar: () => void;
}) {
  const s = senal(i);
  const c = cuandoDe(i.cuando);
  const dueno = aj[i.dueno];
  return (
    <motion.div layout="position" className="tarjeta" role="button" tabIndex={0} onClick={onAbrir} onKeyDown={(e) => e.key === "Enter" && onAbrir()}
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.2, 0.8, 0.2, 1], delay: Math.min(n, 12) * 0.025 } }}
      exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.16 } }}>
      <div className="tarjeta-foto">
        {i.pendiente && !i.imagen ? <div className="foto-buscando"><div className="brillo" /><span>Buscando foto y precio…</span></div> : <Foto src={i.imagen ?? alts.find((x) => x.imagen)?.imagen ?? null} alt={i.titulo} />}
        {mostrarDueno && <Avatar p={dueno} tam="sm" className="en-foto" />}
        {i.reservado_por === yo && i.dueno !== yo && <span className="cinta">Lo regalo yo</span>}
        {i.reservado_por && i.reservado_por !== yo && i.dueno !== yo && <span className="cinta otra">Reservado</span>}
        {s && <span className={"senal " + s.tipo}>{s.tipo === "sube" ? "↑" : s.tipo === "objetivo" ? "●" : "↓"} {s.txt}</span>}
      </div>
      <Menu i={i} onEditar={onEditar} onPrecio={onPrecio} onGuardar={onGuardar} onBorrar={onBorrar} onMover={onMover} onDuplicar={onDuplicar} textoMover={esMio ? "Pasar a mi lista" : `Pasar a la lista de ${nombreOtro}`} />
      <div className="tarjeta-cuerpo">
        <div className="tarjeta-tienda">{nuevo && <span className="etiqueta-nuevo">Nuevo</span>}{alts.length ? `${alts.length + 1} opciones` : i.tienda || dominio(i.url) || i.categoria || ""}</div>
        <div className="tarjeta-titulo">{i.titulo || (i.pendiente ? "…" : "Sin nombre")}</div>
        <div className="tarjeta-pie">
          <div className="precio-fila">
            <span className="precio">{textoPrecio(i, alts)}</span>
            <Mini puntos={i.historial} color={colorDe(dueno.color)} />
          </div>
          <div className="meta-fila">
            <Corazones n={i.ganas} peque />
            <span className="cuando-mini">{i.cuando === "fecha" && i.fecha ? new Date(i.fecha).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : c.txt}{(() => { const d = diasPara(i.cuando, i.fecha, dueno.cumple, aj.aniversario); return d !== null && d >= 0 && d <= 60 ? <b className={d <= 14 ? "pronto" : ""}> · {faltan(d)}</b> : null; })()}</span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function Menu({ i, onEditar, onPrecio, onGuardar, onBorrar, onMover, onDuplicar, textoMover }: { onMover: () => void; onDuplicar: () => void; textoMover: string; i: Item; onEditar: () => void; onPrecio: () => void; onGuardar: (c: Partial<Item>, msg?: string) => Promise<Item>; onBorrar: () => void }) {
  const [ab, setAb] = useState(false);
  const [conf, setConf] = useState(false);
  const [izq, setIzq] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ab) { setConf(false); return; }
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAb(false); };
    addEventListener("pointerdown", fuera);
    return () => removeEventListener("pointerdown", fuera);
  }, [ab]);
  const hacer = (f: () => void) => (e: React.MouseEvent) => { e.stopPropagation(); setAb(false); f(); };
  return (
    <div className="menu" ref={caja} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <button className="menu-boton" aria-label="Opciones" aria-expanded={ab} onClick={(e) => { setIzq(e.currentTarget.getBoundingClientRect().right < 230); setAb(!ab); }}>
        <svg viewBox="0 0 24 24" aria-hidden><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
      </button>
      <AnimatePresence>
        {ab && (
          <motion.div className={"menu-lista" + (izq ? " izq" : "")} role="menu" initial={{ opacity: 0, y: -4, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.97 }} transition={{ duration: 0.13 }}>
            <button role="menuitem" onClick={hacer(onEditar)}>Editar</button>
            <button role="menuitem" onClick={hacer(onPrecio)}>Cambiar precio</button>
            <button role="menuitem" onClick={hacer(onDuplicar)}>Duplicar</button>
            <button role="menuitem" onClick={hacer(onMover)}>{textoMover}</button>
            {i.estado === "quiero" ? <>
              <button role="menuitem" onClick={hacer(() => onGuardar({ id: i.id, estado: "conseguido" }, "Marcado como conseguido"))}>Marcar como conseguido</button>
              <button role="menuitem" onClick={hacer(() => onGuardar({ id: i.id, estado: "descartado" }, "Descartado"))}>Descartar</button>
            </> : <button role="menuitem" onClick={hacer(() => onGuardar({ id: i.id, estado: "quiero" }, "De vuelta a la lista"))}>Volver a la lista</button>}
            {i.url && <a role="menuitem" href={i.url} target="_blank" rel="noopener noreferrer" onClick={() => setAb(false)}>Abrir en la tienda</a>}
            <div className="menu-sep" />
            {conf
              ? <button role="menuitem" className="peligro-txt fuerte" onClick={hacer(onBorrar)}>Sí, borrar</button>
              : <button role="menuitem" className="peligro-txt" onClick={(e) => { e.stopPropagation(); setConf(true); }}>Borrar</button>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function rangoDe(i: Item, alts?: Item[]) {
  const ps = [i, ...(alts ?? [])].map((x) => x.precio).filter((x): x is number => x != null);
  return ps.length ? { min: Math.min(...ps), max: Math.max(...ps) } : null;
}
function textoPrecio(i: Item, alts: Item[]) {
  const r = rangoDe(i, alts);
  if (!r) return i.pendiente || alts.some((a) => a.pendiente) ? "…" : "";
  if (r.max - r.min < 0.01) return euros(r.min, i.moneda);
  return `${euros(r.min, i.moneda, r.min % 1 !== 0)} – ${euros(r.max, i.moneda, r.max % 1 !== 0)}`;
}

function Alternativas({ i, alts, onGuardar, onPrecioDe, onBorrarAlt, onHacerPrincipal }: {
  i: Item; alts: Item[]; onHacerPrincipal: (x: Item) => Promise<void>; onGuardar: (c: Partial<Item>, msg?: string) => Promise<Item>; onPrecioDe: (id: string) => void; onBorrarAlt: (id: string) => Promise<void>;
}) {
  const [nuevo, setNuevo] = useState(false);
  const [texto, setTexto] = useState("");
  const [env, setEnv] = useState(false);
  const [borrando, setBorrando] = useState<string | null>(null);
  const r = rangoDe(i, alts);
  const anadir = async () => {
    const t = texto.trim(); if (!t) return;
    const u = urlValida(t);
    setEnv(true);
    try {
      await onGuardar(u ? { padre: i.id, dueno: i.dueno, url: u } : { padre: i.id, dueno: i.dueno, titulo: t }, "Alternativa añadida");
      setTexto(""); setNuevo(false);
    } finally { setEnv(false); }
  };
  const fila = (x: Item, principal: boolean) => (
    <div className="alt" key={x.id}>
      <div className="alt-foto">{x.pendiente && !x.imagen ? <div className="foto-buscando"><div className="brillo" /></div> : <Foto src={x.imagen} alt={x.titulo} />}</div>
      <div className="alt-txt">
        <div className="alt-tienda">{x.tienda || dominio(x.url) || (principal ? "Principal" : "")}{r && r.max - r.min >= 0.01 && x.precio === r.min && <span className="alt-barato">Más barato</span>}</div>
        <div className="alt-titulo">{x.titulo || (x.pendiente ? "Buscando…" : "Sin nombre")}</div>
      </div>
      <div className="alt-der">
        <button className="alt-precio" onClick={() => onPrecioDe(x.id)} title="Cambiar precio">{x.precio != null ? euros(x.precio, x.moneda) : x.pendiente ? "…" : "Poner precio"}</button>
        <div className="alt-acciones">
          {x.url && <a className="enlace" href={x.url} target="_blank" rel="noopener noreferrer">Ver</a>}
          {!principal && <button className="enlace" onClick={() => onHacerPrincipal(x)}>Principal</button>}
          {!principal && (borrando === x.id
            ? <button className="enlace peligro-txt" onClick={() => onBorrarAlt(x.id)}>Sí, borrar</button>
            : <button className="enlace peligro-txt" onClick={() => setBorrando(x.id)}>Borrar</button>)}
        </div>
      </div>
    </div>
  );
  return (
    <div className="bloque">
      <div className="bloque-cab">
        <h3>Alternativas{alts.length ? ` · ${alts.length + 1}` : ""}</h3>
        {r && alts.length > 0 && <span className="rango">{r.max - r.min < 0.01 ? euros(r.min, i.moneda) : `${euros(r.min, i.moneda)} – ${euros(r.max, i.moneda)}`}</span>}
      </div>
      {alts.length > 0 && <div className="alts">{fila(i, true)}{alts.map((x) => fila(x, false))}</div>}
      {nuevo ? (
        <div className="caja-enlace">
          <input className="campo" autoFocus value={texto} placeholder="Enlace o nombre" onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => e.key === "Enter" && anadir()} />
          <button className="btn" disabled={!texto.trim() || env} onClick={anadir}>Añadir</button>
        </div>
      ) : (
        <button className="enlace" onClick={() => setNuevo(true)}>+ Añadir alternativa</button>
      )}
    </div>
  );
}

function Corazones({ n, peque, onCambiar }: { n: number; peque?: boolean; onCambiar?: (n: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const v = hover ?? n;
  return (
    <span className={"ganas" + (peque ? " peque" : "") + (onCambiar ? " editable" : "")} onMouseLeave={() => setHover(null)} aria-label={`${n} de 5: ${GANAS[n]}`} title={GANAS[n]}>
      {[1, 2, 3, 4, 5].map((k) => (
        <span key={k} className={"punto" + (k <= v ? " lleno" : "")} role={onCambiar ? "button" : undefined}
          onMouseEnter={() => onCambiar && setHover(k)} onClick={(e) => { if (onCambiar) { e.stopPropagation(); onCambiar(k); } }} />
      ))}
    </span>
  );
}

/* ---------------- Hoja (panel) ---------------- */
function Hoja({ children, onCerrar, encima, ancha }: { children: React.ReactNode; onCerrar: () => void; encima?: boolean; ancha?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    addEventListener("keydown", k);
    document.body.classList.add("sin-scroll");
    return () => { removeEventListener("keydown", k); document.body.classList.remove("sin-scroll"); };
  }, [onCerrar]);
  return (
    <motion.div className={"velo" + (encima ? " encima" : "")} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onCerrar}>
      <motion.div className={"hoja" + (ancha ? " ancha" : "")} onClick={(e) => e.stopPropagation()}
        initial={{ y: "100%", opacity: 0.6 }} animate={{ y: 0, opacity: 1 }} exit={{ y: "100%", opacity: 0.6 }}
        transition={{ type: "spring", stiffness: 380, damping: 36 }}>
        <button className="hoja-cerrar" onClick={onCerrar} aria-label="Cerrar">×</button>
        <div className="hoja-asa" />
        {children}
      </motion.div>
    </motion.div>
  );
}

/* ---------------- Ficha ---------------- */
function Ficha({ i, alts, aj, yo, codigo, onEditar, onPrecio, onPrecioDe, onBorrarAlt, onHacerPrincipal, onGuardar, onBorrar, avisar, recargar }: {
  i: Item; alts: Item[]; onHacerPrincipal: (x: Item) => Promise<void>; onPrecioDe: (id: string) => void; onBorrarAlt: (id: string) => Promise<void>; aj: Ajustes; yo: Quien; codigo: string; onEditar: () => void; onPrecio: () => void;
  onGuardar: (c: Partial<Item>, msg?: string) => Promise<Item>; onBorrar: () => void; avisar: (t: string) => void; recargar: () => void;
}) {
  const dueno = aj[i.dueno];
  const mio = i.dueno === yo;
  const r = resumen(i);
  const s = senal(i);
  const c = cuandoDe(i.cuando);
  const [confirmar, setConfirmar] = useState(false);
  const [mirando, setMirando] = useState(false);
  const revisar = async () => { setMirando(true); await api.revisar(codigo, i.id); avisar("Mirando el precio…"); setTimeout(() => { recargar(); setMirando(false); }, 6000); };

  return (
    <div className="ficha">
      <div className="ficha-foto">
        {i.pendiente && !i.imagen ? <div className="foto-buscando"><div className="brillo" /><span>Buscando foto y precio…</span></div> : <Foto src={i.imagen ?? alts.find((x) => x.imagen)?.imagen ?? null} alt={i.titulo} />}
      </div>
      <div className="ficha-cuerpo">
        <div className="ficha-dueno"><Avatar p={dueno} tam="xs" />{mio ? "Tu deseo" : `Deseo de ${dueno.nombre}`}{i.categoria && <span className="chip mini">{i.categoria}</span>}</div>
        <h2 className="ficha-titulo">{i.titulo || "Sin nombre"}</h2>

        <div className="ficha-precio">
          <div>
            <div className="precio grande">{i.precio != null ? euros(i.precio, i.moneda) : i.pendiente ? "Buscando…" : "Sin precio"}</div>
            <div className="ficha-tienda">{i.tienda ? `en ${i.tienda}` : ""}{i.precio_manual ? `${i.tienda ? " · " : ""}precio puesto a mano` : ""} <button className="enlace" onClick={onPrecio}>Cambiar</button></div>
          </div>
          {s && <span className={"senal suelta " + s.tipo}>{s.tipo === "sube" ? "↑" : s.tipo === "objetivo" ? "●" : "↓"} {s.txt}</span>}
          {i.url && <a className="btn" href={i.url} target="_blank" rel="noopener noreferrer">Ver en la tienda</a>}
        </div>

        <Alternativas i={i} alts={alts} onHacerPrincipal={onHacerPrincipal} onGuardar={onGuardar} onPrecioDe={onPrecioDe} onBorrarAlt={onBorrarAlt} />

        {i.error && !i.pendiente && (
          <div className="aviso-suave">{i.error}{i.url && <button className="enlace" onClick={revisar} disabled={mirando}>Reintentar</button>}</div>
        )}

        {r && (
          <div className="bloque">
            <div className="bloque-cab">
              <h3>Histórico de precio</h3>
              {i.url && <button className="enlace" onClick={revisar} disabled={mirando || i.pendiente}>{mirando || i.pendiente ? "Mirando…" : "Mirar ahora"}</button>}
            </div>
            {r.puntos >= 2 ? (
              <>
                <Grafica puntos={i.historial} moneda={i.moneda} color={colorDe(dueno.color)} objetivo={i.precio_objetivo} />
                <div className="stats">
                  <div><span>Mínimo</span><b>{euros(r.min, i.moneda)}</b></div>
                  <div><span>Media</span><b>{euros(r.media, i.moneda)}</b></div>
                  <div><span>Máximo</span><b>{euros(r.max, i.moneda)}</b></div>
                </div>
                <p className="orientativo">
                  {r.max - r.min < 0.01 ? `Siempre a ${euros(r.min, i.moneda)} desde ${new Date(r.desde).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}`
                    : `Suele costar entre ${euros(r.min, i.moneda)} y ${euros(r.max, i.moneda)}`}
                  {i.precio != null && r.max - r.min >= 0.01 && (i.precio <= r.min + (r.max - r.min) * 0.2 ? " · ahora está barato" : i.precio >= r.max - (r.max - r.min) * 0.2 ? " · ahora está caro" : "")}
                </p>
              </>
            ) : (
              <p className="orientativo">{euros(r.min, i.moneda)} · {hace(r.desde)}</p>
            )}
          </div>
        )}

        <div className="detalles">
          <div className="detalle"><span className="detalle-et">Ganas</span><span className="detalle-val"><Corazones n={i.ganas} onCambiar={(n) => onGuardar({ id: i.id, ganas: n })} /> <em>{GANAS[i.ganas]}</em></span></div>
          <div className="detalle"><span className="detalle-et">Cuándo</span><span className="detalle-val">{i.cuando === "fecha" && i.fecha ? new Date(i.fecha).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : c.txt}{(() => { const d = diasPara(i.cuando, i.fecha, dueno.cumple, aj.aniversario); return d !== null && d >= 0 ? <em>{d <= 1 ? faltan(d) : `faltan ${faltan(d)}`}</em> : null; })()}</span></div>
          <div className="detalle"><span className="detalle-et">Avisar si baja de</span><span className="detalle-val">{i.precio_objetivo != null ? euros(i.precio_objetivo, i.moneda) : "—"}<button className="enlace" onClick={onPrecio}>Cambiar</button></span></div>
          {i.opciones && <div className="detalle"><span className="detalle-et">Talla, color…</span><span className="detalle-val">{i.opciones}</span></div>}
        </div>

        {i.porque && <div className="nota porque"><span className="nota-et">Por qué lo quiero</span><p>{i.porque}</p></div>}
        {i.descripcion && <div className="nota"><span className="nota-et">Descripción</span><p>{i.descripcion}</p></div>}

        {!mio && i.estado === "quiero" && (
          <div className="regalo">
            {i.reservado_por === yo ? (
              <button className="btn regalo-btn hecho" onClick={() => onGuardar({ id: i.id, reservado_por: null }, "Ya no está reservado")}>Lo regalo yo · deshacer</button>
            ) : i.reservado_por ? (
              <div className="aviso-suave">Ya está reservado</div>
            ) : (
              <button className="btn regalo-btn" onClick={() => onGuardar({ id: i.id, reservado_por: yo }, "Reservado en secreto")}>Se lo regalo yo</button>
            )}
          </div>
        )}

        <div className="acciones">
          {i.estado === "quiero" ? (
            <>
              <button className="btn suave" onClick={() => onGuardar({ id: i.id, estado: "conseguido" }, "Marcado como conseguido")}>Conseguido</button>
              <button className="btn suave" onClick={() => onGuardar({ id: i.id, estado: "descartado" }, "Descartado")}>Descartar</button>
            </>
          ) : (
            <button className="btn suave" onClick={() => onGuardar({ id: i.id, estado: "quiero" }, "De vuelta a la lista")}>Volver a la lista</button>
          )}
          <button className="btn suave" onClick={onEditar}>Editar</button>
          <button className="btn suave" onClick={onPrecio}>Cambiar precio</button>
          {confirmar
            ? <button className="btn peligro" onClick={onBorrar}>Sí, borrar</button>
            : <button className="btn suave peligro-txt" onClick={() => setConfirmar(true)}>Borrar</button>}
        </div>
        <div className="pie-ficha">Añadido {hace(i.creado)}{i.revisado ? ` · precio mirado ${hace(i.revisado)}` : ""}</div>
      </div>
    </div>
  );
}

/* ---------------- Editor ---------------- */
function Editor({ inicial, aj, yo, onGuardar, onCancelar }: { inicial: Partial<Item>; aj: Ajustes; yo: Quien; onGuardar: (c: Partial<Item>) => Promise<void>; onCancelar: () => void }) {
  const nuevo = !inicial.id;
  const [f, setF] = useState<Partial<Item>>({ ganas: 3, cuando: "algun-dia", categoria: "", ...inicial });
  const [paso, setPaso] = useState<"enlace" | "datos">(nuevo ? "enlace" : "datos");
  const [enlace, setEnlace] = useState(inicial.url ?? "");
  const [guardando, setGuardando] = useState(false);
  const [err, setErr] = useState("");
  const [mas, setMas] = useState(!nuevo && !!(inicial.opciones || inicial.precio_objetivo || inicial.descripcion));
  const set = <K extends keyof Item>(k: K, v: Item[K] | null) => setF((x) => ({ ...x, [k]: v }));
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (paso === "enlace") setTimeout(() => inp.current?.focus(), 250); }, [paso]);

  const pegar = async () => {
    try { const t = await navigator.clipboard.readText(); const u = urlValida(t); if (u) { setEnlace(u); } } catch { inp.current?.focus(); }
  };
  const seguirConEnlace = () => {
    const u = urlValida(enlace);
    if (!u) { setErr("Eso no parece un enlace"); return; }
    setErr(""); set("url", u); setPaso("datos");
  };
  const enviar = async () => {
    setGuardando(true); setErr("");
    const c: Partial<Item> = { ...f };
    if (!c.id) delete c.id;
    delete (c as Record<string, unknown>).historial;
    delete (c as Record<string, unknown>).reservado_por;
    for (const k of ["pendiente", "error", "revisado", "creado", "actualizado", "estado"] as const) delete (c as Record<string, unknown>)[k];
    if (!nuevo && c.precio === inicial.precio) delete c.precio;
    try { await onGuardar(c); } catch (e) { setErr(String((e as Error).message)); setGuardando(false); }
  };

  if (paso === "enlace")
    return (
      <div className="editor">
        <h2 className="editor-titulo">Nuevo deseo</h2>
        <div className="para-quien">
          {(["a", "b"] as Quien[]).map((q) => (
            <button key={q} className={"para-op" + (f.dueno === q ? " activo" : "")} onClick={() => set("dueno", q)}>
              <Avatar p={aj[q]} tam="xs" />{q === yo ? "Para mí" : `Para ${aj[q].nombre}`}
            </button>
          ))}
        </div>
        <div className="caja-enlace">
          <input ref={inp} className="campo grande" inputMode="url" value={enlace} placeholder="Pega aquí el enlace" onChange={(e) => setEnlace(e.target.value)} onKeyDown={(e) => e.key === "Enter" && seguirConEnlace()} />
          <button className="btn suave" onClick={pegar}>Pegar</button>
        </div>
        {err && <div className="aviso-error">{err}</div>}
        <button className="btn grande ancho" disabled={!enlace.trim()} onClick={seguirConEnlace}>Seguir</button>
        <button className="enlace centrado" onClick={() => { set("url", null); setPaso("datos"); }}>No tiene enlace</button>
      </div>
    );

  return (
    <div className="editor">
      <h2 className="editor-titulo">{nuevo ? "Nuevo deseo" : "Editar deseo"}</h2>
      {f.url && <div className="enlace-puesto"><span>{dominio(f.url)}</span><button className="enlace" onClick={() => setPaso("enlace")}>Cambiar</button></div>}

      <label className="et">Qué es</label>
      <input className="campo" value={f.titulo ?? ""} placeholder="Nombre" maxLength={300} onChange={(e) => set("titulo", e.target.value)} />

      <label className="et">Ganas</label>
      <div className="ganas-edit">
        <Corazones n={f.ganas ?? 3} onCambiar={(n) => set("ganas", n)} />
        <span className="ganas-txt">{GANAS[f.ganas ?? 3]}</span>
      </div>

      <label className="et">Para cuándo</label>
      <div className="chips-wrap">
        {CUANDO.map((c) => <button key={c.id} className={"chip" + (f.cuando === c.id ? " activo" : "")} onClick={() => set("cuando", c.id)}>{c.txt}</button>)}
      </div>
      {f.cuando === "fecha" && <input type="date" className="campo fecha" value={f.fecha ?? ""} onChange={(e) => set("fecha", e.target.value)} />}

      <label className="et">Por qué lo quieres</label>
      <textarea className="campo" rows={2} value={f.porque ?? ""} placeholder="Para el viaje, porque el mío está roto…" maxLength={2000} onChange={(e) => set("porque", e.target.value)} />

      {!nuevo || !f.url ? <>
        <label className="et">Precio</label>
        <input className="campo" inputMode="decimal" value={f.precio ?? ""} placeholder="€" onChange={(e) => set("precio", (e.target.value.replace(",", ".") as unknown as number) || null)} />
      </> : null}

      <label className="et">Categoría</label>
      <div className="chips-wrap">
        {CATEGORIAS.map((c) => <button key={c.id} className={"chip" + (f.categoria === c.id ? " activo" : "")} onClick={() => set("categoria", f.categoria === c.id ? "" : c.id)}>{c.id}</button>)}
      </div>

      {!mas ? (
        <button className="enlace" onClick={() => setMas(true)}>+ Más opciones</button>
      ) : (
        <>
          <div className="dos-col">
            <div>
              <label className="et">Talla, color, modelo</label>
              <input className="campo" value={f.opciones ?? ""} placeholder="M, azul…" maxLength={300} onChange={(e) => set("opciones", e.target.value)} />
            </div>
            <div>
              <label className="et">Avisar si baja de</label>
              <input className="campo" inputMode="decimal" value={f.precio_objetivo ?? ""} placeholder="€" onChange={(e) => set("precio_objetivo", (e.target.value.replace(",", ".") as unknown as number) || null)} />
            </div>
          </div>
          <label className="et">Descripción</label>
          <textarea className="campo" rows={3} value={f.descripcion ?? ""}  maxLength={2000} onChange={(e) => set("descripcion", e.target.value)} />
          <label className="et">Foto (enlace a una imagen)</label>
          <input className="campo" value={f.imagen ?? ""} placeholder="https://…" onChange={(e) => set("imagen", e.target.value)} />
        </>
      )}

      {err && <div className="aviso-error">{err}</div>}
      <div className="editor-botones">
        <button className="btn suave" onClick={onCancelar}>Cancelar</button>
        <button className="btn grande" disabled={guardando || (!f.url && !(f.titulo ?? "").trim())} onClick={enviar}>{guardando ? "Guardando…" : nuevo ? "Guardar deseo" : "Guardar"}</button>
      </div>
    </div>
  );
}

/* ---------------- Cambiar precio ---------------- */
function PrecioVista({ i, onGuardar, onCerrar }: { i: Item; onGuardar: (c: Partial<Item>, m?: string) => Promise<void>; onCerrar: () => void }) {
  const aTexto = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));
  const [p, setP] = useState(aTexto(i.precio));
  const [o, setO] = useState(aTexto(i.precio_objetivo));
  const [err, setErr] = useState(""), [env, setEnv] = useState(false);
  const num = (t: string) => { const v = t.trim().replace(/\s|€/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."); return v === "" ? null : Number(v); };
  const guardar = async () => {
    const np = num(p), no = num(o);
    if ((np != null && (isNaN(np) || np < 0)) || (no != null && (isNaN(no) || no < 0))) { setErr("Escribe un número, por ejemplo 24,99"); return; }
    const c: Partial<Item> = { id: i.id };
    if (np !== i.precio && np != null) c.precio = np;
    if (no !== i.precio_objetivo) c.precio_objetivo = no;
    if (Object.keys(c).length === 1) { onCerrar(); return; }
    setEnv(true);
    try { await onGuardar(c, "Precio guardado"); } catch (x) { setErr(msg(x)); setEnv(false); }
  };
  return (
    <div className="editor">
      <h2 className="editor-titulo">Cambiar precio</h2>
      <div className="enlace-puesto"><span>{i.titulo || "Sin nombre"}</span></div>
      <div className="dos-col">
        <div>
          <label className="et">Precio</label>
          <input className="campo grande" inputMode="decimal" value={p} placeholder="€" autoFocus onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === "Enter" && guardar()} />
        </div>
        <div>
          <label className="et">Avisar si baja de</label>
          <input className="campo grande" inputMode="decimal" value={o} placeholder="€" onChange={(e) => setO(e.target.value)} onKeyDown={(e) => e.key === "Enter" && guardar()} />
        </div>
      </div>
      {i.precio_manual && i.url && (
        <button className="enlace" onClick={async () => { setEnv(true); await onGuardar({ id: i.id, precio_manual: false }, "Se usará el precio de la tienda"); }}>Usar el precio de la tienda</button>
      )}
      {err && <div className="aviso-error">{err}</div>}
      <div className="editor-botones">
        <button className="btn suave" onClick={onCerrar}>Cancelar</button>
        <button className="btn grande" disabled={env} onClick={guardar}>{env ? "Guardando…" : "Guardar"}</button>
      </div>
    </div>
  );
}

/* ---------------- Avisos al móvil ---------------- */
const VAPID = "BBS9UPiZ9DJzGjiO_BRQ_ELpnN3_yEc1ozQi6Xet15Xcbs3A-t51xSwjRkWQuuvn-N7HAG1eSKgUzv6WEO3mr4Y";
function claveBytes(b64: string) {
  const s = atob(b64.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}
function Avisos({ codigo, yo, avisar }: { codigo: string; yo: Quien; avisar: (t: string) => void }) {
  const soporta = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [cargando, setCargando] = useState(true);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!soporta) { setCargando(false); return; }
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => {
      setSub(s); setCargando(false);
      if (s) api.pushAlta(codigo, yo, s.toJSON()).catch(() => {});
    }).catch(() => setCargando(false));
  }, [codigo, yo, soporta]);
  const activar = async () => {
    setErr("");
    try {
      if ((await Notification.requestPermission()) !== "granted") { setErr("No has dado permiso para los avisos"); return; }
      const r = await navigator.serviceWorker.ready;
      const s = (await r.pushManager.getSubscription()) ?? await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(VAPID) });
      await api.pushAlta(codigo, yo, s.toJSON());
      setSub(s); avisar("Avisos activados");
    } catch (x) { setErr(msg(x)); }
  };
  const desactivar = async () => {
    if (!sub) return;
    await api.pushBaja(codigo, sub.endpoint).catch(() => {});
    await sub.unsubscribe().catch(() => {});
    setSub(null); avisar("Avisos desactivados");
  };
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  return (
    <>
      <h3 className="seccion">Avisos de bajadas de precio</h3>
      <div className="detalles">
        <div className="detalle">
          <span className="detalle-et">Este dispositivo</span>
          <span className="detalle-val">
            {cargando ? "…" : !soporta ? (ios ? "Ábrela desde la pantalla de inicio" : "No disponible") : sub
              ? <><em>Activados</em><button className="enlace" onClick={() => api.pushPrueba(codigo, yo).then(() => avisar("Aviso de prueba enviado")).catch((x) => setErr(msg(x)))}>Probar</button><button className="enlace peligro-txt" onClick={desactivar}>Quitar</button></>
              : <button className="btn" onClick={activar}>Activar</button>}
          </span>
        </div>
      </div>
      {err && <div className="aviso-error">{err}</div>}
    </>
  );
}

/* ---------------- Apariencia ---------------- */
function Opciones<T extends string>({ valor, ops, cambiar }: { valor: T; ops: [T, string][]; cambiar: (v: T) => void }) {
  return (
    <div className="segmentado" role="radiogroup">
      {ops.map(([v, t]) => (
        <button key={v} role="radio" aria-checked={valor === v} className={valor === v ? "activo" : ""} onClick={() => cambiar(v)}>
          {valor === v && <motion.span layoutId={"seg-" + ops.map((o) => o[0]).join()} className="segmentado-fondo" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
          <span>{t}</span>
        </button>
      ))}
    </div>
  );
}
function Apariencia() {
  const p = usePrefs();
  const ver: [keyof Prefs["ver"], string][] = [["tienda", "Tienda"], ["ganas", "Ganas"], ["cuando", "Fecha"], ["grafica", "Gráfica"]];
  return (
    <>
      <h3 className="seccion">Apariencia</h3>
      <div className="detalles">
        <div className="detalle"><span className="detalle-et">Tema</span>
          <Opciones valor={p.tema} ops={[["auto", "Automático"], ["claro", "Claro"], ["oscuro", "Oscuro"]]} cambiar={(tema) => cambiarPrefs({ tema })} /></div>
        <div className="detalle"><span className="detalle-et">Color</span>
          <span className="fila-colores">
            {ACENTOS.map((a) => (
              <button key={a.id} className={"color-op acento" + (p.acento === a.id ? " sel" : "")} title={a.nombre} aria-label={a.nombre}
                style={{ ["--c1" as string]: a.claro, ["--c2" as string]: a.oscuro }} onClick={() => cambiarPrefs({ acento: a.id })} />
            ))}
          </span></div>
        <div className="detalle"><span className="detalle-et">Tarjetas</span>
          <Opciones valor={p.tamano} ops={[["compacto", "Pequeñas"], ["normal", "Normales"], ["grande", "Grandes"]]} cambiar={(tamano) => cambiarPrefs({ tamano })} /></div>
        <div className="detalle"><span className="detalle-et">En las tarjetas</span>
          <span className="chips-wrap derecha">
            {ver.map(([k, t]) => (
              <button key={k} className={"chip" + (p.ver[k] ? " activo" : "")} aria-pressed={p.ver[k]} onClick={() => cambiarPrefs({ ver: { ...p.ver, [k]: !p.ver[k] } })}>{t}</button>
            ))}
          </span></div>
        <div className="detalle"><span className="detalle-et">Animaciones</span>
          <button className={"interruptor" + (p.animaciones ? " on" : "")} role="switch" aria-checked={p.animaciones} aria-label="Animaciones" onClick={() => cambiarPrefs({ animaciones: !p.animaciones })}><span /></button></div>
      </div>
    </>
  );
}

/* ---------------- Ajustes ---------------- */
function AjustesVista({ aj, yo, us, codigo, onGuardar, recargarUs, salir, avisar, textoLista }: {
  textoLista: (q: Quien) => string;
  aj: Ajustes; yo: Quien; us: Usuarios; codigo: string; onGuardar: (a: Ajustes) => Promise<void>; recargarUs: () => Promise<void>; salir: () => void; avisar: (t: string) => void;
}) {
  const [n, setN] = useState<Ajustes>(aj);
  const [inv, setInv] = useState<string | null>(null);
  const [claveAb, setClaveAb] = useState(false);
  const [vieja, setVieja] = useState(""), [nueva, setNueva] = useState("");
  const [err, setErr] = useState("");
  const el = otro(yo);
  const cambiado = JSON.stringify(n) !== JSON.stringify(aj);
  const persona = (q: Quien) => (
    <div className="persona-fila" key={q}>
      <Avatar p={n[q]} tam="md" />
      <div className="persona-datos">
        <input className="campo" value={n[q].nombre} maxLength={24} onChange={(e) => setN({ ...n, [q]: { ...n[q], nombre: e.target.value } })} aria-label="Nombre" />
        <div className="fila-colores">
          {COLORES.map((c) => <button key={c} className={"color-op" + (colorDe(n[q].color) === c ? " sel" : "")} style={{ background: c }} onClick={() => setN({ ...n, [q]: { ...n[q], color: c } })} aria-label="Color" />)}
        </div>
        <label className="fecha-fila"><span>Cumpleaños</span><input type="date" className="campo" value={n[q].cumple ?? ""} onChange={(e) => setN({ ...n, [q]: { ...n[q], cumple: e.target.value || undefined } })} /></label>
      </div>
    </div>
  );
  const invitar = async () => {
    setErr("");
    try { setInv(`${location.origin}${location.pathname}#inv=${await api.invitacion(codigo, el)}`); } catch (x) { setErr(msg(x)); }
  };
  const compartir = async () => {
    if (!inv) return;
    if (navigator.share) { try { await navigator.share({ title: "Lista de deseos", url: inv }); return; } catch { /* cancelado */ } }
    await navigator.clipboard.writeText(inv); avisar("Enlace copiado");
  };
  const cambiarClave = async () => {
    setErr("");
    try { await api.cambiarClave(codigo, yo, vieja, nueva); setClaveAb(false); setVieja(""); setNueva(""); avisar("Contraseña cambiada"); } catch (x) { setErr(msg(x)); }
  };
  return (
    <div className="editor">
      <h2 className="editor-titulo">Ajustes</h2>
      <h3 className="seccion">Personas</h3>
      {persona(yo)}
      {persona(el)}
      <label className="fecha-fila"><span>Aniversario</span><input type="date" className="campo" value={n.aniversario ?? ""} onChange={(e) => setN({ ...n, aniversario: e.target.value || undefined })} /></label>
      {cambiado && <button className="btn ancho" disabled={!n.a.nombre.trim() || !n.b.nombre.trim()} onClick={() => onGuardar(n)}>Guardar cambios</button>}

      <Apariencia />

      <h3 className="seccion">Compartir lista</h3>
      <div className="acciones izq">
        {([yo, el] as Quien[]).map((q) => (
          <button key={q} className="btn suave" onClick={async () => {
            const t = textoLista(q);
            if (navigator.share) { try { await navigator.share({ title: `Deseos de ${aj[q].nombre}`, text: t }); return; } catch { /* cancelado */ } }
            await navigator.clipboard.writeText(t); avisar("Lista copiada");
          }}>{q === yo ? "Mi lista" : `Lista de ${aj[q].nombre}`}</button>
        ))}
      </div>

      <Avisos codigo={codigo} yo={yo} avisar={avisar} />

      <h3 className="seccion">Cuentas</h3>
      <div className="detalles">
        <div className="detalle"><span className="detalle-et">Tu usuario</span><span className="detalle-val">{us[yo]}</span></div>
        <div className="detalle">
          <span className="detalle-et">{aj[el].nombre}</span>
          <span className="detalle-val">{us[el] ?? <button className="enlace" onClick={invitar}>Invitar</button>}</span>
        </div>
      </div>
      {inv && !us[el] && (
        <div className="caja-enlace">
          <input className="campo" readOnly value={inv} onFocus={(e) => e.target.select()} />
          <button className="btn" onClick={compartir}>Compartir</button>
        </div>
      )}
      {inv && !us[el] && <button className="enlace" onClick={recargarUs}>Actualizar</button>}

      {claveAb ? (
        <div className="bloque">
          <label className="et">Contraseña actual</label>
          <input className="campo" type="password" autoComplete="current-password" value={vieja} onChange={(e) => setVieja(e.target.value)} />
          <label className="et">Contraseña nueva</label>
          <input className="campo" type="password" autoComplete="new-password" value={nueva} onChange={(e) => setNueva(e.target.value)} />
          <div className="acciones"><button className="btn suave" onClick={() => setClaveAb(false)}>Cancelar</button><button className="btn" disabled={!vieja || !nueva} onClick={cambiarClave}>Cambiar contraseña</button></div>
        </div>
      ) : null}
      {err && <div className="aviso-error">{err}</div>}
      <div className="acciones">
        {!claveAb && <button className="btn suave" onClick={() => setClaveAb(true)}>Cambiar contraseña</button>}
        <button className="btn suave peligro-txt" onClick={salir}>Cerrar sesión</button>
      </div>
    </div>
  );
}
