from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import optimize, stats

from madre_coraje.diagnosis.fixed_policy import NEAR_EMPTY, OVERFLOW, visits_in_year

FAST = "fast"
MATCHED = "matched"
SLOW = "slow"
# Un contenedor «lento» llega a la visita por debajo de la mitad de su capacidad (S-09).
SLOW_FACTOR = 2.0
# Contracción débil del log-ritmo hacia la media del residuo: solo pesa si casi todo está censurado (S-09).
PRIOR_SD_LOG_RATE = 1.0
MAX_GRADIENT = 1e-5


def censored_log_rates(visits: pd.DataFrame) -> pd.Series:
    """log del ritmo medio (kg/día) por contenedor con un Tobit lognormal censurado en la capacidad (S-09).

    log(kg acumulado) = log r_i + log(días) + ε, ε ~ N(0, s²) con s común al residuo. Las visitas
    desbordadas aportan P(acumulado ≥ capacidad); las que no tienen peso ni desborde no aportan nada.
    """
    ids = sorted(visits["id"].unique())
    pos = {cid: k for k, cid in enumerate(ids)}
    log_days = np.log(visits["dias_desde_ultima"].to_numpy(dtype=float))
    overflow = visits["estado_observado"].eq(OVERFLOW).to_numpy()
    kg = visits["kg_recogidos"].to_numpy(dtype=float)
    observed = ~overflow & np.isfinite(kg) & (kg > 0)
    y = np.log(kg[observed]) - log_days[observed]
    i_obs = visits["id"].map(pos).to_numpy()[observed]
    z = np.log(visits["capacidad_kg"].to_numpy(dtype=float)[overflow]) - log_days[overflow]
    i_cen = visits["id"].map(pos).to_numpy()[overflow]
    prior_mean = float(y.mean())

    n = len(ids)

    def neg_log_lik(theta: np.ndarray) -> tuple[float, np.ndarray]:
        # gradiente analítico y tolerancias estrictas: el óptimo sale igual en cualquier máquina (CI)
        log_rate, log_s = theta[:-1], theta[-1]
        s = np.exp(log_s)
        r = (y - log_rate[i_obs]) / s
        c = (z - log_rate[i_cen]) / s
        log_sf = stats.norm.logsf(c)
        mills = np.exp(stats.norm.logpdf(c) - log_sf)
        value = -(stats.norm.logpdf(r) - log_s).sum() - log_sf.sum()
        value += 0.5 * (((log_rate - prior_mean) / PRIOR_SD_LOG_RATE) ** 2).sum()
        grad = np.empty(n + 1)
        grad[:n] = (
            -np.bincount(i_obs, weights=r / s, minlength=n)
            - np.bincount(i_cen, weights=mills / s, minlength=n)
            + (log_rate - prior_mean) / PRIOR_SD_LOG_RATE**2
        )
        grad[n] = -(r**2 - 1).sum() - (mills * c).sum()
        return float(value), grad

    start = np.append(np.full(n, prior_mean), np.log(y.std()))
    result = optimize.minimize(
        neg_log_lik,
        start,
        jac=True,
        method="L-BFGS-B",
        options={"maxiter": 5000, "ftol": 1e-14, "gtol": 1e-9},
    )
    # con tolerancias tan estrictas L-BFGS-B puede acabar en «ABNORMAL» por precisión: se acepta el punto
    # si el gradiente es prácticamente nulo, que es lo que importa para que sea el óptimo
    worst = float(np.abs(neg_log_lik(result.x)[1]).max())
    if worst > MAX_GRADIENT:
        raise RuntimeError(f"Tobit del diagnóstico no converge (|grad| = {worst:.1e}): {result.message}")
    # media de una lognormal: exp(μ + s²/2); comparable con el cociente kg/días de los no censurados
    log_mean_rate = result.x[:-1] + np.exp(result.x[-1]) ** 2 / 2
    return pd.Series(log_mean_rate, index=pd.Index(ids, name="id"), name="log_rate")


def fill_rates(
    history: pd.DataFrame, containers: pd.DataFrame, year: int, periods: dict[str, int]
) -> pd.DataFrame:
    """Ritmo de llenado por contenedor y días que tarda en llenarse, frente al periodo fijo de su residuo."""
    visits = visits_in_year(history, containers, year)
    log_rates = pd.concat([censored_log_rates(group) for _, group in visits.groupby("tipo")])
    grouped = visits.groupby(["tipo", "id", "barrio", "ubicacion"])
    rates = grouped.agg(
        visits=("id", "size"),
        kg=("kg_estimado", "sum"),
        days=("dias_desde_ultima", "sum"),
        capacity_kg=("capacidad_kg", "first"),
        overflow_visits=("estado_observado", lambda s: int((s == OVERFLOW).sum())),
        near_empty_visits=("estado_observado", lambda s: int((s == NEAR_EMPTY).sum())),
    ).reset_index()
    rates["kg_per_day_naive"] = rates["kg"] / rates["days"]
    rates["kg_per_day"] = np.exp(rates["id"].map(log_rates))
    rates["days_to_fill"] = rates["capacity_kg"] / rates["kg_per_day"]
    rates["period_days"] = rates["tipo"].map(periods)
    rates["group"] = MATCHED
    rates.loc[rates["days_to_fill"] <= rates["period_days"], "group"] = FAST
    rates.loc[rates["days_to_fill"] > SLOW_FACTOR * rates["period_days"], "group"] = SLOW
    return rates.sort_values(["tipo", "days_to_fill"]).reset_index(drop=True)


def heterogeneity_summary(rates: pd.DataFrame) -> dict[str, dict[str, Any]]:
    summary: dict[str, dict[str, Any]] = {}
    for waste, group in rates.groupby("tipo"):
        fast, slow = group[group["group"] == FAST], group[group["group"] == SLOW]
        summary[str(waste)] = {
            "period_days": int(group["period_days"].iloc[0]),
            "containers": len(group),
            "kg_per_day_min": round(float(group["kg_per_day"].min()), 2),
            "kg_per_day_median": round(float(group["kg_per_day"].median()), 2),
            "kg_per_day_max": round(float(group["kg_per_day"].max()), 2),
            "kg_per_day_ratio": round(float(group["kg_per_day"].max() / group["kg_per_day"].min()), 1),
            "days_to_fill_min": round(float(group["days_to_fill"].min()), 1),
            "days_to_fill_max": round(float(group["days_to_fill"].max()), 1),
            "fast_containers": len(fast),
            "slow_containers": len(slow),
            "fast_share_of_overflows": round(
                float(fast["overflow_visits"].sum() / group["overflow_visits"].sum()), 4
            ),
            "slow_share_of_near_empty": round(
                float(slow["near_empty_visits"].sum() / group["near_empty_visits"].sum()), 4
            ),
        }
    return summary
