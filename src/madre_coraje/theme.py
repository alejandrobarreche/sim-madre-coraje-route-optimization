from __future__ import annotations

import json
import shutil
from functools import cache
from pathlib import Path
from typing import Any

import yaml

from madre_coraje.params import ROOT

TOKENS_PATH = ROOT / "design" / "tokens.json"
CSS_OUT = ROOT / "web" / "src" / "styles" / "tokens.css"
TS_OUT = ROOT / "web" / "src" / "styles" / "tokens.ts"
BRAND_OUT = ROOT / "docs" / "_brand.yml"
LOGO_SRC = ROOT / "design" / "logo.svg"
LOGO_OUTS = (ROOT / "docs" / "assets" / "logo.svg", ROOT / "web" / "public" / "logo.svg")
GENERATED = "Generado desde design/tokens.json con `uv run mc tokens`. No editar."


def _flatten(node: dict[str, Any], prefix: tuple[str, ...] = ()) -> dict[tuple[str, ...], Any]:
    out: dict[tuple[str, ...], Any] = {}
    for key, child in node.items():
        if key.startswith("$"):
            continue
        if isinstance(child, dict) and "$value" in child:
            out[(*prefix, key)] = child["$value"]
        elif isinstance(child, dict):
            out |= _flatten(child, (*prefix, key))
    return out


@cache
def tokens() -> dict[tuple[str, ...], Any]:
    return _flatten(json.loads(TOKENS_PATH.read_text(encoding="utf-8")))


def token(*path: str) -> Any:
    return tokens()[path]


def group(*prefix: str) -> dict[str, Any]:
    n = len(prefix)
    return {k[n]: v for k, v in tokens().items() if k[:n] == prefix and len(k) == n + 1}


def _quote(path: tuple[str, ...], value: Any) -> Any:
    return f'"{value}"' if path[:2] == ("font", "family") else value


def css() -> str:
    lines = [f"/* {GENERATED} */", ":root {"]
    # las familias van entre comillas: «Source Serif 4» sin ellas no es un valor CSS válido
    lines += [
        f"  --{'-'.join(path)}: {_quote(path, value)};"
        for path, value in tokens().items()
        if path[0] != "brand"
    ]
    lines.append("}")
    return "\n".join(lines) + "\n"


def typescript() -> str:
    nested: dict[str, Any] = {}
    for path, value in tokens().items():
        cursor = nested
        for part in path[:-1]:
            cursor = cursor.setdefault(part, {})
        cursor[path[-1]] = value
    body = json.dumps(nested, ensure_ascii=False, indent=2)
    return f"// {GENERATED}\nexport const tokens = {body} as const;\n"


def brand_yml() -> dict[str, Any]:
    color = group("color", "brand") | group("color", "semantic")
    neutral = group("color", "neutral")
    return {
        "meta": {"name": token("brand", "name")},
        "logo": {"medium": "assets/logo.svg"},
        "color": {
            "palette": color | {"tex": token("color", "waste", "TEX"), "ace": token("color", "waste", "ACE")},
            "primary": color["primary"],
            "secondary": color["accent"],
            "foreground": neutral["900"],
            "background": neutral["50"],
            "success": color["ok"],
            "warning": color["warning"],
            "danger": color["danger"],
            "info": color["info"],
        },
        "typography": {
            "fonts": [
                {"family": token("font", "family", role), "source": "google"}
                for role in ("heading", "body", "mono")
            ],
            "base": token("font", "family", "body"),
            "headings": token("font", "family", "heading"),
            "monospace": token("font", "family", "mono"),
        },
    }


def build() -> list[Path]:
    CSS_OUT.parent.mkdir(parents=True, exist_ok=True)
    CSS_OUT.write_text(css(), encoding="utf-8")
    TS_OUT.write_text(typescript(), encoding="utf-8")
    BRAND_OUT.parent.mkdir(parents=True, exist_ok=True)
    header = f"# {GENERATED}\n"
    BRAND_OUT.write_text(
        header + yaml.safe_dump(brand_yml(), allow_unicode=True, sort_keys=False), encoding="utf-8"
    )
    for out in LOGO_OUTS:
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(LOGO_SRC, out)
    return [CSS_OUT, TS_OUT, BRAND_OUT, *LOGO_OUTS]


def apply_matplotlib() -> None:
    import matplotlib as mpl  # noqa: PLC0415
    from cycler import cycler  # noqa: PLC0415

    neutral = group("color", "neutral")
    mpl.rcParams.update(
        {
            "axes.prop_cycle": cycler(color=list(group("color", "trip").values())),
            "axes.edgecolor": neutral["300"],
            "axes.labelcolor": neutral["700"],
            "axes.titlecolor": neutral["900"],
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.grid": True,
            "grid.color": neutral["100"],
            "xtick.color": neutral["700"],
            "ytick.color": neutral["700"],
            "figure.facecolor": neutral["0"],
            "font.family": ["sans-serif"],
            "font.sans-serif": [token("font", "family", "heading"), "DejaVu Sans"],
        }
    )
