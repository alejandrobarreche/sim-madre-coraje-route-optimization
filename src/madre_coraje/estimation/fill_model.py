"""Modelo de llenado del escenario 2 (#14): Tobit lognormal jerárquico sobre el histórico de recogidas.

Solo ve `historico_recogidas.csv` y el inventario. La ecuación está en el informe (@eq-s2-model) y los
supuestos en S-16 (modelo), S-17 (pesos ausentes) y S-18 (contracción por ubicación).
"""

from __future__ import annotations

from dataclasses import dataclass, field
from itertools import pairwise

import numpy as np
import pandas as pd
from scipy import optimize, sparse, stats
from scipy.special import log_ndtr

OVERFLOW = "desbordado"
STATE_ORDER = ("casi vacío", "medio", "lleno")
CALENDAR_START = pd.Timestamp("2024-10-01")
CALENDAR_END = pd.Timestamp("2028-12-31")
TREND_ORIGIN = pd.Timestamp("2025-11-01")
SCHOOL = "colegio"
SCHOOL_BREAK_MONTHS = (7, 8)  # ADR-0004: los colegios casi se paran en julio y agosto
MONTHS = 12
LOG_TAU_BOUNDS = (np.log(0.02), np.log(3.0))
MAX_GRADIENT = 1e-6
NEWTON_STEPS = 8
NEWTON_GTOL = 1e-9
NEWTON_FD_STEP = 1e-5
FILL_SEARCH_DAYS = 365


def _days(ts: pd.Series | pd.DatetimeIndex | pd.Timestamp) -> np.ndarray:
    return np.asarray((pd.to_datetime(ts) - CALENDAR_START) / pd.Timedelta(days=1), dtype=float)


@dataclass(frozen=True)
class Calendar:
    """Rejilla diaria sobre la que se integra la exposición de cada intervalo."""

    month: np.ndarray = field(init=False)
    trend_years: np.ndarray = field(init=False)
    school_break: np.ndarray = field(init=False)

    def __post_init__(self) -> None:
        days = pd.date_range(CALENDAR_START, CALENDAR_END, freq="D")
        object.__setattr__(self, "month", days.month.to_numpy() - 1)
        object.__setattr__(
            self, "trend_years", ((days - TREND_ORIGIN) / pd.Timedelta(days=365.25)).to_numpy()
        )
        object.__setattr__(self, "school_break", np.isin(days.month, SCHOOL_BREAK_MONTHS))

    @property
    def size(self) -> int:
        return len(self.month)

    def overlap(self, start: np.ndarray, end: np.ndarray) -> sparse.csr_matrix:
        """Fracción de cada día de la rejilla que cae en [start, end) (días desde CALENDAR_START)."""
        first = np.floor(start).astype(int)
        last = np.ceil(end).astype(int)
        counts = last - first
        if (first < 0).any() or (last > self.size).any():
            raise ValueError("Intervalo fuera del calendario del modelo")
        rows = np.repeat(np.arange(len(start)), counts)
        cols = np.repeat(first, counts) + (
            np.arange(counts.sum()) - np.repeat(np.cumsum(counts) - counts, counts)
        )
        weights = np.minimum(np.repeat(end, counts), cols + 1) - np.maximum(np.repeat(start, counts), cols)
        return sparse.csr_matrix((weights, (rows, cols)), shape=(len(start), self.size))


def state_thresholds(history: pd.DataFrame, containers: pd.DataFrame) -> dict[str, list[float]]:
    """Fronteras de llenado (fracción de la capacidad) entre estados, sacadas de las visitas con peso.

    S-17: cada frontera es el punto medio entre el máximo del estado inferior y el mínimo del superior.
    """
    visits = history.merge(containers[["id", "capacidad_kg"]], on="id")
    visits = visits[visits["kg_recogidos"].notna() & visits["estado_observado"].isin(STATE_ORDER)]
    visits = visits.assign(fill=visits["kg_recogidos"] / visits["capacidad_kg"])
    out: dict[str, list[float]] = {}
    for waste, group in visits.groupby("tipo"):
        by_state = group.groupby("estado_observado")["fill"]
        lows, highs = by_state.min(), by_state.max()
        cuts = [float((highs[lower] + lows[upper]) / 2) for lower, upper in pairwise(STATE_ORDER)]
        out[str(waste)] = [0.0, *cuts, 1.0]
    return out


