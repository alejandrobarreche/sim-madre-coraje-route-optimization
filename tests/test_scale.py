"""Red sintética del tamaño real y descomposición por nave (#24, S-28, S-29)."""

from __future__ import annotations

import pandas as pd
import pytest

from madre_coraje.io.network import load_depot
from madre_coraje.params import Params, Solver
from madre_coraje.routing.scale import (
    SyntheticNetwork,
    curve_problem,
    depot_problems,
    jerez_template,
    run_scale_benchmark,
    synthetic_network,
)

SHARE = {"TEX": 11 / 60, "ACE": 7 / 30}


@pytest.fixture(scope="module")
def template(containers: pd.DataFrame) -> pd.DataFrame:
    depot = load_depot()
    return jerez_template(containers, depot.lat, depot.lon)


@pytest.fixture(scope="module")
def network(template: pd.DataFrame, params: Params) -> SyntheticNetwork:
    return synthetic_network(template, params)


def test_network_has_the_real_size(network: SyntheticNetwork, params: Params) -> None:
    """ENUNCIADO#datos-reales-de-la-entidad: 20 naves y 1.512 contenedores, 1.033 de ropa y 479 de aceite."""
    assert len(network.depots) == params.scale.depots == 20
    counts = network.containers["tipo"].value_counts().to_dict()
    assert counts == {"TEX": 1033, "ACE": 479}
    assert network.containers["id"].is_unique
    assert set(network.containers["depot"]) <= set(network.depots["id"])


def test_template_keeps_jerez_distances(
    template: pd.DataFrame, distances: pd.DataFrame, params: Params
) -> None:
    # línea recta × 1,35 desde la plantilla reproduce la matriz del caso (error de la proyección < 2 %)
    straight = (template["dx"] ** 2 + template["dy"] ** 2) ** 0.5 * params.scale.detour_factor
    real = distances.loc[params.operations.depot_id].drop(params.operations.depot_id).to_numpy()
    assert (abs(straight.to_numpy() - real) <= 0.02 * real + 0.01).all()


def test_network_is_deterministic(template: pd.DataFrame, network: SyntheticNetwork, params: Params) -> None:
    again = synthetic_network(template, params)
    pd.testing.assert_frame_equal(again.containers, network.containers)


def test_each_container_goes_to_its_nearest_depot(network: SyntheticNetwork) -> None:
    c, d = network.containers, network.depots.set_index("id")
    own = ((c["x"] - c["depot"].map(d["x"])) ** 2 + (c["y"] - c["depot"].map(d["y"])) ** 2) ** 0.5
    for depot in d.itertuples():
        assert (own <= ((c["x"] - depot.x) ** 2 + (c["y"] - depot.y) ** 2) ** 0.5 + 1e-9).all()


def test_depot_problems_cover_every_depot_and_waste(network: SyntheticNetwork, params: Params) -> None:
    problems = depot_problems(network, SHARE, params)
    assert len(problems) == 2 * params.scale.depots
    for _, problem in problems:
        assert problem.depot in problem.distances.index
        assert {n.id for n in problem.nodes} <= set(problem.distances.index)


@pytest.mark.slow
def test_scale_benchmark_routes_pass_the_validator(template: pd.DataFrame, params: Params) -> None:
    small = params.model_copy(
        update={
            "solver": Solver(solution_limit=50, time_limit_s=10),
            "scale": params.scale.model_copy(update={"depots": 4, "cities": 2, "curve_sizes": (8,)}),
        }
    )
    result = run_scale_benchmark(template, SHARE, small)
    assert result["summary"]["instances"] == 8
    assert result["summary"]["all_valid"], [r["violations"] for r in result["instances"] if r["violations"]]
    assert result["summary"]["visited"] + result["summary"]["postponed"] == result["summary"]["candidates"]
    assert result["curve"][0]["candidates"] == 8


def test_curve_problem_has_requested_size(template: pd.DataFrame, params: Params) -> None:
    problem = curve_problem(template, 12, params)
    assert len(problem.nodes) == 12
    assert all(node.mandatory for node in problem.nodes)
