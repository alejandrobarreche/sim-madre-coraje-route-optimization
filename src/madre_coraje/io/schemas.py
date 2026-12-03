from __future__ import annotations

import pandera.pandas as pa
from pandera.typing import Series

WASTE_TYPES = ["TEX", "ACE"]
OBSERVED_STATES = ["casi vacío", "medio", "lleno", "desbordado"]


class ContainersSchema(pa.DataFrameModel):
    id: Series[str] = pa.Field(unique=True, str_matches=r"^(TEX|ACE)-\d{3}$")
    tipo: Series[str] = pa.Field(isin=WASTE_TYPES)
    barrio: Series[str]
    ubicacion: Series[str]
    lat: Series[float] = pa.Field(in_range={"min_value": 36.5, "max_value": 36.9})
    lon: Series[float] = pa.Field(in_range={"min_value": -6.3, "max_value": -5.9})
    capacidad_kg: Series[float] = pa.Field(gt=0)
    zona_restringida: Series[bool]
    sector_actual: Series[str]
    fecha_alta: Series[pa.DateTime]

    class Config:
        strict = True


class HistorySchema(pa.DataFrameModel):
    fecha: Series[pa.DateTime]
    id: Series[str] = pa.Field(str_matches=r"^(TEX|ACE)-\d{3}$")
    tipo: Series[str] = pa.Field(isin=WASTE_TYPES)
    kg_recogidos: Series[float] = pa.Field(ge=0, nullable=True)
    estado_observado: Series[str] = pa.Field(isin=OBSERVED_STATES)
    dias_desde_ultima: Series[int] = pa.Field(gt=0)

    class Config:
        strict = True


class SensorsSchema(pa.DataFrameModel):
    fecha_hora: Series[pa.DateTime]
    id: Series[str] = pa.Field(str_matches=r"^(TEX|ACE)-\d{3}$")
    tipo: Series[str] = pa.Field(isin=WASTE_TYPES)
    nivel_pct: Series[float] = pa.Field(in_range={"min_value": 0, "max_value": 100}, nullable=True)

    class Config:
        strict = True
