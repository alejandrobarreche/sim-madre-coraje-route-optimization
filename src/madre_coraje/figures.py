"""Figuras del informe y las slides con el tema del proyecto (design/tokens.json)."""

from __future__ import annotations

import matplotlib.pyplot as plt
import pandas as pd
from matplotlib.figure import Figure
from matplotlib.patches import Patch

from madre_coraje.diagnosis.heterogeneity import FAST, MATCHED, SLOW
from madre_coraje.theme import apply_matplotlib, token

WASTE_LABELS = {"TEX": "Textil", "ACE": "Aceite"}
# más allá el coste solo crece con los desbordes perdidos: no aporta a la lectura
RISK_AXIS_MAX = 0.6


def fill_time_vs_period(rates: pd.DataFrame) -> Figure:
    """Días que tarda cada contenedor en llenarse frente al periodo fijo de visita (#6)."""
    apply_matplotlib()
    colors = {
        FAST: token("color", "fill", "overflow"),
        MATCHED: token("color", "fill", "75"),
        SLOW: token("color", "fill", "25"),
    }
    wastes = [w for w in WASTE_LABELS if w in set(rates["tipo"])]
    widths = [int((rates["tipo"] == w).sum()) for w in wastes]
    fig, axes = plt.subplots(1, len(wastes), figsize=(11, 4.2), gridspec_kw={"width_ratios": widths})
    axes = [axes] if len(wastes) == 1 else list(axes)
    for ax, waste in zip(axes, wastes, strict=True):
        group = rates[rates["tipo"] == waste].reset_index(drop=True)
        period = int(group["period_days"].iloc[0])
        cap = 4 * period
        heights = group["days_to_fill"].clip(upper=cap)
        ax.bar(group.index, heights, color=group["group"].map(colors), width=0.85)
        ax.axhline(period, color=token("color", "neutral", "900"), linestyle="--", linewidth=1.2)
        ax.text(
            len(group) - 0.5,
            period,
            f"visita cada {period} días",
            ha="right",
            va="bottom",
            fontsize=9,
            bbox={"facecolor": token("color", "neutral", "0"), "edgecolor": "none", "pad": 1.5},
        )
        ax.set_xticks([])
        ax.set_xlim(-0.6, len(group) - 0.4)
        ax.set_ylim(0, cap * 1.05)
        ax.set_title(WASTE_LABELS[waste])
    axes[0].set_ylabel("Días hasta llenarse")
    fig.supxlabel("Contenedores, del que se llena antes al que más tarda", fontsize=10, y=0.09)
    legend = [
        Patch(color=colors[FAST], label="Se llena antes de la visita: desborde"),
        Patch(color=colors[MATCHED], label="Llega a la visita entre la mitad y lleno"),
        Patch(color=colors[SLOW], label="Llega por debajo de la mitad: visita poco útil"),
    ]
    fig.tight_layout(rect=(0, 0.1, 1, 1))
    fig.legend(handles=legend, loc="lower center", ncol=3, frameon=False, bbox_to_anchor=(0.5, -0.01))
    return fig


def risk_cost_curve(curves: dict, summary: dict) -> Figure:  # type: ignore[type-arg]
    """Coste de la validación del escenario 2 frente al umbral de riesgo, por residuo (#16, S-03)."""
    apply_matplotlib()
    fig, axes = plt.subplots(1, len(WASTE_LABELS), figsize=(11, 4.2))
    for ax, (waste, label) in zip(axes, WASTE_LABELS.items(), strict=True):
        curve = pd.DataFrame(curves[waste]["validation"])
        curve = curve[curve["threshold"] <= RISK_AXIS_MAX]
        x = curve["threshold"] * 100
        info = summary[waste]
        ax.plot(x, curve["cost_eur"], color=token("color", "waste", waste), linewidth=2, label="Coste total")
        ax.plot(
            x,
            curve["false_alarm_cost_eur"],
            color=token("color", "neutral", "500"),
            linestyle=":",
            label="Falsas alarmas × coste de visita",
        )
        ax.plot(
            x,
            curve["missed_cost_eur"],
            color=token("color", "fill", "overflow"),
            linestyle="--",
            label="Desbordes no anticipados × coste de desborde",
        )
        ax.axvline(
            info["break_even_risk"] * 100,
            color=token("color", "neutral", "700"),
            linewidth=1,
            linestyle="-.",
        )
        ax.axvline(info["recommended"] * 100, color=token("color", "neutral", "900"), linewidth=1.2)
        top = float(curve["cost_eur"].max())
        ax.text(info["break_even_risk"] * 100, top, " p*", ha="right", va="top", fontsize=9)
        ax.text(info["recommended"] * 100, top, " τ elegido", ha="left", va="top", fontsize=9)
        ax.set_title(label)
        ax.set_xlabel("Umbral de riesgo τ (%)")
    axes[0].set_ylabel("Coste del periodo de validación (€)")
    handles, labels = axes[0].get_legend_handles_labels()
    fig.tight_layout(rect=(0, 0.1, 1, 1))
    fig.legend(handles, labels, loc="lower center", ncol=3, frameon=False, bbox_to_anchor=(0.5, -0.01))
    return fig


