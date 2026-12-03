from __future__ import annotations

from collections.abc import Mapping

import pandas as pd

from madre_coraje.io.network import load_containers
from madre_coraje.routing.validate import ContainerInfo


def container_index(containers: pd.DataFrame | None = None) -> Mapping[str, ContainerInfo]:
    df = load_containers() if containers is None else containers
    return {
        str(row.id): ContainerInfo(waste=str(row.tipo), restricted=bool(row.zona_restringida))
        for row in df.itertuples(index=False)
    }
