import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { api, nuevoCodigo, type Ajustes, type Item, type Quien, type Estado } from "./api";
import { CATEGORIAS, COLORES, CUANDO, EMOJIS, GANAS, ORDEN_CUANDO, cuandoDe, dominio, emojiCat, euros, hace, resumen, senal, urlValida } from "./util";
import { Grafica, Mini } from "./Grafica";

const LS_C = "deseos.codigo", LS_YO = "deseos.yo";
const otro = (q: Quien): Quien => (q === "a" ? "b" : "a");

function leerHash() {
  const m = location.hash.match(/c=([A-Za-z0-9_-]{16,})/);
  if (m) {
    localStorage.setItem(LS_C, m[1]);
    history.replaceState(null, "", location.pathname + location.search);
  }
  return localStorage.getItem(LS_C);
}

export default function App() {
  const [codigo, setCodigo] = useState<string | null>(() => leerHash());
  const [yo, setYo] = useState<Quien | null>(() => localStorage.getItem(LS_YO) as Quien | null);
  const [aj, setAj] = useState<Ajustes | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);

  useEffect(() => {
    if (!codigo) return;
    api.ajustes(codigo).then(setAj).catch((e) => setFallo(String(e.message || e)));
  }, [codigo]);

  if (!codigo) return <Bienvenida onListo={(c, q) => { localStorage.setItem(LS_C, c); localStorage.setItem(LS_YO, q); setYo(q); setCodigo(c); }} />;
  if (fallo)
    return (
      <div className="centro">
        <div className="vacio">
          <div className="vacio-emoji">🔒</div>
          <h2>Este enlace no abre ninguna lista</h2>
          <button className="btn" onClick={() => { localStorage.removeItem(LS_C); localStorage.removeItem(LS_YO); setFallo(null); setCodigo(null); }}>Empezar de nuevo</button>
        </div>
      </div>
    );
  if (!aj) return <div className="centro"><div className="cargando" /></div>;
  if (!yo) return <QuienEres aj={aj} onElegir={(q) => { localStorage.setItem(LS_YO, q); setYo(q); }} />;
  return <Principal codigo={codigo} yo={yo} aj={aj} setAj={setAj} cambiarYo={() => { localStorage.removeItem(LS_YO); setYo(null); }} />;
}

/* ---------------- Bienvenida ---------------- */
function Bienvenida({ onListo }: { onListo: (c: string, q: Quien) => void }) {
  const [a, setA] = useState({ nombre: "", emoji: "🐰", color: COLORES[0] });
  const [b, setB] = useState({ nombre: "", emoji: "🐻", color: COLORES[1] });
  const [enviando, setEnviando] = useState(false);
  const [err, setErr] = useState("");
  const listo = a.nombre.trim() && b.nombre.trim();
  const crear = async () => {
    setEnviando(true); setErr("");
    const c = nuevoCodigo();
    try {
      await api.crear(c, { a: { ...a, nombre: a.nombre.trim() }, b: { ...b, nombre: b.nombre.trim() } });
      onListo(c, "a");
    } catch (e) { setErr(String((e as Error).message)); setEnviando(false); }
  };
  return (
    <div className="bienvenida">
      <motion.div className="bienvenida-caja" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Logo grande />
        <h1>Nuestra lista de deseos</h1>
        <div className="pareja-form">
          <PersonaForm p={a} set={setA} ph="Tu nombre" />
          <div className="corazon-medio">♥</div>
          <PersonaForm p={b} set={setB} ph="Su nombre" />
        </div>
        {err && <div className="aviso-error">{err}</div>}
        <button className="btn grande" disabled={!listo || enviando} onClick={crear}>{enviando ? "Creando…" : "Crear nuestra lista"}</button>
      </motion.div>
    </div>
  );
}

