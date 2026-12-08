from __future__ import annotations

import zipfile
from pathlib import Path

import pandas as pd

FIXED_ZIP_TIME = (2026, 1, 1, 0, 0, 0)


def write_workbook(path: Path, sheets: dict[str, pd.DataFrame]) -> Path:
    """Escribe un .xlsx con una hoja por tabla y bytes estables entre ejecuciones."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with pd.ExcelWriter(path, engine="openpyxl") as writer:
        for name, frame in sheets.items():
            frame.to_excel(writer, sheet_name=name, index=False)
            sheet = writer.sheets[name]
            for column in sheet.columns:
                width = max(len(str(cell.value)) if cell.value is not None else 0 for cell in column)
                sheet.column_dimensions[column[0].column_letter].width = min(max(width + 2, 10), 40)
    normalize_workbook(path)
    return path


def normalize_workbook(path: Path) -> None:
    # openpyxl fecha los ficheros internos del zip y docProps con la hora actual: el .xlsx cambiaría en
    # cada `dvc repro` aunque los datos no cambien y ensuciaría los diffs de los PR.
    with zipfile.ZipFile(path) as source:
        entries = [(info, source.read(info.filename)) for info in source.infolist()]
    with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as target:
        for info, data in entries:
            payload = _strip_timestamps(data) if info.filename == "docProps/core.xml" else data
            fixed = zipfile.ZipInfo(info.filename, date_time=FIXED_ZIP_TIME)
            fixed.compress_type = zipfile.ZIP_DEFLATED
            target.writestr(fixed, payload)


def _strip_timestamps(core_xml: bytes) -> bytes:
    text = core_xml.decode("utf-8")
    for tag in ("dcterms:created", "dcterms:modified"):
        start = text.find(f"<{tag}")
        if start == -1:
            continue
        open_end = text.find(">", start) + 1
        close = text.find(f"</{tag}>", open_end)
        text = text[:open_end] + "2026-01-01T00:00:00Z" + text[close:]
    return text.encode("utf-8")