PARAMETER_LABELS = {
    "sensors.install_cost_eur": "Instalación del sensor (€)",
    "sensors.monthly_cost_eur": "Cuota del sensor (€/mes)",
    "sensors.lifetime_years": "Vida útil del sensor (años)",
    "sensors.accuracy_pct_points": "Precisión del sensor (± puntos)",
    "operations.driver_cost_eur_per_hour": "Conductor (€/h)",
    "operations.speed_kmh": "Velocidad (km/h)",
    "waste.TEX.cost_per_km_eur": "Camión de textil (€/km)",
    "waste.TEX.service_time_min": "Vaciado de textil (min)",
    "waste.ACE.cost_per_km_eur": "Furgoneta de aceite (€/km)",
    "waste.ACE.service_time_min": "Vaciado de aceite (min)",
    "policy.max_overflow_risk_s1": "Riesgo máximo con sensores τ₁",
    "policy.max_overflow_risk_s2.TEX": "Riesgo máximo sin sensores τ₂ textil",
    "policy.max_overflow_risk_s2.ACE": "Riesgo máximo sin sensores τ₂ aceite",
}


def _num(v: float) -> str:
    text = f"{v:,.2f}".rstrip("0").rstrip(".")
    return text.replace(",", "X").replace(".", ",").replace("X", ".")


def sensitivity_tornado(summary: dict, top: int = 10) -> Figure:  # type: ignore[type-arg]
    """Saldo anual de la sensorización parcial óptima con cada parámetro en ±50 % (#20, S-27)."""
    apply_matplotlib()
    rows = summary["tornado"][:top][::-1]
    base = summary["base"]["net_saving_eur"]
    fig, ax = plt.subplots(figsize=(10, 0.45 * len(rows) + 1.4))
    low_color, high_color = token("color", "neutral", "500"), token("color", "waste", "TEX")
    for y, r in enumerate(rows):
        for value, net, n, color in (
            (r["low"], r["net_low_eur"], r["n_low"], low_color),
            (r["high"], r["net_high_eur"], r["n_high"], high_color),
        ):
            ax.barh(y, net - base, left=base, color=color, height=0.6)
            ha = "left" if net >= base else "right"
            ax.text(net, y, f" {_num(value)} → {n} sens. ", ha=ha, va="center", fontsize=8)
    ax.axvline(base, color=token("color", "neutral", "900"), linewidth=1.2)
    ax.set_yticks(range(len(rows)), [PARAMETER_LABELS.get(r["parameter"], r["parameter"]) for r in rows])
    ax.set_xlabel(f"Saldo anual de los sensores que compensan (€) · base {_num(base)} €")
    nets = [v for r in rows for v in (r["net_low_eur"], r["net_high_eur"], base)]
    pad = (max(nets) - min(nets)) * 0.3  # sitio para las etiquetas a los dos lados
    ax.set_xlim(min(nets) - pad, max(nets) + pad)
    legend = [
        Patch(color=low_color, label="Parámetro −50 %"),
        Patch(color=high_color, label="Parámetro +50 %"),
    ]
    ax.legend(handles=legend, loc="lower right", frameon=False)
    fig.tight_layout()
    return fig


def sensitivity_threshold(sweeps: list[dict], summary: dict, parameter: str) -> Figure:  # type: ignore[type-arg]
    """Número óptimo de sensores frente a un parámetro, con los umbrales exactos por bisección (#20)."""
    apply_matplotlib()
    curve = pd.DataFrame(sweeps)
    curve = curve[curve["parameter"] == parameter]
    fig, ax = plt.subplots(figsize=(10, 3.8))
    ax.step(
        curve["value"], curve["n_sensors"], where="post", color=token("color", "waste", "TEX"), linewidth=2
    )
    base = next(r["base"] for r in summary["tornado"] if r["parameter"] == parameter)
    ax.axvline(base, color=token("color", "neutral", "900"), linewidth=1.2)
    top = float(curve["n_sensors"].max())
    ax.text(base, top, " valor del enunciado", ha="left", va="top", fontsize=9)
    for t in summary["thresholds"]:
        if t["parameter"] != parameter:
            continue
        ax.axvline(t["value"], color=token("color", "neutral", "500"), linestyle="--", linewidth=1)
        ax.text(
            t["value"], top * 0.55, f"{_num(t['value'])}", rotation=90, ha="right", va="center", fontsize=8
        )
    ax.set_xlabel(PARAMETER_LABELS.get(parameter, parameter))
    ax.set_ylabel("Sensores que compensan")
    ax.set_yticks(range(int(top) + 1))
    fig.tight_layout()
    return fig
