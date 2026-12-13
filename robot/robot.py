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


def vuelta():
    hecho = 0
    for it in rpc("wl_robot_trabajo", {"p_horas": 12}) or []:
        try:
            d = leer(it["url"])
        except Exception as e:
            d = {"error": "No se ha podido abrir el enlace"}
            print("fallo", it["url"], e, flush=True)
        rpc("wl_robot_poner", {"p_id": it["id"], "p_datos": d})
        print(time.strftime("%H:%M"), "pend" if it["pendiente"] else "rev", d.get("precio"), d.get("error", ""), it["url"][:80], flush=True)
        hecho += 1
        if not it["pendiente"]:
            time.sleep(8)  # sin prisa con las revisiones
    return hecho


if __name__ == "__main__":
    while True:
        try:
            vuelta()
        except Exception:
            traceback.print_exc()
            time.sleep(30)
        time.sleep(3)
