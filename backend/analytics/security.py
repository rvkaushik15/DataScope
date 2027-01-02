
import csv
import io
import re
import unicodedata


# ==========================================
# SECURITY CONFIGURATION
# ==========================================

FORMULA_PREFIXES = ("=", "+", "-", "@")

CONTROL_PREFIXES = ("\t", "\r", "\n")

SIGNED_NUMBER = re.compile(
    r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)"
    r"(?:[eE][+-]?[0-9]+)?"
)


# ==========================================
# 1. SANITIZE INDIVIDUAL CSV CELLS
# ==========================================

def sanitize_csv_cell(value: str) -> str:
    """
    Neutralize potentially dangerous spreadsheet
    formulas while preserving legitimate numbers.
    """

    if not value:
        return value

    # Normalize Unicode characters for inspection.

    normalized = unicodedata.normalize(
        "NFKC",
        value
    )

    # Inspect the value without leading whitespace.

    # Some spreadsheet readers skip hidden control and format characters.
    start = 0
    for char in normalized:
        if not char.isspace() and unicodedata.category(char) not in {"Cf", "Cc"}:
            break
        start += 1
    candidate = normalized[start:]

    # Preserve legitimate numerical values,
    # including negative numbers and scientific
    # notation.

    if SIGNED_NUMBER.fullmatch(value):
        return value

    # Neutralize formula-like values and
    # leading control characters.

    if (
        normalized.startswith(CONTROL_PREFIXES)
        or candidate.startswith(FORMULA_PREFIXES)
    ):
        return "'" + value

    return value


# ==========================================
# 2. SANITIZE COMPLETE CSV EXPORT
# ==========================================

def sanitize_csv_export(csv_content: str) -> str:
    """
    Sanitize CSV headers and data cells before
    downloading the analyzed dataset.

    Does not modify the original ML inputs.
    """

    source = io.StringIO(
        csv_content,
        newline=""
    )

    destination = io.StringIO(
        newline=""
    )

    reader = csv.reader(source)

    writer = csv.writer(
        destination,
        quoting=csv.QUOTE_ALL
    )

    for row in reader:

        sanitized_row = [
            sanitize_csv_cell(cell)
            for cell in row
        ]

        writer.writerow(sanitized_row)

    return destination.getvalue()
