from __future__ import annotations

from madre_coraje.params import load_params, param_sources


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