def observations(
    history: pd.DataFrame,
    containers: pd.DataFrame,
    thresholds: dict[str, list[float]],
    anchor_day_fraction: float,
) -> pd.DataFrame:
    """Una fila por visita con el intervalo que acumula y lo que se sabe de los kg (S-16, S-17).

    `kind`: exact (kg con peso), interval (sin peso: entre las fronteras de su estado) o censored
    (desbordado: al menos la capacidad, tenga peso o no).
    """
    visits = history.merge(containers[["id", "capacidad_kg", "ubicacion"]], on="id", how="left")
    end = _days(visits["fecha"]) + anchor_day_fraction
    visits = visits.assign(start=end - visits["dias_desde_ultima"], end=end)
    log_cap = np.log(visits["capacidad_kg"].to_numpy(dtype=float))
    kg = visits["kg_recogidos"].to_numpy(dtype=float)
    overflow = visits["estado_observado"].eq(OVERFLOW).to_numpy()
    exact = ~overflow & np.isfinite(kg) & (kg > 0)
    lo, hi = np.full(len(visits), -np.inf), np.full(len(visits), np.inf)
    lo[overflow] = log_cap[overflow]
    for k, state in enumerate(STATE_ORDER):
        rows = ~overflow & ~exact & visits["estado_observado"].eq(state).to_numpy()
        cuts = visits.loc[rows, "tipo"].map(lambda w, k=k: thresholds[w][k : k + 2])
        bounds = np.array(cuts.tolist(), dtype=float).reshape(-1, 2)
        with np.errstate(divide="ignore"):
            lo[rows] = log_cap[rows] + np.log(bounds[:, 0])
        hi[rows] = log_cap[rows] + np.log(bounds[:, 1])
    kind = np.where(exact, "exact", np.where(overflow, "censored", "interval"))
    with np.errstate(divide="ignore"):
        log_kg = np.where(exact, np.log(np.where(exact, kg, 1.0)), np.nan)
    return visits.assign(kind=kind, log_kg=log_kg, lo=lo, hi=hi)


