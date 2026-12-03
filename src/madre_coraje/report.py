"""Helpers para Quarto: todas las cifras de informe y slides salen de aquí, nunca tecleadas."""

from __future__ import annotations

import json
import os
import subprocess
from functools import cache
from typing import Any

from madre_coraje import theme
from madre_coraje.io.paths import RESULTS
from madre_coraje.params import load_params, param_sources
from madre_coraje.pipeline import load_assumptions

MISSING = "**[PENDIENTE]**"


@cache
def metrics() -> dict[str, Any]:
    path = RESULTS / "metrics.json"
    data: dict[str, Any] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return data


def m(*path: str, digits: int = 0, unit: str = "") -> str:
    node: Any = metrics()
    for key in path:
        if not isinstance(node, dict) or key not in node:
            return MISSING
        node = node[key]
    if isinstance(node, int | float) and not isinstance(node, bool):
        text = f"{node:,.{digits}f}".replace(",", "X").replace(".", ",").replace("X", ".")
        return f"{text} {unit}".strip()
    return str(node)


def pct(*path: str, digits: int = 1) -> str:
    node: Any = metrics()
    for key in path:
        if not isinstance(node, dict) or key not in node:
            return MISSING
        node = node[key]
    return f"{node * 100:.{digits}f} %".replace(".", ",")


def assumptions_table(estado: str | None = None) -> str:
    rows = ["| ID | Supuesto | Justificación | Estado |", "|---|---|---|---|"]
    rows += [
        f"| {a['id']} | **{a['titulo']}.** {a['supuesto']} | {a['justificacion']} | {a['estado']} |"
        for a in load_assumptions()
        if estado is None or a["estado"] == estado
    ]
    return "\n".join(rows)


def params_table() -> str:
    values = load_params().model_dump(mode="json")
    rows = ["| Parámetro | Valor | Fuente |", "|---|---|---|"]
    for key, source in param_sources().items():
        node: Any = values
        for part in key.split("."):
            node = node[part]
        rows.append(f"| `{key}` | {node} | {source} |")
    return "\n".join(rows)


def swatches(*prefix: str) -> str:
    cells = "".join(
        f'<div class="swatch-card"><div class="swatch-chip" style="background:{value}"></div>'
        f"<code>{name}</code><small>{value}</small></div>"
        for name, value in theme.group(*prefix).items()
    )
    return f'<div class="swatch-grid">{cells}</div>'


def project_status() -> str:
    repo = os.environ.get("GITHUB_REPOSITORY", "{owner}/{repo}")
    try:
        raw = subprocess.run(
            ["gh", "api", f"repos/{repo}/milestones?state=all&per_page=50"],
            capture_output=True,
            text=True,
            check=True,
            timeout=20,
            env=os.environ | {"NO_COLOR": "1", "CLICOLOR_FORCE": "0", "GH_FORCE_TTY": ""},
        ).stdout
        milestones = json.loads(raw)
    except (OSError, subprocess.SubprocessError, ValueError):
        return "_Estado no disponible: requiere `gh` autenticado y el repo en GitHub._"
    rows = ["| Milestone | Progreso | Abiertas | Cerradas |", "|---|---|---|---|"]
    for ms in sorted(milestones, key=lambda x: x["title"]):
        total = ms["open_issues"] + ms["closed_issues"]
        done = ms["closed_issues"] / total if total else 0
        bar = "█" * round(done * 10) + "░" * (10 - round(done * 10))
        rows.append(f"| {ms['title']} | `{bar}` {done:.0%} | {ms['open_issues']} | {ms['closed_issues']} |")
    return "\n".join(rows)
