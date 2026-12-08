from __future__ import annotations

import yaml

from madre_coraje.params import Params, _values, load_params, load_raw, param_sources


def test_every_param_has_a_source() -> None:
    sources = param_sources()
    assert sources
    assert all(source.strip() for source in sources.values())


def test_params_load_and_match_statement() -> None:
    p = load_params()
    assert p.waste["TEX"].vehicle_capacity_kg == 1400
    assert p.waste["ACE"].vehicle_capacity_kg == 600
    assert p.operations.shift_start_min == 8 * 60
    assert p.operations.shift_end_min == 15 * 60
    assert p.operations.restricted_end_min == 11 * 60


def test_team_decisions_point_to_assumptions() -> None:
    sources = param_sources()
    for key in (
        "policy.max_overflow_risk_s2.TEX",
        "policy.max_overflow_risk_s2.ACE",
        "solver.solution_limit",
    ):
        assert sources[key].startswith("assumption:S-")


def test_times_survive_dvc_rewriting_params_without_quotes() -> None:
    # dvc exp run -S guarda 15:00 sin comillas; yaml.safe_load lo lee como 900 (sexagesimal)
    raw = yaml.safe_load(yaml.safe_dump(load_raw()).replace("'15:00'", "15:00").replace("'11:00'", "11:00"))
    assert raw["operations"]["shift_end"]["value"] == 900
    ops = Params.model_validate(_values(raw)).operations
    assert (ops.shift_end, ops.restricted_window_end) == ("15:00", "11:00")
