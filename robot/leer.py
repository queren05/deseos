"""Saca título, foto, precio, moneda, tienda y descripción de la página de un producto."""
import json, re, html
from urllib.parse import urlparse, urljoin
from curl_cffi import requests
from lxml import html as lh

CAB = {"Accept-Language": "es-ES,es;q=0.9,en;q=0.6"}
TIENDAS = {"amazon": "Amazon", "amzn": "Amazon", "zara": "Zara", "pccomponentes": "PcComponentes", "elcorteingles": "El Corte Inglés",
           "mediamarkt": "MediaMarkt", "ikea": "IKEA", "decathlon": "Decathlon", "aliexpress": "AliExpress",
           "shein": "SHEIN", "fnac": "Fnac", "carrefour": "Carrefour", "sephora": "Sephora", "druni": "Druni",
           "primor": "Primor", "nike": "Nike", "adidas": "adidas", "hm": "H&M", "mango": "Mango", "pullandbear": "Pull&Bear",
           "bershka": "Bershka", "stradivarius": "Stradivarius", "massimodutti": "Massimo Dutti", "etsy": "Etsy",
           "wallapop": "Wallapop", "apple": "Apple", "lego": "LEGO", "game": "GAME", "nintendo": "Nintendo",
           "playstation": "PlayStation", "casadellibro": "Casa del Libro", "temu": "Temu", "lefties": "Lefties",
           "oysho": "Oysho", "uniqlo": "Uniqlo", "thenorthface": "The North Face", "vinted": "Vinted",
           "miravia": "Miravia", "leroymerlin": "Leroy Merlin", "worten": "Worten", "xiaomi": "Xiaomi", "samsung": "Samsung"}


def tienda_de(url):
    h = (urlparse(url).hostname or "").lower().removeprefix("www.").removeprefix("m.")
    for k, v in TIENDAS.items():
        if re.search(rf"(^|\.){k}\.", h + "."):
            return v
    base = h.split(".")[-2] if h.count(".") >= 1 else h
    return base[:1].upper() + base[1:]


def num(s):
    if s is None:
        return None
    if isinstance(s, (int, float)):
        return round(float(s), 2) if s > 0 else None
    s = str(s).replace("\xa0", " ").strip()
    m = re.search(r"\d[\d.,\s]*", s)
    if not m:
        return None
    t = m.group(0).replace(" ", "").rstrip(".,")
    if "," in t and "." in t:
        t = t.replace(".", "").replace(",", ".") if t.rfind(",") > t.rfind(".") else t.replace(",", "")
    elif "," in t:
        ent, dec = t.rsplit(",", 1)
        t = ent.replace(",", "") + ("." + dec if len(dec) <= 2 else dec)
    elif t.count(".") == 1 and len(t.split(".")[1]) == 3:
        t = t.replace(".", "")
    try:
        v = round(float(t), 2)
        return v if 0 < v < 1_000_000 else None
    except ValueError:
        return None


def _iter_ld(d):
    if isinstance(d, list):
        for x in d:
            yield from _iter_ld(x)
    elif isinstance(d, dict):
        yield d
        for k in ("@graph", "mainEntity", "itemListElement"):
            if k in d:
                yield from _iter_ld(d[k])


def _tipo(d):
    t = d.get("@type")
    return [t] if isinstance(t, str) else (t or [])


def _img(v):
    if isinstance(v, list):
        v = v[0] if v else None
    if isinstance(v, dict):
        v = v.get("url") or v.get("contentUrl")
    return v if isinstance(v, str) else None


def _oferta(o):
    if isinstance(o, list):
        ps = [_oferta(x) for x in o]
        ps = [p for p in ps if p[0]]
        return min(ps) if ps else (None, None)
    if not isinstance(o, dict):
        return None, None
    p = o.get("price") or o.get("lowPrice")
    spec = o.get("priceSpecification")
    for ps in (spec if isinstance(spec, list) else [spec] if isinstance(spec, dict) else []):
        p = p or ps.get("price")
    if p is None and "offers" in o:
        return _oferta(o["offers"])
    return num(p), o.get("priceCurrency")


