"""Imagen fija de la ruta del 23-nov por residuo (web/public/landing/ruta-TEX.jpg y ruta-ACE.jpg).

Es la versión sin WebGL de la escena de la ruta de la portada: las calles de jerez-calles.png, cada
contenedor coloreado por su lectura de las 06:00 y los viajes del plan S1 tal como están en results/.

    uv run --no-project --with pillow python web/scripts/ruta_poster.py
"""

import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
LANDING = ROOT / "web" / "public" / "landing"
CENTER_LAT, CENTER_LON, HALF_KM = 36.6919, -6.116105, 7.0  # como web/src/landing/geo.ts
SIZE = 4096  # lado de jerez-calles.png
OUT_W, OUT_H = 1600, 1200
VIEW_HALF_KM = 3.9  # ventana alrededor del centro de la red

# paleta B, cal y albero: el planeta negro con las calles en albero
GROUND = (29, 27, 24)
STREET = (227, 162, 26)
ACCENT = (227, 162, 26)
CAL = (242, 242, 240)
TRIPS = [(61, 130, 214), (199, 74, 42)]
FILL = [(71, 67, 61), (110, 105, 96), (168, 162, 150), CAL]
FULL_PCT = 99.95  # lleno a las 06:00, como en la app


def to_px(lat: float, lon: float) -> tuple[float, float]:
    kx = 111.32 * math.cos(math.radians(CENTER_LAT))
    x = (lon - CENTER_LON) * kx
    y = (lat - CENTER_LAT) * 110.57
    scale = OUT_H / (2 * VIEW_HALF_KM)
    return OUT_W / 2 + x * scale, OUT_H / 2 - y * scale


def fill_color(fill: float | None) -> tuple[int, int, int]:
    if fill is None:
        return FILL[0]
    if fill >= FULL_PCT:
        return ACCENT
    return FILL[min(int(fill // 25), 3)]


def streets() -> Image.Image:
    roads = Image.open(LANDING / "jerez-calles.png").convert("L")
    px_per_km = SIZE / (2 * HALF_KM)
    half_w = OUT_W / OUT_H * VIEW_HALF_KM * px_per_km
    half_h = VIEW_HALF_KM * px_per_km
    c = SIZE / 2
    crop = roads.crop((int(c - half_w), int(c - half_h), int(c + half_w), int(c + half_h)))
    mask = crop.resize((OUT_W, OUT_H), Image.Resampling.LANCZOS).point(lambda v: int(v * 0.42))
    base = Image.new("RGB", (OUT_W, OUT_H), GROUND)
    base.paste(Image.new("RGB", (OUT_W, OUT_H), STREET), mask=mask)
    return base


def poster(waste: str) -> None:
    scenario = json.loads((ROOT / "results" / "scenarios" / f"S1_{waste}.json").read_text())
    network = json.loads((ROOT / "results" / "network.json").read_text())
    depot = network["depot"]
    image = streets()
    draw = ImageDraw.Draw(image)
    coords = {c["id"]: (c["lat"], c["lon"]) for c in scenario["containers"]}
    for i, trip in enumerate(scenario["plan"]["trips"]):
        path = [(depot["lat"], depot["lon"])]
        path += [coords[s["container_id"]] for s in trip["stops"]]
        path.append((depot["lat"], depot["lon"]))
        draw.line([to_px(*p) for p in path], fill=TRIPS[i % 2], width=7, joint="curve")
    for c in scenario["containers"]:
        x, y = to_px(c["lat"], c["lon"])
        r = 9 if c["waste"] == "TEX" else 8
        draw.ellipse((x - r, y - r, x + r, y + r), fill=fill_color(c["fill_pct"]))
    x, y = to_px(depot["lat"], depot["lon"])
    draw.arc((x - 26, y - 26, x + 26, y + 26), start=-30, end=250, fill=CAL, width=8)
    draw.ellipse((x - 10, y - 10, x + 10, y + 10), fill=ACCENT)
    image = image.filter(ImageFilter.SMOOTH)
    out = LANDING / f"ruta-{waste}.jpg"
    image.save(out, quality=82, optimize=True)
    print(out)


if __name__ == "__main__":
    for w in ("TEX", "ACE"):
        poster(w)
