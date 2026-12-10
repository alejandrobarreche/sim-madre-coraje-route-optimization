"""Figura del README: el coste de un año de recogida con cada política, desde results/metrics.json.

Se regenera a mano después de `make all`: `uv run python scripts/readme_figures.py`.
"""

from __future__ import annotations

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt

from madre_coraje import theme
from madre_coraje.params import ROOT
from madre_coraje.report import metrics

OUT = ROOT / "docs" / "assets" / "readme" / "coste-anual.svg"
WASTES = ("TEX", "ACE")


def eur(value: float) -> str:
    return f"{value:,.0f} €".replace(",", ".")


def day(iso: str) -> str:
    months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
    year, month, dd = iso.split("-")
    return f"{int(dd)}-{months[int(month) - 1]}-{year}"


def main() -> None:
    economics = metrics()["economics"]
    annual = economics["annual"]
    policies = annual["by_policy"]
    sensors = annual["sensor_annual_cost_eur"]

    def totals(key: str) -> tuple[float, float, float]:
        p = policies[key]
        return (
            sum(p[w]["operating_cost_eur"] for w in WASTES),
            sum(p[w]["overflow_cost_eur"] for w in WASTES),
            sum(p[w]["overflows"] for w in WASTES),
        )

    # de arriba abajo: lo que se hace hoy, el escenario 1 con su coste de sensores y el escenario 2
    rows = [
        ("Rutas fijas (hoy)", *totals("fixed"), 0.0),
        ("Con sensores en los 90", *totals("S1"), sensors),
        ("Sin sensores", *totals("S2"), 0.0),
    ]
    cheapest = min(range(len(rows)), key=lambda i: rows[i][1] + rows[i][2] + rows[i][4])

    theme.apply_matplotlib()
    # ids del SVG estables: regenerar con los mismos datos no cambia el archivo
    matplotlib.rcParams["svg.hashsalt"] = "vuelta"
    neutral = theme.group("color", "neutral")
    colors = {
        "op": neutral["700"],
        "over": theme.token("color", "brand", "accent"),
        "sensor": theme.group("color", "trip")["1"],
    }

    fig, ax = plt.subplots(figsize=(9.6, 3.9))
    fig.subplots_adjust(left=0.25, right=0.9, top=0.72, bottom=0.17)
    top = max(r[1] + r[2] + r[4] for r in rows)
    for i, (label, op, over, n_over, sensor) in enumerate(rows):
        y = len(rows) - 1 - i
        ax.barh(y, op, color=colors["op"], height=0.56)
        ax.barh(y, over, left=op, color=colors["over"], height=0.56)
        if sensor:
            ax.barh(y, sensor, left=op + over, color=colors["sensor"], height=0.56)
        total = op + over + sensor
        weight = "bold" if i == cheapest else "normal"
        ax.text(total + top * 0.012, y, eur(total), va="center", fontsize=12, fontweight=weight)
        ax.text(-top * 0.02, y + 0.1, label, ha="right", va="center", fontsize=12, fontweight=weight)
        ax.text(
            -top * 0.02,
            y - 0.2,
            f"{n_over:,.0f} desbordes al año".replace(",", "."),
            ha="right",
            va="center",
            fontsize=9.5,
            color=neutral["600"],
        )

    ax.set_axisbelow(True)
    ax.set_xlim(0, top * 1.13)
    ax.set_ylim(-0.6, len(rows) - 0.4)
    ax.set_yticks([])
    ax.xaxis.set_major_formatter(lambda v, _: eur(v))
    ax.tick_params(axis="x", labelsize=9)
    ax.grid(axis="y", visible=False)
    ax.spines["left"].set_visible(False)

    fig.text(
        0.02, 0.93, "Coste de un año de recogida en Jerez, ropa y aceite", fontsize=14, fontweight="bold"
    )
    fig.text(
        0.02,
        0.855,
        "Las tres políticas simuladas con lo que se depositó de verdad "
        f"del {day(economics['backtest_from'])} al {day(economics['backtest_to'])}, llevadas a un año.",
        fontsize=10,
        color=neutral["600"],
    )
    handles = [plt.Rectangle((0, 0), 1, 1, color=colors[k]) for k in ("op", "over", "sensor")]
    fig.legend(
        handles,
        ["Rutas: km y conductor", "Desbordes", "Sensores: instalación y cuota"],
        loc="lower left",
        bbox_to_anchor=(0.02, 0.0),
        ncol=3,
        frameon=False,
        fontsize=9.5,
    )

    OUT.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(OUT, format="svg", metadata={"Date": None})
    # sin espacios al final de línea, como exige el hook de pre-commit
    text = OUT.read_text(encoding="utf-8")
    OUT.write_text("\n".join(line.rstrip() for line in text.splitlines()) + "\n", encoding="utf-8")
    print(OUT.relative_to(ROOT))


if __name__ == "__main__":
    main()
