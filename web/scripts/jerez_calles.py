"""Textura de calles de Jerez para el planeta de la portada (web/public/landing/jerez-calles.png).

Descarga las vías de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL) y las dibuja en una
proyección local centrada en la red de contenedores. El centro y el lado deben coincidir con
`MAP_CENTER` y `MAP_HALF_KM` de web/src/landing/geo.ts.

    uv run --no-project --with pillow python web/scripts/jerez_calles.py
"""

import json
import math
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw

CENTER_LAT, CENTER_LON = 36.6919, -6.116105  # centro del rectángulo que contiene results/network.json
HALF_KM = 7.0
SIZE = 4096
OUT = Path(__file__).resolve().parents[1] / "public" / "landing" / "jerez-calles.png"
QUERY = (
    "[out:json][timeout:120];"
    'way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|'
    'pedestrian|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]'
    "(36.628,-6.205,36.756,-6.027);out geom;"
)
# grosor en píxeles e intensidad por tipo de vía
STYLE = {
    "motorway": (9, 255),
    "trunk": (8, 255),
    "primary": (7, 245),
    "secondary": (6, 230),
    "tertiary": (5, 215),
    "motorway_link": (4, 200),
    "trunk_link": (4, 200),
    "primary_link": (4, 200),
    "secondary_link": (4, 190),
    "tertiary_link": (3, 180),
    "unclassified": (3, 150),
    "residential": (3, 160),
    "living_street": (3, 150),
    "pedestrian": (3, 170),
}


def to_px(lat: float, lon: float) -> tuple[float, float]:
    kx = 111.32 * math.cos(math.radians(CENTER_LAT))
    x = (lon - CENTER_LON) * kx
    y = (lat - CENTER_LAT) * 110.57
    return (x / HALF_KM + 1) / 2 * SIZE, (1 - (y / HALF_KM + 1) / 2) * SIZE


def main() -> None:
    body = urllib.parse.urlencode({"data": QUERY}).encode()
    request = urllib.request.Request(
        "https://overpass-api.de/api/interpreter",
        data=body,
        headers={"User-Agent": "coursework-route-map/1.0"},
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        ways = json.load(response)["elements"]
    image = Image.new("L", (SIZE, SIZE), 0)
    draw = ImageDraw.Draw(image)
    for way in sorted(ways, key=lambda w: STYLE.get(w["tags"].get("highway"), (1, 0))[0]):
        width, value = STYLE.get(way["tags"].get("highway"), (2, 120))
        points = [to_px(g["lat"], g["lon"]) for g in way.get("geometry", [])]
        if len(points) > 1:
            draw.line(points, fill=value, width=width, joint="curve")
    image.save(OUT, optimize=True)
    print(f"{len(ways)} vías → {OUT}")


if __name__ == "__main__":
    main()
