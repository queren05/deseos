import { useMemo, useRef, useState } from "react";
import { euros, fechaCorta } from "./util";

/** Histórico de precio: línea escalonada con banda min–max y lectura al pasar el dedo */
export function Grafica({ puntos, moneda, color, objetivo }: { puntos: [string, number][]; moneda: string | null; color: string; objetivo: number | null }) {
  const W = 440, H = 180, P = { l: 56, r: 12, t: 16, b: 28 };
  const ref = useRef<SVGSVGElement>(null);
  const [sel, setSel] = useState<number | null>(null);

  const d = useMemo(() => {
    const pts = puntos.map(([f, p]) => ({ t: new Date(f).getTime(), p }));
    const ahora = Date.now();
    if (pts.length) pts.push({ t: Math.max(ahora, pts[pts.length - 1].t), p: pts[pts.length - 1].p });
    const t0 = pts[0]?.t ?? ahora, t1 = Math.max(pts[pts.length - 1]?.t ?? ahora, t0 + 86400000);
    let lo = Math.min(...pts.map((x) => x.p), objetivo ?? Infinity), hi = Math.max(...pts.map((x) => x.p), objetivo ?? -Infinity);
    if (hi - lo < hi * 0.08) { const m = (hi + lo) / 2; lo = m - Math.max(hi * 0.06, 1); hi = m + Math.max(hi * 0.06, 1); }
    const pad = (hi - lo) * 0.15; lo = Math.max(0, lo - pad); hi += pad;
    const x = (t: number) => P.l + ((t - t0) / (t1 - t0)) * (W - P.l - P.r);
    const y = (p: number) => P.t + (1 - (p - lo) / (hi - lo)) * (H - P.t - P.b);
    let path = "";
    pts.forEach((q, k) => { path += k === 0 ? `M${x(q.t)},${y(q.p)}` : `H${x(q.t)}V${y(q.p)}`; });
    const area = path + `V${H - P.b}H${x(pts[0]?.t ?? t0)}Z`;
    const bruto = (hi - lo) / 3, mag = Math.pow(10, Math.floor(Math.log10(bruto)));
    const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= bruto) ?? bruto;
    const ticks: number[] = [];
    for (let v = Math.ceil(lo / paso) * paso; v <= hi; v += paso) ticks.push(+v.toFixed(2));
    return { pts, x, y, path, area, ticks, t0, t1 };
  }, [puntos, objetivo]);

  const reales = d.pts.slice(0, -1);
  const mover = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    let best = 0, bd = Infinity;
    reales.forEach((q, k) => { const dd = Math.abs(d.x(q.t) - px); if (dd < bd) { bd = dd; best = k; } });
    setSel(best);
  };
  const q = sel != null ? reales[sel] : null;
  const gid = "g" + color.replace("#", "");

  return (
    <div className="grafica">
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setSel(null)} role="img" aria-label="Histórico de precio">
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".22" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {d.ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={d.y(t)} y2={d.y(t)} className="guia" />
            <text x={P.l - 8} y={d.y(t) + 4} textAnchor="end" className="eje">{euros(t, null, t % 1 !== 0)}</text>
          </g>
        ))}
        {objetivo != null && (
          <g>
            <line x1={P.l} x2={W - P.r} y1={d.y(objetivo)} y2={d.y(objetivo)} className="objetivo" />
            <text x={W - P.r} y={d.y(objetivo) - 6} textAnchor="end" className="eje fuerte">Tu precio</text>
          </g>
        )}
        <path d={d.area} fill={`url(#${gid})`} />
        <path d={d.path} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {reales.map((p, k) => (
          <circle key={k} cx={d.x(p.t)} cy={d.y(p.p)} r={sel === k ? 6 : 4} fill={color} stroke="var(--tarjeta)" strokeWidth={2} />
        ))}
        <text x={P.l} y={H - 8} className="eje">{fechaCorta(new Date(d.t0).toISOString())}</text>
        <text x={W - P.r} y={H - 8} textAnchor="end" className="eje">hoy</text>
        {q && <line x1={d.x(q.t)} x2={d.x(q.t)} y1={P.t} y2={H - P.b} className="cruz" />}
      </svg>
      {q && (
        <div className="globo" style={{ left: `${(d.x(q.t) / W) * 100}%` }}>
          <b>{euros(q.p, moneda)}</b>
          <span>{new Date(q.t).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}</span>
        </div>
      )}
    </div>
  );
}

/** Mini línea para las tarjetas */
export function Mini({ puntos, color }: { puntos: [string, number][]; color: string }) {
  if (puntos.length < 2) return null;
  const W = 64, H = 22;
  const ps = puntos.map((x) => x[1]);
  const lo = Math.min(...ps), hi = Math.max(...ps);
  const r = hi - lo || 1;
  const path = ps.map((p, k) => `${k ? "L" : "M"}${(k / (ps.length - 1)) * W},${H - 3 - ((p - lo) / r) * (H - 6)}`).join("");
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="mini" aria-hidden>
      <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
