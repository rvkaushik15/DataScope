"""CSV validation shared by the HTTP endpoint and direct analysis callers."""
import csv
import io
import math
import re
import unicodedata

import pandas as pd

from .security import SIGNED_NUMBER

MAX_ROWS = 10_000
MAX_COLUMNS = 100
MAX_HEADER_LENGTH = 128
DELIMITERS = ",;\t|"
RESERVED = {"quality", "is_anomaly", "class", "ds_anomaly", "ds_anomaly_score"}
MISSING = re.compile(
    r"(?:|#n/a(?: n/a)?|#na|[-+]?1\.#(?:ind|qnan)|[-+]?nan|<na>|n/?a|null|none|[-+]?inf(?:inity)?)",
    re.IGNORECASE,
)


def canonical(name):
    return unicodedata.normalize("NFKC", name.strip()).lower()


def validate_headers(columns):
    names = [str(c).strip() for c in columns]
    if len(names) > MAX_COLUMNS:
        raise ValueError(f"Use at most {MAX_COLUMNS} input columns.")
    if not names or not all(names):
        raise ValueError("Each column needs a non-empty name.")
    if any(len(c) > MAX_HEADER_LENGTH for c in names):
        raise ValueError(f"Use at most {MAX_HEADER_LENGTH} characters per column name.")
    if len({canonical(name) for name in names}) != len(names):
        raise ValueError("Column names must be unique, ignoring case and surrounding spaces.")
    return names


def detect_delimiter(text):
    counts = dict.fromkeys(DELIMITERS, 0)
    quoted = False
    for char in text:
        if char == '"':
            quoted = not quoted
        elif not quoted:
            if char in "\r\n":
                break
            if char in counts:
                counts[char] += 1
    return max(counts, key=counts.get)


def read_csv(text):
    if "\0" in text:
        raise ValueError("CSV files cannot contain NUL characters.")
    text = re.sub(r"\A(?:[^\S\r\n]*[\r\n])+", "", text)
    rows = csv.reader(
        io.StringIO(text, newline=""),
        delimiter=detect_delimiter(text),
        strict=True,
    )
    try:
        # Validate before DataFrame creation. A permissive parser can silently
        # rename repeated fields or interpret an extra cell as a row index.
        headers = validate_headers(next(rows, []))
        records = []
        for row in rows:
            if not row or (len(row) == 1 and not row[0].strip()):
                continue
            if len(row) != len(headers):
                raise ValueError(f"CSV record {len(records) + 2} does not match the header width.")
            if len(records) >= MAX_ROWS:
                raise ValueError("Maximum 10,000 rows supported.")
            records.append(row)
    except csv.Error as exc:
        raise ValueError("Check CSV quoting and use at most 131,072 characters per cell.") from exc
    return pd.DataFrame(records, columns=headers)


def prepare_frame(df):
    """Normalize missing cells before counting duplicates or fitting the model."""
    df = df.reset_index(drop=True).copy()
    df.columns = validate_headers(df.columns)
    df = df.loc[:, [canonical(c) not in RESERVED for c in df.columns]]
    parsed = {}
    for name, series in df.items():
        values = []
        numeric = True
        for value in series:
            if pd.isna(value):
                values.append(None)
                continue
            token = str(value).strip()
            if MISSING.fullmatch(token):
                values.append(None)
                continue
            if SIGNED_NUMBER.fullmatch(token):
                if not math.isfinite(float(token)):
                    raise ValueError("A numeric value exceeds the supported range. Rescale the data.")
            else:
                numeric = False
            values.append(value)
        if numeric:
            values = [float(v) if v is not None else None for v in values]
        parsed[name] = values
    return pd.DataFrame(parsed, index=df.index), df