def _log_diff_ndtr(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """log(Φ(b) − Φ(a)) estable en las dos colas."""
    flip = a > 0
    a2, b2 = np.where(flip, -b, a), np.where(flip, -a, b)
    lb, la = log_ndtr(b2), log_ndtr(a2)
    return np.asarray(lb + np.log1p(-np.exp(np.minimum(la - lb, 0.0))), dtype=float)


def _phi_over(z: np.ndarray, log_z: np.ndarray) -> np.ndarray:
    out = np.zeros_like(z)
    finite = np.isfinite(z)
    out[finite] = np.exp(stats.norm.logpdf(z[finite]) - log_z[finite])
    return out


def _z_phi_over(z: np.ndarray, ratio: np.ndarray) -> np.ndarray:
    return np.asarray(np.where(np.isfinite(z), z, 0.0) * ratio, dtype=float)


@dataclass(frozen=True)
class _Design:
    n_groups: int
    n_containers: int
    group: np.ndarray
    container: np.ndarray
    school: np.ndarray
    exposure: sparse.csr_matrix
    exact: np.ndarray
    log_kg: np.ndarray
    lo: np.ndarray
    hi: np.ndarray

    @property
    def size(self) -> int:
        return 1 + self.n_groups + (MONTHS - 1) + 3 + self.n_containers

    def unpack(self, theta: np.ndarray) -> dict[str, np.ndarray]:
        g, c = self.n_groups, self.n_containers
        free = theta[1 + g : 1 + g + MONTHS - 1]
        return {
            "mu": theta[0],
            "gamma": theta[1 : 1 + g],
            "month": np.append(free, -free.sum()),  # media geométrica de los factores mensuales = 1
            "beta": theta[g + MONTHS],
            "delta": theta[g + MONTHS + 1],
            "log_s": theta[g + MONTHS + 2],
            "u": theta[g + MONTHS + 3 : g + MONTHS + 3 + c],
        }


def _day_weights(
    cal: Calendar, month: np.ndarray, beta: float, delta: float
) -> tuple[np.ndarray, np.ndarray]:
    regular = np.exp(month[cal.month] + beta * cal.trend_years)
    return regular, regular * np.exp(delta * cal.school_break)


def _log_exposure(
    cal: Calendar, design: _Design, p: dict[str, np.ndarray]
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """log E_j y sus derivadas respecto a los 12 meses, la tendencia y el efecto colegio."""
    regular, school = _day_weights(cal, p["month"], float(p["beta"]), float(p["delta"]))
    onehot = np.eye(MONTHS)[cal.month]
    e_reg, e_sch = design.exposure @ regular, design.exposure @ school
    m_reg, m_sch = design.exposure @ (regular[:, None] * onehot), design.exposure @ (school[:, None] * onehot)
    t_reg = design.exposure @ (regular * cal.trend_years)
    t_sch = design.exposure @ (school * cal.trend_years)
    brk = design.exposure @ (school * cal.school_break)
    s = design.school
    exposure = np.where(s, e_sch, e_reg)
    d_month = np.where(s[:, None], m_sch, m_reg) / exposure[:, None]
    d_beta = np.where(s, t_sch, t_reg) / exposure
    d_delta = np.where(s, brk, 0.0) / exposure
    return np.log(exposure), d_month, d_beta, d_delta


@dataclass(frozen=True)
class WasteFit:
    waste: str
    groups: list[str]
    containers: list[str]
    theta: np.ndarray
    log_tau: float
    post_var: np.ndarray
    design: _Design
    n_obs: dict[str, int]

    @property
    def params(self) -> dict[str, np.ndarray]:
        return self.design.unpack(self.theta)

    @property
    def sigma(self) -> float:
        return float(np.exp(self.params["log_s"]))

    @property
    def tau(self) -> float:
        return float(np.exp(self.log_tau))


def _neg_log_post(
    theta: np.ndarray, cal: Calendar, design: _Design, tau: float, prior_sd: float
) -> tuple[float, np.ndarray]:
    p = design.unpack(theta)
    s = float(np.exp(p["log_s"]))
    log_e, d_month, d_beta, d_delta = _log_exposure(cal, design, p)
    eta = p["mu"] + p["gamma"][design.group] + p["u"][design.container] + log_e

    ex = design.exact
    r = (design.log_kg[ex] - eta[ex]) / s
    a, b = (design.lo[~ex] - eta[~ex]) / s, (design.hi[~ex] - eta[~ex]) / s
    log_z = _log_diff_ndtr(a, b)
    pa, pb = _phi_over(a, log_z), _phi_over(b, log_z)

    loglik = (stats.norm.logpdf(r) - p["log_s"]).sum() + log_z.sum()
    d_eta = np.empty_like(eta)  # dℓ/dη
    d_eta[ex] = r / s
    d_eta[~ex] = (pa - pb) / s
    d_log_s = (r**2 - 1).sum() + (_z_phi_over(a, pa) - _z_phi_over(b, pb)).sum()

    prior = float(0.5 * ((p["u"] / tau) ** 2).sum() + 0.5 * ((p["gamma"] / prior_sd) ** 2).sum())
    prior += float(0.5 * (p["delta"] / prior_sd) ** 2)
    g, c = design.n_groups, design.n_containers
    grad = np.empty(design.size)
    grad[0] = -d_eta.sum()
    grad[1 : 1 + g] = -np.bincount(design.group, weights=d_eta, minlength=g) + p["gamma"] / prior_sd**2
    d_m = d_eta @ d_month
    grad[1 + g : g + MONTHS] = -(d_m[:-1] - d_m[-1])
    grad[g + MONTHS] = -(d_eta @ d_beta)
    grad[g + MONTHS + 1] = -(d_eta @ d_delta) + p["delta"] / prior_sd**2
    grad[g + MONTHS + 2] = -d_log_s
    grad[g + MONTHS + 3 :] = -np.bincount(design.container, weights=d_eta, minlength=c) + p["u"] / tau**2
    return float(-loglik + prior), grad


def _curvature_u(theta: np.ndarray, cal: Calendar, design: _Design, tau: float) -> np.ndarray:
    """−∂²log p/∂u_i² en el máximo: diagonal porque cada u_i solo toca sus visitas (Laplace)."""
    p = design.unpack(theta)
    s = float(np.exp(p["log_s"]))
    log_e = _log_exposure(cal, design, p)[0]
    eta = p["mu"] + p["gamma"][design.group] + p["u"][design.container] + log_e
    ex = design.exact
    a, b = (design.lo[~ex] - eta[~ex]) / s, (design.hi[~ex] - eta[~ex]) / s
    log_z = _log_diff_ndtr(a, b)
    pa, pb = _phi_over(a, log_z), _phi_over(b, log_z)
    info = np.empty_like(eta)
    info[ex] = 1 / s**2
    info[~ex] = ((pa - pb) ** 2 - (_z_phi_over(a, pa) - _z_phi_over(b, pb))) / s**2
    return np.bincount(design.container, weights=info, minlength=design.n_containers) + 1 / tau**2


def _newton_polish(
    x: np.ndarray, cal: Calendar, design: _Design, tau: float, prior_sd: float
) -> tuple[np.ndarray, float, float]:
    """Pasos de Newton con hessiano por diferencias del gradiente analítico.

    L-BFGS-B se para con |grad| ~ 1e-4 y ese punto cambia con el orden de las sumas (BLAS) de cada
    máquina; Newton converge cuadráticamente al mismo óptimo y deja los generados idénticos en el CI.
    """

    def fg(t: np.ndarray) -> tuple[float, np.ndarray]:
        return _neg_log_post(t, cal, design, tau, prior_sd)

    f, g = fg(x)
    for _ in range(NEWTON_STEPS):
        if np.abs(g).max() < NEWTON_GTOL:
            break
        eye = np.eye(x.size) * NEWTON_FD_STEP
        hess = np.array([(fg(x + e)[1] - fg(x - e)[1]) / (2 * NEWTON_FD_STEP) for e in eye])
        step = np.linalg.solve((hess + hess.T) / 2, -g)
        for _ in range(30):
            f_new, g_new = fg(x + step)
            if f_new <= f + 1e-12 * abs(f):
                break
            step /= 2
        x, f, g = x + step, f_new, g_new
    return x, f, float(np.abs(g).max())


def _map(
    cal: Calendar, design: _Design, tau: float, prior_sd: float, start: np.ndarray
) -> optimize.OptimizeResult:
    result = optimize.minimize(
        _neg_log_post,
        start,
        args=(cal, design, tau, prior_sd),
        jac=True,
        method="L-BFGS-B",
        options={"maxiter": 20000, "maxcor": 30, "ftol": 1e-15, "gtol": 1e-8},
    )
    result.x, result.fun, worst = _newton_polish(result.x, cal, design, tau, prior_sd)
    if worst > MAX_GRADIENT:
        raise RuntimeError(f"El modelo de llenado no converge (|grad| = {worst:.1e}): {result.message}")
    return result


def fit_waste(
    obs: pd.DataFrame, inventory: pd.DataFrame, waste: str, cal: Calendar, prior_sd: float
) -> WasteFit:
    """Ajusta un residuo. τ se elige maximizando la verosimilitud marginal de Laplace (S-18)."""
    inv = inventory[inventory["tipo"] == waste].sort_values("id")
    groups = sorted(inv["ubicacion"].unique())
    ids = inv["id"].tolist()
    o = obs[obs["tipo"] == waste]
    pos, gpos = {cid: k for k, cid in enumerate(ids)}, {g: k for k, g in enumerate(groups)}
    design = _Design(
        n_groups=len(groups),
        n_containers=len(ids),
        group=o["ubicacion"].map(gpos).to_numpy(),
        container=o["id"].map(pos).to_numpy(),
        school=o["ubicacion"].eq(SCHOOL).to_numpy(),
        exposure=cal.overlap(o["start"].to_numpy(), o["end"].to_numpy()),
        exact=o["kind"].eq("exact").to_numpy(),
        log_kg=o["log_kg"].to_numpy(dtype=float),
        lo=o["lo"].to_numpy(dtype=float),
        hi=o["hi"].to_numpy(dtype=float),
    )
    seen = np.bincount(design.container, minlength=len(ids)) > 0
    exact_rate = o.loc[o["kind"] == "exact", "log_kg"] - np.log(
        o.loc[o["kind"] == "exact", "dias_desde_ultima"]
    )
    start = np.zeros(design.size)
    start[0], start[len(groups) + MONTHS + 2] = float(exact_rate.mean()), float(np.log(exact_rate.std()))
    state = {"theta": start}

    def neg_marginal(log_tau: float) -> float:
        tau = float(np.exp(log_tau))
        result = _map(cal, design, tau, prior_sd, state["theta"])
        state["theta"] = result.x
        h = _curvature_u(result.x, cal, design, tau)[seen]
        # Laplace sobre los u_i (independientes entre sí): result.fun ya lleva Σu²/2τ²; faltan N·log τ
        # de la normalización de p(u | τ) y ½·log det H; los efectos fijos quedan perfilados
        return float(result.fun + seen.sum() * log_tau + 0.5 * np.log(h).sum())

    best = optimize.minimize_scalar(
        neg_marginal, bounds=LOG_TAU_BOUNDS, method="bounded", options={"xatol": 1e-4}
    )
    tau = float(np.exp(best.x))
    final = _map(cal, design, tau, prior_sd, state["theta"])
    post_var = 1 / _curvature_u(final.x, cal, design, tau)
    return WasteFit(
        waste=waste,
        groups=groups,
        containers=ids,
        theta=final.x,
        log_tau=float(best.x),
        post_var=post_var,
        design=design,
        n_obs={str(k): int(v) for k, v in o["kind"].value_counts().items()},
    )


def _row_weights(cal: Calendar, fit: WasteFit, school: bool) -> np.ndarray:
    p = fit.params
    regular, with_school = _day_weights(cal, p["month"], float(p["beta"]), float(p["delta"]))
    return with_school if school else regular


@dataclass(frozen=True)
class FillModel:
    """Modelo ajustado con el histórico hasta `until`. Predice kg acumulados entre dos instantes."""

    cal: Calendar
    fits: dict[str, WasteFit]
    inventory: pd.DataFrame
    last_emptied: pd.Series
    until: pd.Timestamp
    anchor_day_fraction: float
    thresholds: dict[str, list[float]]

    def _base(self, ids: list[str]) -> tuple[np.ndarray, np.ndarray, list[np.ndarray]]:
        """log-nivel (μ + γ + u), desviación predictiva y pesos diarios de cada contenedor."""
        base, sd, weights = np.empty(len(ids)), np.empty(len(ids)), []
        for k, cid in enumerate(ids):
            waste, location = str(self.inventory.at[cid, "tipo"]), str(self.inventory.at[cid, "ubicacion"])
            fit = self.fits[waste]
            p, i = fit.params, fit.containers.index(cid)
            base[k] = p["mu"] + p["gamma"][fit.groups.index(location)] + p["u"][i]
            sd[k] = np.sqrt(fit.sigma**2 + fit.post_var[i])
            weights.append(_row_weights(self.cal, fit, location == SCHOOL))
        return base, sd, weights

    def log_accumulation(
        self, ids: list[str], start: pd.Series | pd.DatetimeIndex, end: pd.Series | pd.DatetimeIndex
    ) -> tuple[np.ndarray, np.ndarray]:
        """Media y desviación de log(kg acumulados) entre `start` y `end` (ec. @eq-s2-model)."""
        base, sd, weights = self._base(ids)
        overlap = self.cal.overlap(_days(start), _days(end))
        exposure = np.array([overlap.getrow(k) @ w for k, w in enumerate(weights)]).ravel()
        return base + np.log(exposure), sd

    def accumulation(
        self,
        ids: list[str],
        start: pd.Series | pd.DatetimeIndex,
        end: pd.Series | pd.DatetimeIndex,
        level: float,
    ) -> pd.DataFrame:
        """kg esperados (topados en la capacidad), mediana, intervalo de predicción y P(≥ capacidad)."""
        eta, sd = self.log_accumulation(ids, start, end)
        cap = self.inventory.loc[ids, "capacidad_kg"].to_numpy(dtype=float)
        z = stats.norm.ppf(0.5 + level / 2)
        log_cap = np.log(cap)
        # E[min(A, c)] de una lognormal: parte por debajo de c más c · P(A ≥ c)
        below = np.exp(eta + sd**2 / 2) * stats.norm.cdf((log_cap - eta - sd**2) / sd)
        p_full = stats.norm.sf((log_cap - eta) / sd)
        return pd.DataFrame(
            {
                "id": ids,
                "kg_mean": below + cap * p_full,
                "kg_median": np.minimum(np.exp(eta), cap),
                "kg_low": np.minimum(np.exp(eta - z * sd), cap),
                "kg_high": np.minimum(np.exp(eta + z * sd), cap),
                "p_full": p_full,
                "log_mean": eta,
                "log_sd": sd,
            }
        )

    def fill_times(
        self, ids: list[str], start: pd.Series | pd.DatetimeIndex, quantiles: tuple[float, ...]
    ) -> pd.DataFrame:
        """Cuantiles del instante en que se llena: el primero T con P(acumulado(T) ≥ capacidad) ≥ q."""
        base, sd, weights = self._base(ids)
        cap = self.inventory.loc[ids, "capacidad_kg"].to_numpy(dtype=float)
        s = _days(start)
        out: dict[str, object] = {"id": ids}
        for q in quantiles:
            target = np.exp(np.log(cap) - base + sd * stats.norm.ppf(q))
            times = np.full(len(ids), np.nan)
            for k, w in enumerate(weights):
                cum = np.concatenate([[0.0], np.cumsum(w)])
                day = int(np.floor(s[k]))
                goal = cum[day] + (s[k] - day) * w[day] + target[k]
                j = int(np.searchsorted(cum, goal)) - 1
                if j < len(w):
                    times[k] = j + (goal - cum[j]) / w[j]
            out[f"q{round(q * 100):02d}"] = CALENDAR_START + pd.to_timedelta(times, unit="D")
        return pd.DataFrame(out)

    def state(self, at: pd.Timestamp, horizon: pd.Timestamp, level: float) -> pd.DataFrame:
        """Estado de cada contenedor en `at` y riesgo de desborde antes de `horizon`, desde su vaciado."""
        ids = self.inventory.index.tolist()
        start = pd.DatetimeIndex(self.last_emptied.reindex(ids))
        if (start > at).any():
            raise ValueError("Hay contenedores vaciados después del instante pedido")
        now = self.accumulation(ids, start, pd.DatetimeIndex([at] * len(ids)), level)
        later = self.accumulation(ids, start, pd.DatetimeIndex([horizon] * len(ids)), level)
        fill = self.fill_times(ids, start, (0.1, 0.5, 0.9))
        inv = self.inventory.loc[ids]
        return pd.DataFrame(
            {
                "id": ids,
                "tipo": inv["tipo"].to_numpy(),
                "capacity_kg": inv["capacidad_kg"].to_numpy(),
                "last_emptied": start,
                "visits": self.fits_visits(ids),
                "kg_mean": now["kg_mean"].to_numpy(),
                "kg_low": now["kg_low"].to_numpy(),
                "kg_high": now["kg_high"].to_numpy(),
                "p_full_now": now["p_full"].to_numpy(),
                "p_overflow": later["p_full"].to_numpy(),
                "kg_horizon": later["kg_mean"].to_numpy(),
                "fill_q10": fill["q10"].to_numpy(),
                "fill_q50": fill["q50"].to_numpy(),
                "fill_q90": fill["q90"].to_numpy(),
            }
        ).set_index("id")

    def fits_visits(self, ids: list[str]) -> np.ndarray:
        counts = {
            cid: int(n)
            for fit in self.fits.values()
            for cid, n in zip(
                fit.containers,
                np.bincount(fit.design.container, minlength=fit.design.n_containers),
                strict=True,
            )
        }
        return np.array([counts[cid] for cid in ids])

    def summary(self) -> dict[str, dict[str, object]]:
        out: dict[str, dict[str, object]] = {}
        for waste, fit in self.fits.items():
            p = fit.params
            out[waste] = {
                "sigma_log": round(fit.sigma, 4),
                "tau_log": round(fit.tau, 4),
                "base_kg_per_day": round(float(np.exp(p["mu"])), 3),
                "yearly_growth": round(float(np.expm1(p["beta"])), 4),
                "school_break_factor": round(float(np.exp(p["delta"])), 3),
                "monthly_factor": {str(k + 1): round(float(np.exp(v)), 3) for k, v in enumerate(p["month"])},
                "location_factor": {
                    g: round(float(np.exp(v)), 3) for g, v in zip(fit.groups, p["gamma"], strict=True)
                },
                "observations": fit.n_obs,
                "containers_without_history": int((self.fits_visits(fit.containers) == 0).sum()),
                "state_cuts": {
                    state: round(cut, 4)
                    for state, cut in zip(STATE_ORDER[1:], self.thresholds[waste][1:-1], strict=True)
                },
            }
        return out


def fit_fill_model(
    history: pd.DataFrame,
    containers: pd.DataFrame,
    until: pd.Timestamp,
    anchor_day_fraction: float,
    location_prior_sd: float,
) -> FillModel:
    """Ajusta con las visitas hasta `until` incluido. Los contenedores sin visitas quedan con su prior."""
    train = history[history["fecha"] <= until]
    inventory = containers[containers["tipo"].isin(("TEX", "ACE"))].set_index("id", drop=False)
    thresholds = state_thresholds(train, inventory.reset_index(drop=True))
    obs = observations(train, inventory.reset_index(drop=True), thresholds, anchor_day_fraction)
    cal = Calendar()
    fits = {
        w: fit_waste(obs, inventory.reset_index(drop=True), w, cal, location_prior_sd) for w in ("TEX", "ACE")
    }
    anchor = pd.Timedelta(days=anchor_day_fraction)
    last_visit = train.groupby("id")["fecha"].max() + anchor
    installed = inventory["fecha_alta"] + anchor
    last_emptied = last_visit.reindex(inventory.index).fillna(installed)
    return FillModel(
        cal=cal,
        fits=fits,
        inventory=inventory[["tipo", "ubicacion", "capacidad_kg"]],
        last_emptied=last_emptied,
        until=until,
        anchor_day_fraction=anchor_day_fraction,
        thresholds=thresholds,
    )
