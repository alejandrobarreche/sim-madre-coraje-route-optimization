"""Qué mueve el llenado según el histórico (#13). Solo histórico: el escenario 2 no ve sensores."""

from __future__ import annotations

from typing import Any

import pandas as pd

OVERFLOW = "desbordado"
COMPARABLE_MONTHS = range(1, 11)  # ene-oct: los dos años los tienen completos


def interval_rates(history: pd.DataFrame, containers: pd.DataFrame) -> pd.DataFrame:
    """Una fila por visita con su ritmo kg/día y el mes del punto medio del intervalo (S-15).

    `relative` = ritmo / ritmo medio del contenedor, para comparar meses sin que pese qué contenedores
    se visitaron. Solo se calcula en visitas no censuradas y con peso.
    """
    visits = history.merge(containers[["id", "ubicacion", "barrio"]], on="id", how="left")
    midpoint = visits["fecha"] - pd.to_timedelta(visits["dias_desde_ultima"] / 2, unit="D")
    visits = visits.assign(
        midpoint=midpoint,
        month=midpoint.dt.month,
        year=midpoint.dt.year,
        overflow=visits["estado_observado"].eq(OVERFLOW),
    )
    usable = ~visits["overflow"] & visits["kg_recogidos"].notna()
    visits["rate"] = (visits["kg_recogidos"] / visits["dias_desde_ultima"]).where(usable)
    visits["relative"] = visits["rate"] / visits.groupby("id")["rate"].transform("mean")
    return visits


def monthly_index(rates: pd.DataFrame, mask: pd.Series | None = None) -> pd.DataFrame:
    """Por residuo y mes: índice de ritmo relativo (1 = media del contenedor) y % de visitas desbordadas."""
    subset = rates if mask is None else rates[mask]
    return (
        subset.groupby(["tipo", "month"])
        .agg(index=("relative", "mean"), overflow_share=("overflow", "mean"), visits=("id", "size"))
        .reset_index()
    )


def yearly_growth(rates: pd.DataFrame) -> dict[str, float]:
    """Ritmo medio de 2026 frente a 2025 en los mismos meses (ene-oct) y contenedores comunes."""
    growth: dict[str, float] = {}
    comparable = rates[rates["month"].isin(COMPARABLE_MONTHS) & rates["rate"].notna()]
    for waste, group in comparable.groupby("tipo"):
        both = group.groupby("id")["year"].nunique()
        common = group[group["id"].isin(both[both == 2].index)]  # noqa: PLR2004 — dos años
        by_year = common.groupby("year")["rate"].mean()
        growth[str(waste)] = round(float(by_year.loc[2026] / by_year.loc[2025] - 1), 4)
    return growth


def _months(table: pd.DataFrame, waste: str, column: str) -> dict[str, float]:
    rows = table[table["tipo"] == waste]
    return {str(int(r["month"])): round(float(r[column]), 3) for r in rows.to_dict("records")}


def eda_summary(rates: pd.DataFrame) -> dict[str, Any]:
    overall = monthly_index(rates)
    school = monthly_index(rates, rates["ubicacion"].eq("colegio"))
    regular_days = {14, 28, 56}
    irregular = rates[~rates["dias_desde_ultima"].isin(regular_days) & rates["rate"].notna()]
    return {
        "monthly_index": {w: _months(overall, w, "index") for w in ("TEX", "ACE")},
        "monthly_overflow_share": {w: _months(overall, w, "overflow_share") for w in ("TEX", "ACE")},
        "school_index_tex": _months(school, "TEX", "index"),
        "yearly_growth": yearly_growth(rates),
        "irregular_interval_visits": {str(k): int(v) for k, v in irregular.groupby("tipo").size().items()},
        "always_censored": sorted(
            str(cid) for cid, group in rates.groupby("id") if bool(group["overflow"].all())
        ),
    }
