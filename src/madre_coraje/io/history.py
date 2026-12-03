from __future__ import annotations

import pandas as pd

from madre_coraje.io.paths import HISTORY_CSV
from madre_coraje.io.schemas import HistorySchema


def load_history() -> pd.DataFrame:
    df = pd.read_csv(HISTORY_CSV, parse_dates=["fecha"])
    return HistorySchema.validate(df)
