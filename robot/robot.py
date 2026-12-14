"""Robot de Deseos: mira los enlaces nuevos al momento y todos los precios cada 12 h."""
import json, time, urllib.request, traceback, sys
from leer import leer

SB = "https://crigyravdsifkffpchlg.supabase.co"
KEY = "sb_publishable_6GUqiZP5JAf43jBGrjZ1YA_jmZ6n8R7"
CLAVE = open("/home/david/.deseos-robot").read().strip()


def rpc(nombre, datos):
    req = urllib.request.Request(f"{SB}/rest/v1/rpc/{nombre}", data=json.dumps({"p_clave": CLAVE, **datos}).encode(),
                                 method="POST", headers={"apikey": KEY, "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        b = r.read()
        return json.loads(b) if b.strip() else None


_cambios = {"dia": None, "tasas": {}}


def a_euros(d):
    """Pasa a euros los precios en otra moneda (cambio diario del Banco Central Europeo)."""
    m = (d.get("moneda") or "EUR").upper()
    if d.get("precio") is None or m == "EUR":
        return d
    hoy = time.strftime("%Y-%m-%d")
    if _cambios["dia"] != hoy:
        try:
            with urllib.request.urlopen("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", timeout=20) as r:
                import re
                _cambios["tasas"] = {k: float(v) for k, v in re.findall(r"currency='([A-Z]{3})' rate='([0-9.]+)'", r.read().decode())}
                _cambios["dia"] = hoy
        except Exception:
            pass
    t = _cambios["tasas"].get(m)
    if t:
        d = {**d, "precio": round(d["precio"] / t, 2), "moneda": "EUR"}
    return d


def vuelta():
    hecho = 0
    for it in rpc("wl_robot_trabajo", {"p_horas": 12}) or []:
        try:
            d = a_euros(leer(it["url"]))
        except Exception as e:
            d = {"error": "No se ha podido abrir el enlace"}
            print("fallo", it["url"], e, flush=True)
        rpc("wl_robot_poner", {"p_id": it["id"], "p_datos": d})
        print(time.strftime("%H:%M"), "pend" if it["pendiente"] else "rev", d.get("precio"), d.get("error", ""), it["url"][:80], flush=True)
        hecho += 1
        try:
            avisos()
        except Exception:
            traceback.print_exc()
        if not it["pendiente"]:
            time.sleep(8)  # sin prisa con las revisiones
    return hecho


def avisos():
    """Manda al móvil los avisos de bajadas de precio."""
    from pywebpush import webpush, WebPushException
    for a in rpc("wl_robot_avisos", {}) or []:
        caducados = []
        datos = json.dumps({"title": a["titulo"], "body": a["texto"], "url": "/deseos/" + (f"#item={a['item']}" if a.get("item") else "")}, ensure_ascii=False)
        for sub in a["subs"]:
            try:
                webpush(sub, datos, vapid_private_key="/home/david/.deseos-vapid",
                        vapid_claims={"sub": "https://queren05.github.io/deseos/"}, ttl=86400, timeout=20)
            except WebPushException as e:
                if e.response is not None and e.response.status_code in (404, 410):
                    caducados.append(sub.get("endpoint"))
                else:
                    print("aviso fallido", e, flush=True)
            except Exception as e:
                print("aviso fallido", e, flush=True)
        rpc("wl_robot_avisado", {"p_id": a["id"], "p_caducados": caducados})
        print(time.strftime("%H:%M"), "aviso", a["titulo"], "→", len(a["subs"]), "dispositivos", flush=True)


if __name__ == "__main__":
    while True:
        try:
            avisos()
        except Exception:
            traceback.print_exc()
        try:
            vuelta()
        except Exception:
            traceback.print_exc()
            time.sleep(30)
        time.sleep(3)
