from __future__ import annotations

import pandas as pd
import pytest

from madre_coraje.io.network import load_containers, load_distances
from madre_coraje.params import Params, load_params
from madre_coraje.routing.model import container_index
from madre_coraje.routing.validate import ContainerInfo


@pytest.fixture(scope="session")
def params() -> Params:
    return load_params()


@pytest.fixture(scope="session")
def containers() -> pd.DataFrame:
    return load_containers()


@pytest.fixture(scope="session")
def distances() -> pd.DataFrame:
    return load_distances()


@pytest.fixture(scope="session")
def index(containers: pd.DataFrame) -> dict[str, ContainerInfo]:
    return dict(container_index(containers))