function PersonaForm({ p, set, ph }: { p: { nombre: string; emoji: string; color: string }; set: (x: { nombre: string; emoji: string; color: string }) => void; ph: string }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="persona-form">
      <button className="avatar xl" style={{ background: p.color }} onClick={() => setAbierto(!abierto)} aria-label="Cambiar avatar">{p.emoji}</button>
      <input className="campo centrado" value={p.nombre} placeholder={ph} maxLength={24} onChange={(e) => set({ ...p, nombre: e.target.value })} />
      <AnimatePresence>
        {abierto && (
          <motion.div className="selector-avatar" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
            <div className="fila-emojis">{EMOJIS.map((e) => <button key={e} className={"emoji-op" + (e === p.emoji ? " sel" : "")} onClick={() => set({ ...p, emoji: e })}>{e}</button>)}</div>
            <div className="fila-colores">{COLORES.map((c) => <button key={c} className={"color-op" + (c === p.color ? " sel" : "")} style={{ background: c }} onClick={() => set({ ...p, color: c })} aria-label={c} />)}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function QuienEres({ aj, onElegir }: { aj: Ajustes; onElegir: (q: Quien) => void }) {
  return (
    <div className="bienvenida">
      <motion.div className="bienvenida-caja" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <Logo grande />
        <h1>¿Quién eres?</h1>
        <div className="quien">
          {(["a", "b"] as Quien[]).map((q) => (
            <button key={q} className="quien-op" onClick={() => onElegir(q)}>
              <span className="avatar xl" style={{ background: aj[q].color }}>{aj[q].emoji}</span>
              <b>{aj[q].nombre}</b>
            </button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

function Logo({ grande }: { grande?: boolean }) {
  return (
    <div className={"logo" + (grande ? " grande" : "")}>
      <svg viewBox="0 0 32 32" aria-hidden>
        <path d="M16 27s-10-6.2-10-13.2C6 10 8.6 7.5 11.6 7.5c2 0 3.5 1 4.4 2.6.9-1.6 2.4-2.6 4.4-2.6 3 0 5.6 2.5 5.6 6.3C26 20.8 16 27 16 27z" fill="var(--rosa)" />
        <path d="M24.5 4.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z" fill="var(--oro)" />
      </svg>
      <span>Deseos</span>
    </div>
  );
}

/* ---------------- Principal ---------------- */
type Vista = Quien | "todo";
type Orden = "ganas" | "reciente" | "barato" | "caro" | "cuando" | "bajadas";

function Principal({ codigo, yo, aj, setAj, cambiarYo }: { codigo: string; yo: Quien; aj: Ajustes; setAj: (a: Ajustes) => void; cambiarYo: () => void }) {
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
  const [toast, setToast] = useState<string | null>(null);
  const t0 = useRef<number>();

  const avisar = useCallback((t: string) => {
    setToast(t); clearTimeout(t0.current); t0.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const cargar = useCallback(async () => {
    try { setItems(await api.lista(codigo, yo)); } catch { /* reintenta luego */ }
  }, [codigo, yo]);

  useEffect(() => { cargar(); }, [cargar]);
  const hayPendientes = items?.some((i) => i.pendiente) ?? false;
  useEffect(() => {
    const ms = hayPendientes ? 2500 : 20000;
    const id = setInterval(() => { if (document.visibilityState === "visible") cargar(); }, ms);
    const vis = () => document.visibilityState === "visible" && cargar();
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", vis); };
  }, [cargar, hayPendientes]);
  useEffect(() => { localStorage.setItem("deseos.orden", orden); }, [orden]);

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
  const borrar = async (id: string) => {
    await api.borrar(codigo, id);
    setItems((xs) => (xs ?? []).filter((x) => x.id !== id));
    setAbierto(null);
    avisar("Borrado");
  };

  const deVista = (items ?? []).filter((i) => vista === "todo" || i.dueno === vista);
  const cuenta = (e: Estado) => deVista.filter((i) => i.estado === e).length;
  const visibles = useMemo(() => {
    const q = busca.trim().toLowerCase();
    let l = deVista.filter((i) => i.estado === estado);
    if (cat) l = l.filter((i) => i.categoria === cat);
    if (cuando) l = l.filter((i) => i.cuando === cuando);
    if (q) l = l.filter((i) => [i.titulo, i.descripcion, i.porque, i.tienda, i.categoria, i.opciones].join(" ").toLowerCase().includes(q));
    const p = (i: Item) => i.precio ?? Infinity;
    const s = [...l];
    switch (orden) {
      case "ganas": s.sort((x, y) => y.ganas - x.ganas || +new Date(y.creado) - +new Date(x.creado)); break;
      case "reciente": s.sort((x, y) => +new Date(y.creado) - +new Date(x.creado)); break;
      case "barato": s.sort((x, y) => p(x) - p(y)); break;
      case "caro": s.sort((x, y) => (y.precio ?? -1) - (x.precio ?? -1)); break;
      case "cuando": s.sort((x, y) => (ORDEN_CUANDO[x.cuando] ?? 8) - (ORDEN_CUANDO[y.cuando] ?? 8) || (x.fecha ?? "9").localeCompare(y.fecha ?? "9")); break;
      case "bajadas": s.sort((x, y) => (senal(y)?.tipo === "baja" || senal(y)?.tipo === "minimo" || senal(y)?.tipo === "objetivo" ? 1 : 0) - (senal(x)?.tipo === "baja" || senal(x)?.tipo === "minimo" || senal(x)?.tipo === "objetivo" ? 1 : 0) || y.ganas - x.ganas); break;
    }
    return s;
  }, [deVista, estado, cat, cuando, busca, orden]);

  const total = visibles.reduce((a, i) => a + (i.precio ?? 0), 0);
  const bajadas = deVista.filter((i) => i.estado === "quiero" && ["baja", "minimo", "objetivo"].includes(senal(i)?.tipo ?? "")).length;
  const catsUsadas = CATEGORIAS.filter((c) => deVista.some((i) => i.categoria === c.id && i.estado === estado));
  const cuandosUsados = CUANDO.filter((c) => deVista.some((i) => i.cuando === c.id && i.estado === estado));
  const sel = items?.find((i) => i.id === abierto) ?? null;
  const colorVista = vista === "todo" ? "var(--rosa)" : aj[vista].color;

  return (
    <div className="app" style={{ ["--acento" as string]: colorVista }}>
      <header className="cabecera">
        <div className="cabecera-fila">
          <Logo />
          <div className="pestanas" role="tablist">
            {([yo, otro(yo), "todo"] as Vista[]).map((v) => (
              <button key={v} role="tab" aria-selected={vista === v} className={"pestana" + (vista === v ? " activa" : "")} onClick={() => setVista(v)}>
                {vista === v && <motion.span layoutId="pestana-fondo" className="pestana-fondo" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
                <span className="pestana-txt">
                  {v === "todo" ? <><span className="dos-avatares"><span className="avatar xs" style={{ background: aj.a.color }}>{aj.a.emoji}</span><span className="avatar xs" style={{ background: aj.b.color }}>{aj.b.emoji}</span></span>Juntos</>
                    : <><span className="avatar xs" style={{ background: aj[v].color }}>{aj[v].emoji}</span>{v === yo ? "Mis deseos" : aj[v].nombre}</>}
                </span>
              </button>
            ))}
          </div>
          <button className="avatar md boton-yo" style={{ background: aj[yo].color }} onClick={() => setAjustesAb(true)} aria-label="Ajustes">{aj[yo].emoji}</button>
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
            <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar" />
            {busca && <button className="x" onClick={() => setBusca("")} aria-label="Borrar búsqueda">×</button>}
          </div>
          <select className="orden" value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Ordenar">
            <option value="ganas">Más ganas</option>
            <option value="reciente">Más recientes</option>
            <option value="cuando">Por fecha</option>
            <option value="barato">Más baratos</option>
            <option value="caro">Más caros</option>
            <option value="bajadas">Bajadas de precio</option>
          </select>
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
              <button key={c.id} className={"chip" + (cuando === c.id ? " activo" : "")} onClick={() => setCuando(cuando === c.id ? null : c.id)}>{c.emoji} {c.txt}</button>
            ))}
            {cuandosUsados.length > 1 && catsUsadas.length > 1 && <span className="separador" />}
            {catsUsadas.length > 1 && catsUsadas.map((c) => (
              <button key={c.id} className={"chip" + (cat === c.id ? " activo" : "")} onClick={() => setCat(cat === c.id ? null : c.id)}>{c.emoji} {c.id}</button>
            ))}
          </div>
        )}

        {items === null ? (
          <div className="rejilla">{[0, 1, 2, 3].map((k) => <div key={k} className="tarjeta esqueleto" />)}</div>
        ) : visibles.length === 0 ? (
          <Vacio estado={estado} buscando={!!(busca || cat || cuando)} propia={vista === yo} nombre={vista !== "todo" ? aj[vista].nombre : ""} onAnadir={() => setEditando({ dueno: vista === "todo" ? yo : vista })} />
        ) : (
          <motion.div className="rejilla" layout>
            <AnimatePresence initial={false}>
              {visibles.map((i) => (
                <Tarjeta key={i.id} i={i} aj={aj} yo={yo} mostrarDueno={vista === "todo"} onAbrir={() => setAbierto(i.id)} />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </main>

      <motion.button className="fab" whileTap={{ scale: 0.94 }} onClick={() => setEditando({ dueno: vista === "todo" ? yo : vista })}>
        <span className="fab-mas">+</span> Añadir deseo
      </motion.button>

      <AnimatePresence>
        {sel && (
          <Hoja key="ficha" onCerrar={() => setAbierto(null)}>
            <Ficha i={sel} aj={aj} yo={yo} codigo={codigo}
              onEditar={() => { setEditando(sel); }}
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
            <AjustesVista aj={aj} yo={yo} codigo={codigo} avisar={avisar}
              onGuardar={async (n) => { setAj(await api.ajustes(codigo, n)); avisar("Guardado"); }}
              cambiarYo={cambiarYo} />
          </Hoja>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}>{toast}</motion.div>}
      </AnimatePresence>
    </div>
  );
}

function Vacio({ estado, buscando, propia, nombre, onAnadir }: { estado: Estado; buscando: boolean; propia: boolean; nombre: string; onAnadir: () => void }) {
  let t = "Nada por aquí todavía", e = "🎁";
  if (buscando) { t = "No hay nada con esos filtros"; e = "🔍"; }
  else if (estado === "conseguido") { t = "Aún no habéis conseguido nada"; e = "🌱"; }
  else if (estado === "descartado") { t = "Nada descartado"; e = "🧺"; }
  else if (!propia && nombre) t = `${nombre} aún no ha añadido deseos`;
  return (
    <motion.div className="vacio" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <div className="vacio-emoji">{e}</div>
      <h2>{t}</h2>
      {estado === "quiero" && !buscando && <button className="btn" onClick={onAnadir}>Añadir el primero</button>}
    </motion.div>
  );
}

/* ---------------- Tarjeta ---------------- */
function Foto({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  const [mal, setMal] = useState(false);
  useEffect(() => setMal(false), [src]);
  if (!src || mal) return <div className={"foto-vacia " + (className ?? "")}><span>🎁</span></div>;
  return <img className={className} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setMal(true)} />;
}

function Tarjeta({ i, aj, yo, mostrarDueno, onAbrir }: { i: Item; aj: Ajustes; yo: Quien; mostrarDueno: boolean; onAbrir: () => void }) {
  const s = senal(i);
  const c = cuandoDe(i.cuando);
  const dueno = aj[i.dueno];
  return (
    <motion.button layout="position" className="tarjeta" onClick={onAbrir}
      initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }}
      whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
      <div className="tarjeta-foto">
        {i.pendiente && !i.imagen ? <div className="foto-buscando"><div className="brillo" /><span>Buscando foto y precio…</span></div> : <Foto src={i.imagen} alt={i.titulo} />}
        {mostrarDueno && <span className="avatar sm en-foto" style={{ background: dueno.color }} title={dueno.nombre}>{dueno.emoji}</span>}
        {i.reservado_por === yo && i.dueno !== yo && <span className="cinta">🎀 Lo regalo yo</span>}
        {i.reservado_por && i.reservado_por !== yo && i.dueno !== yo && <span className="cinta otra">Reservado</span>}
        {s && <span className={"senal " + s.tipo}>{s.tipo === "sube" ? "↑" : s.tipo === "objetivo" ? "★" : "↓"} {s.txt}</span>}
      </div>
      <div className="tarjeta-cuerpo">
        <div className="tarjeta-tienda">{i.tienda || dominio(i.url) || (i.categoria ? `${emojiCat(i.categoria)} ${i.categoria}` : "")}</div>
        <div className="tarjeta-titulo">{i.titulo || (i.pendiente ? "…" : "Sin nombre")}</div>
        <div className="tarjeta-pie">
          <div className="precio-fila">
            <span className="precio">{i.precio != null ? euros(i.precio, i.moneda) : i.pendiente ? "…" : ""}</span>
            <Mini puntos={i.historial} color={dueno.color} />
          </div>
          <div className="meta-fila">
            <Corazones n={i.ganas} color={dueno.color} peque />
            <span className="cuando-mini">{c.emoji} {i.cuando === "fecha" && i.fecha ? new Date(i.fecha).toLocaleDateString("es-ES", { day: "numeric", month: "short" }) : c.txt}</span>
          </div>
        </div>
      </div>
    </motion.button>
  );
}

function Corazones({ n, color, peque, onCambiar }: { n: number; color: string; peque?: boolean; onCambiar?: (n: number) => void }) {
  const [hover, setHover] = useState<number | null>(null);
  const v = hover ?? n;
  return (
    <span className={"corazones" + (peque ? " peque" : "") + (onCambiar ? " editable" : "")} onMouseLeave={() => setHover(null)} aria-label={`${n} de 5: ${GANAS[n]}`}>
      {[1, 2, 3, 4, 5].map((k) => (
        <motion.svg key={k} viewBox="0 0 24 24" whileTap={onCambiar ? { scale: 1.35 } : undefined}
          onMouseEnter={() => onCambiar && setHover(k)} onClick={(e) => { if (onCambiar) { e.stopPropagation(); onCambiar(k); } }}
          role={onCambiar ? "button" : undefined}>
          <path d="M12 21s-7.5-4.6-7.5-10.4C4.5 7.7 6.5 5.8 8.8 5.8c1.5 0 2.6.7 3.2 1.9.6-1.2 1.7-1.9 3.2-1.9 2.3 0 4.3 1.9 4.3 4.8C19.5 16.4 12 21 12 21z"
            fill={k <= v ? color : "none"} stroke={k <= v ? color : "var(--borde-fuerte)"} strokeWidth={1.8} />
        </motion.svg>
      ))}
    </span>
  );
}

/* ---------------- Hoja (panel) ---------------- */
function Hoja({ children, onCerrar, encima }: { children: React.ReactNode; onCerrar: () => void; encima?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    addEventListener("keydown", k);
    document.body.classList.add("sin-scroll");
    return () => { removeEventListener("keydown", k); document.body.classList.remove("sin-scroll"); };
  }, [onCerrar]);
  return (
    <motion.div className={"velo" + (encima ? " encima" : "")} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onCerrar}>
      <motion.div className="hoja" onClick={(e) => e.stopPropagation()}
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
function Ficha({ i, aj, yo, codigo, onEditar, onGuardar, onBorrar, avisar, recargar }: {
  i: Item; aj: Ajustes; yo: Quien; codigo: string; onEditar: () => void;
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
    <div className="ficha" style={{ ["--acento" as string]: dueno.color }}>
      <div className="ficha-foto">
        {i.pendiente && !i.imagen ? <div className="foto-buscando"><div className="brillo" /><span>Buscando foto y precio…</span></div> : <Foto src={i.imagen} alt={i.titulo} />}
      </div>
      <div className="ficha-cuerpo">
        <div className="ficha-dueno"><span className="avatar sm" style={{ background: dueno.color }}>{dueno.emoji}</span>{mio ? "Tu deseo" : `Deseo de ${dueno.nombre}`}{i.categoria && <span className="chip mini">{emojiCat(i.categoria)} {i.categoria}</span>}</div>
        <h2 className="ficha-titulo">{i.titulo || "Sin nombre"}</h2>

        <div className="ficha-precio">
          <div>
            <div className="precio grande">{i.precio != null ? euros(i.precio, i.moneda) : i.pendiente ? "Buscando…" : "Sin precio"}</div>
            {i.tienda && <div className="ficha-tienda">en {i.tienda}</div>}
          </div>
          {s && <span className={"senal suelta " + s.tipo}>{s.tipo === "sube" ? "↑" : s.tipo === "objetivo" ? "★" : "↓"} {s.txt}</span>}
          {i.url && <a className="btn" href={i.url} target="_blank" rel="noopener noreferrer">Ver en la tienda ↗</a>}
        </div>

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
                <Grafica puntos={i.historial} moneda={i.moneda} color={dueno.color} objetivo={i.precio_objetivo} />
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
          <div className="detalle"><span className="detalle-et">Ganas</span><span className="detalle-val"><Corazones n={i.ganas} color={dueno.color} onCambiar={mio ? (n) => onGuardar({ id: i.id, ganas: n }) : undefined} /> <em>{GANAS[i.ganas]}</em></span></div>
          <div className="detalle"><span className="detalle-et">Cuándo</span><span className="detalle-val">{c.emoji} {i.cuando === "fecha" && i.fecha ? new Date(i.fecha).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : c.txt}</span></div>
          {i.precio_objetivo != null && <div className="detalle"><span className="detalle-et">Comprar si baja de</span><span className="detalle-val">{euros(i.precio_objetivo, i.moneda)}</span></div>}
          {i.opciones && <div className="detalle"><span className="detalle-et">Talla, color…</span><span className="detalle-val">{i.opciones}</span></div>}
        </div>

        {i.porque && <div className="nota porque"><span className="nota-et">Por qué lo quiero</span><p>{i.porque}</p></div>}
        {i.descripcion && <div className="nota"><span className="nota-et">Descripción</span><p>{i.descripcion}</p></div>}

        {!mio && i.estado === "quiero" && (
          <div className="regalo">
            {i.reservado_por === yo ? (
              <button className="btn regalo-btn hecho" onClick={() => onGuardar({ id: i.id, reservado_por: null }, "Ya no está reservado")}>🎀 Lo regalo yo · deshacer</button>
            ) : i.reservado_por ? (
              <div className="aviso-suave">Ya está reservado</div>
            ) : (
              <button className="btn regalo-btn" onClick={() => onGuardar({ id: i.id, reservado_por: yo }, `Reservado en secreto 🤫`)}>🎁 Se lo regalo yo</button>
            )}
          </div>
        )}

        <div className="acciones">
          {i.estado === "quiero" ? (
            <>
              <button className="btn suave" onClick={() => onGuardar({ id: i.id, estado: "conseguido" }, "¡Conseguido! 🎉")}>✓ Conseguido</button>
              {mio && <button className="btn suave" onClick={() => onGuardar({ id: i.id, estado: "descartado" }, "Descartado")}>Ya no lo quiero</button>}
            </>
          ) : (
            <button className="btn suave" onClick={() => onGuardar({ id: i.id, estado: "quiero" }, "De vuelta a la lista")}>↺ Volver a la lista</button>
          )}
          {mio && <button className="btn suave" onClick={onEditar}>Editar</button>}
          {mio && (confirmar
            ? <button className="btn peligro" onClick={onBorrar}>¿Borrar seguro?</button>
            : <button className="btn suave peligro-txt" onClick={() => setConfirmar(true)}>Borrar</button>)}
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
  const persona = aj[(f.dueno as Quien) ?? yo];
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
            <button key={q} className={"para-op" + (f.dueno === q ? " activo" : "")} style={{ ["--c" as string]: aj[q].color }} onClick={() => set("dueno", q)}>
              <span className="avatar sm" style={{ background: aj[q].color }}>{aj[q].emoji}</span>{q === yo ? "Para mí" : `Para ${aj[q].nombre}`}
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
    <div className="editor" style={{ ["--acento" as string]: persona.color }}>
      <h2 className="editor-titulo">{nuevo ? "Cuéntanos más" : "Editar deseo"}</h2>
      {f.url && <div className="enlace-puesto"><span>🔗 {dominio(f.url)}</span><button className="enlace" onClick={() => setPaso("enlace")}>Cambiar</button></div>}

      <label className="et">Qué es</label>
      <input className="campo" value={f.titulo ?? ""} placeholder="Nombre" maxLength={300} onChange={(e) => set("titulo", e.target.value)} />

      <label className="et">¿Cuántas ganas?</label>
      <div className="ganas-edit">
        <Corazones n={f.ganas ?? 3} color={persona.color} onCambiar={(n) => set("ganas", n)} />
        <span className="ganas-txt">{GANAS[f.ganas ?? 3]}</span>
      </div>

      <label className="et">¿Para cuándo?</label>
      <div className="chips-wrap">
        {CUANDO.map((c) => <button key={c.id} className={"chip" + (f.cuando === c.id ? " activo" : "")} onClick={() => set("cuando", c.id)}>{c.emoji} {c.txt}</button>)}
      </div>
      {f.cuando === "fecha" && <input type="date" className="campo fecha" value={f.fecha ?? ""} onChange={(e) => set("fecha", e.target.value)} />}

      <label className="et">¿Por qué lo quieres?</label>
      <textarea className="campo" rows={2} value={f.porque ?? ""} placeholder="Para el viaje, porque el mío está roto…" maxLength={2000} onChange={(e) => set("porque", e.target.value)} />

      <label className="et">Categoría</label>
      <div className="chips-wrap">
        {CATEGORIAS.map((c) => <button key={c.id} className={"chip" + (f.categoria === c.id ? " activo" : "")} onClick={() => set("categoria", f.categoria === c.id ? "" : c.id)}>{c.emoji} {c.id}</button>)}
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
          <label className="et">Precio</label>
          <input className="campo" inputMode="decimal" value={f.precio ?? ""} placeholder="€" onChange={(e) => set("precio", (e.target.value.replace(",", ".") as unknown as number) || null)} />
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

/* ---------------- Ajustes ---------------- */
function AjustesVista({ aj, yo, codigo, onGuardar, cambiarYo, avisar }: { aj: Ajustes; yo: Quien; codigo: string; onGuardar: (a: Ajustes) => Promise<void>; cambiarYo: () => void; avisar: (t: string) => void }) {
  const [n, setN] = useState<Ajustes>(aj);
  const enlace = `${location.origin}${location.pathname}#c=${codigo}`;
  const compartir = async () => {
    if (navigator.share) { try { await navigator.share({ title: "Nuestra lista de deseos", url: enlace }); return; } catch { /* cancelado */ } }
    await navigator.clipboard.writeText(enlace); avisar("Enlace copiado");
  };
  const cambiado = JSON.stringify(n) !== JSON.stringify(aj);
  return (
    <div className="editor">
      <h2 className="editor-titulo">Ajustes</h2>
      <div className="pareja-form">
        <PersonaForm p={n.a} set={(p) => setN({ ...n, a: p })} ph="Nombre" />
        <div className="corazon-medio">♥</div>
        <PersonaForm p={n.b} set={(p) => setN({ ...n, b: p })} ph="Nombre" />
      </div>
      {cambiado && <button className="btn grande ancho" onClick={() => onGuardar(n)}>Guardar cambios</button>}
      <div className="bloque">
        <h3>Enlace de la lista</h3>
        <div className="caja-enlace"><input className="campo" readOnly value={enlace} onFocus={(e) => e.target.select()} /><button className="btn" onClick={compartir}>Compartir</button></div>
      </div>
      <div className="acciones">
        <button className="btn suave" onClick={cambiarYo}>No soy {aj[yo].nombre}</button>
      </div>
    </div>
  );
}
