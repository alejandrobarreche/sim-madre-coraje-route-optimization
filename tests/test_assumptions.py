from __future__ import annotations

from madre_coraje.params import param_sources
from madre_coraje.pipeline import load_assumptions, sync_assumptions_doc

REQUIRED = {
    "id",
    "titulo",
    "supuesto",
    "justificacion",
    "impacto",
    "fuente",
    "estado",
    "responsable",
}


def test_assumptions_are_well_formed() -> None:
    items = load_assumptions()
    ids = [a["id"] for a in items]
    assert len(ids) == len(set(ids))
    for item in items:
        assert item.keys() >= REQUIRED, item["id"]
        assert item["estado"] in {"propuesto", "validado", "descartado"}


def test_params_reference_existing_assumptions() -> None:
    ids = {a["id"] for a in load_assumptions()}
    referenced = {
        s.removeprefix("assumption:") for s in param_sources().values() if s.startswith("assumption:")
    }
    assert referenced <= ids


def test_assumptions_doc_in_sync() -> None:
    assert sync_assumptions_doc(write=False) is False
