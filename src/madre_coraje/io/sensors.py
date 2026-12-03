from __future__ import annotations

import pandas as pd

from madre_coraje.io.paths import SENSORS_CSV
from madre_coraje.io.schemas import SensorsSchema


def load_sensor_readings() -> pd.DataFrame:
    df = pd.read_csv(SENSORS_CSV, parse_dates=["fecha_hora"])
    return SensorsSchema.validate(df)