def leer(url, timeout=25):
    r = requests.get(url, impersonate="chrome", headers=CAB, timeout=timeout, allow_redirects=True)
    final = str(r.url)
    out = {"tienda": tienda_de(final)}
    if r.status_code >= 400:
        out["error"] = f"La tienda no deja leer la página ({r.status_code})"
        return out
    doc = lh.fromstring(r.content)

    def meta(*ks):
        for k in ks:
            for a in ("property", "name", "itemprop"):
                v = doc.xpath(f'//meta[@{a}="{k}"]/@content')
                if v and v[0].strip():
                    return html.unescape(v[0].strip())
        return None

    titulo = imagen = precio = moneda = desc = None
    # 1) JSON-LD de producto
    for s in doc.xpath('//script[@type="application/ld+json"]/text()'):
        try:
            d = json.loads(s.strip())
        except Exception:
            continue
        for x in _iter_ld(d):
            ts = _tipo(x)
            if "Product" in ts or "ProductGroup" in ts or "Book" in ts or "Offer" in ts:
                titulo = titulo or x.get("name")
                imagen = imagen or _img(x.get("image"))
                desc = desc or x.get("description")
                if precio is None:
                    p, c = _oferta(x.get("offers") or (x if "Offer" in ts else {}))
                    if p is None and isinstance(x.get("hasVariant"), list):
                        for v in x["hasVariant"]:
                            p, c = _oferta(v.get("offers"))
                            if p:
                                break
                    if p:
                        precio, moneda = p, c
    # 2) Amazon
    host = (urlparse(final).hostname or "")
    if "amazon." in host:
        t = doc.xpath('//span[@id="productTitle"]/text()')
        titulo = titulo or (t[0].strip() if t else None)
        i = doc.xpath('//img[@id="landingImage"]/@data-old-hires') or doc.xpath('//img[@id="landingImage"]/@src') or doc.xpath('//img[@id="imgBlkFront"]/@src')
        if not i:
            dyn = doc.xpath('//img[@id="landingImage"]/@data-a-dynamic-image')
            if dyn:
                try:
                    i = list(json.loads(dyn[0]).keys())[-1:]
                except Exception:
                    pass
        imagen = imagen or (i[0] if i else None)
        if precio is None:
            for xp in ('//*[@id="corePrice_feature_div"]//span[contains(@class,"a-offscreen")]/text()',
                       '//*[@id="corePriceDisplay_desktop_feature_div"]//span[contains(@class,"a-offscreen")]/text()',
                       '//*[@id="apex_desktop"]//span[contains(@class,"a-offscreen")]/text()',
                       '//span[@id="priceblock_ourprice"]/text()', '//span[@id="priceblock_dealprice"]/text()',
                       '//*[@id="tp_price_block_total_price_ww"]//span[contains(@class,"a-offscreen")]/text()',
                       '//span[contains(@class,"a-price")]/span[contains(@class,"a-offscreen")]/text()'):
                v = [x for x in doc.xpath(xp) if x.strip()]
                if v and num(v[0]):
                    precio = num(v[0]); moneda = "EUR" if "€" in v[0] else moneda
                    break
        if not desc:
            b = doc.xpath('//*[@id="feature-bullets"]//li//span/text()')
            desc = " · ".join(x.strip() for x in b[:3] if x.strip()) or None
        if not titulo and b"captcha" in r.content.lower():
            out["error"] = "Amazon ha pedido verificación; se reintenta más tarde"
    # 3) Etiquetas meta
    titulo = titulo or meta("og:title", "twitter:title") or (doc.xpath("//title/text()") or [None])[0]
    imagen = imagen or meta("og:image", "og:image:secure_url", "twitter:image", "image")
    desc = desc or meta("og:description", "description", "twitter:description")
    if precio is None:
        precio = num(meta("product:price:amount", "og:price:amount", "price", "twitter:data1"))
        moneda = moneda or meta("product:price:currency", "og:price:currency", "priceCurrency")
    if precio is None:
        v = doc.xpath('//*[@itemprop="price"]/@content') or doc.xpath('//*[@itemprop="price"]/text()')
        precio = num(v[0]) if v else None
    if precio is None:
        # datos incrustados típicos (Shopify y otros)
        for m in re.finditer(rb'"(?:price|salePrice|currentPrice|finalPrice)"\s*:\s*"?(\d+(?:[.,]\d+)?)"?', r.content):
            v = num(m.group(1).decode())
            if v:
                if b"shopify" in r.content.lower() and b"." not in m.group(1) and v >= 1000:
                    v = round(v / 100, 2)
                precio = v
                break
    if imagen:
        imagen = urljoin(final, imagen.strip())
        if imagen.startswith("http://"):
            imagen = "https://" + imagen[7:]
    if titulo:
        titulo = re.sub(r"\s+", " ", html.unescape(titulo)).strip()
        titulo = re.sub(r"\s*[|·–-]\s*(Amazon\.[a-z.]+|" + re.escape(out["tienda"]) + r")\s*$", "", titulo, flags=re.I)
        titulo = re.sub(r"^Amazon\.[a-z.]+\s*:\s*", "", titulo, flags=re.I)[:200]
    if desc:
        desc = re.sub(r"\s+", " ", html.unescape(re.sub("<[^>]+>", " ", desc))).strip()[:500]
    if isinstance(moneda, str):
        moneda = moneda.upper()[:3]
    out.update({k: v for k, v in {"titulo": titulo, "imagen": imagen, "precio": precio, "moneda": moneda or ("EUR" if precio else None), "descripcion": desc}.items() if v})
    if precio is None and "error" not in out:
        out["error"] = "No se ha encontrado el precio"
    return out


if __name__ == "__main__":
    import sys
    print(json.dumps(leer(sys.argv[1]), ensure_ascii=False, indent=1))
