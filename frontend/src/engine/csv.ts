import type { ColumnStatistics, CorrelationResult, DatasetOverview } from "../types/analysis";

type Row = Record<string, string | number | null>;
type Prepared = {
  overview: DatasetOverview;
  missing_values: Record<string, number>;
  statistics: ColumnStatistics[];
  correlation: CorrelationResult;
  standard: number[][];
  rows: Row[];
};

const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;
const missing = /^(?:|#n\/a(?: n\/a)?|#na|[-+]?1\.#(?:ind|qnan)|[-+]?nan|<na>|n\/?a|null|none|[-+]?inf(?:inity)?)$/iu;
const targets = new Set(["quality", "is_anomaly", "class", "ds_anomaly", "ds_anomaly_score"]);
const canonical = (s: string) => s.trim().normalize("NFKC").toLowerCase();

// Export the exact value of an input cell even when the model used a parsed
// number or missing value. Only store exceptions, local to the worker. The
// side table is never serialized to the report or retained after rows expire.
const rawCells = new WeakMap<Row, Map<string, string>>();
function remember(row: Row, name: string, original: string) {
  let overrides = rawCells.get(row);
  if (!overrides) {
    overrides = new Map();
    rawCells.set(row, overrides);
  }
  overrides.set(name, original);
}

// Count only separators outside quotes in the first nonblank logical record.
function detectDelimiter(text: string) {
  const options = [",", ";", "\t", "|"];
  const counts = [0, 0, 0, 0];
  let quoted = false;
  let content = false;
  for (const c of text) {
    if (c === '"') quoted = !quoted;
    if (!quoted && (c === "\r" || c === "\n")) {
      if (content) break;
      counts.fill(0);
      continue;
    }
    if (c.trim()) content = true;
    const index = options.indexOf(c);
    if (!quoted && index !== -1) counts[index]++;
  }
  if (!content) throw new Error("The uploaded CSV file is empty.");
  return options[counts.indexOf(Math.max(...counts))];
}

function parse(text: string) {
  const separator = detectDelimiter(text);
  const records: string[][] = [];
  let record: string[] = [];
  let value = "";
  let quoted = false;
  let closed = false;
  let start = 0;
  const invalid = () => new Error("Check the quotation marks in CSV record " + (records.length + 1) + ".");
  function field() {
    if (record.length >= 100) throw new Error("Use at most 100 columns.");
    if (value.length > 131072 && Array.from(value).length > 131072) {
      throw new Error("A CSV field exceeds 131,072 characters.");
    }
    record.push(value);
    closed = false;
    value = "";
  }

  for (let i = 0; i <= text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === undefined) throw invalid();
      if (c !== '"') value += c;
      else if (text[i + 1] === '"') { value += '"'; i++; }
      else { quoted = false; closed = true; }
      if (value.length > 262144) throw new Error("A CSV field exceeds 131,072 characters.");
    } else if (c === undefined || c === "\r" || c === "\n") {
      if (record.length || text.slice(start, i).trim()) {
        field();
        if (records.length > 10000) throw new Error("Maximum 10,000 rows supported.");
        if (records.length && record.length !== records[0].length) {
          throw new Error("CSV record " + (records.length + 1) + " has " + record.length +
            " fields. The header has " + records[0].length + ".");
        }
        records.push(record);
      }
      record = [];
      closed = false;
      value = "";
      if (c === "\r" && text[i + 1] === "\n") i++;
      start = i + 1;
    } else if (c === separator) {
      field();
    } else if (closed) {
      throw invalid();
    } else if (c === '"') {
      if (value) throw invalid();
      quoted = true;
    } else {
      value += c;
      if (value.length > 262144) throw new Error("A CSV field exceeds 131,072 characters.");
    }
  }
  return records;
}

function summarize(column: string, observed: number[], values: (number | null)[]) {
  observed.sort((a, b) => a - b);
  const min = observed[0], max = observed[observed.length - 1];
  const lo = observed[(observed.length - 1) >> 1], hi = observed[observed.length >> 1];
  const median = Number.isFinite(hi - lo) ? lo + (hi - lo) / 2 : lo / 2 + hi / 2;
  const n = values.length;
  // Work near zero to avoid cancellation when values have a large common offset.
  // Rescale before squaring so finite quantities can span very different units.
  const scale = Math.max(Math.abs(min), Math.abs(max));
  const centered = values.map((item) => {
    const delta = (item ?? median) - median;
    return Number.isFinite(delta) ? delta / scale : (item ?? median) / scale - median / scale;
  });
  const offset = centered.reduce((sum, x) => sum + x, 0) / n;
  const mean = median + offset * scale;
  const variance = centered.reduce((sum, x) => sum + (x - offset) ** 2, 0) / n;
  const sd = Math.sqrt(variance);
  const std = sd * Math.sqrt(n / (n - 1)) * scale;
  if (!sd || !Number.isFinite(std) || !Number.isFinite(mean)) {
    throw new Error("Rescale extreme values in " + column + " before analysis.");
  }
  const stats: ColumnStatistics = { column, count: n, mean, std, min, median, max };
  return { stats, z: centered.map((x) => (x - offset) / sd) };
}

export function prepare(text: string): Prepared {
  if (text.length > 5 * 1024 * 1024 || new TextEncoder().encode(text).length > 5 * 1024 * 1024) {
    throw new Error("File size cannot exceed 5 MB.");
  }
  if (text.includes("\0")) throw new Error("Use a plain UTF-8 CSV file.");
  const records = parse(text.replace(/^\uFEFF/u, ""));
  const header = records.shift()!.map((s) => s.trim());
  const normalized = header.map(canonical);
  if (header.some((s) => !s || Array.from(s).length > 128)) {
    throw new Error("Give each column a name between 1 and 128 characters.");
  }
  if (new Set(normalized).size !== normalized.length) {
    throw new Error("Duplicate column names. Give each column a unique name.");
  }
  if (records.length < 10) throw new Error("The dataset must contain at least 10 rows.");

  const columns: string[] = [];
  const numericFeatures: string[] = [];
  const missingCounts: [string, number][] = [];
  const statistics: ColumnStatistics[] = [];
  const standardized: number[][] = [];
  // Keys such as "__proto__" must be harmless even before structured cloning.
  const rows: Row[] = records.map(() => Object.create(null));
  for (const [j, column] of header.entries()) {
    if (targets.has(normalized[j])) continue;
    columns.push(column);
    const numbers: number[] = [];
    let count = 0;
    let isNumber = true;
    for (let i = 0; i < records.length; i++) {
      const original = records[i][j];
      const token = original.trim();
      if (missing.test(token)) {
        rows[i][column] = null;
        if (original) remember(rows[i], column, original);
        count++;
      } else {
        rows[i][column] = original;
        if (numeric.test(token)) {
          const parsed = Number(token);
          if (!Number.isFinite(parsed)) throw new Error("Rescale extreme values in " + column + " before analysis.");
          numbers.push(parsed);
        } else isNumber = false;
      }
    }
    missingCounts.push([column, count]);
    if (!isNumber || !numbers.length) continue;

    const values = rows.map((row) => {
      const original = row[column];
      const value = original === null ? null : Number(original);
      if (typeof original === "string" && original !== String(value)) remember(row, column, original);
      row[column] = value;
      return value;
    });
    if (!numbers.some((x) => x !== numbers[0])) continue;
    if (numericFeatures.length === 50) throw new Error("A maximum of 50 varying numerical features is supported.");
    const { stats, z } = summarize(column, numbers, values);
    statistics.push(stats);
    standardized.push(z);
    numericFeatures.push(column);
  }
  if (numericFeatures.length < 2) throw new Error("At least two varying numerical columns are required.");

  const unique = new Set(rows.map((r) => JSON.stringify(columns.map((column) => r[column]))));
  const overview: DatasetOverview = {
    total_rows: rows.length,
    total_columns: columns.length,
    missing_values: missingCounts.reduce((n, entry) => n + entry[1], 0),
    duplicate_rows: rows.length - unique.size,
    numeric_columns: numericFeatures.length,
    numeric_features: numericFeatures,
    columns,
  };
  const values = standardized.map(() => Array<number>(standardized.length).fill(1));
  for (let i = 0; i < standardized.length; i++) {
    for (let j = 0; j < i; j++) {
      let product = 0;
      for (let k = 0; k < rows.length; k++) product += standardized[i][k] * standardized[j][k];
      values[i][j] = values[j][i] = Math.max(-1, Math.min(1, product / rows.length));
    }
  }
  return {
    overview,
    missing_values: Object.fromEntries(missingCounts),
    statistics,
    correlation: { columns: numericFeatures, values },
    standard: rows.map((_, i) => standardized.map((z) => z[i])),
    rows,
  };
}

function quote(value: Row[string]) {
  const original = String(value ?? "");
  const normalized = original.normalize("NFKC");
  const candidate = normalized.replace(/^[\s\p{Cf}\p{Cc}]+/u, "");
  const dangerous = !numeric.test(original) &&
    (/^[=+\-@]/u.test(candidate) || /^[\t\r\n]/u.test(normalized));
  return '"' + (dangerous ? "'" : "") + original.replaceAll('"', '""') + '"';
}

export function exportCSV(rows: Row[], columns: string[], scores: number[], flags: boolean[]) {
  if (scores.length !== rows.length || flags.length !== rows.length || !scores.every(Number.isFinite)) {
    throw new Error("The analysis results are incomplete. Run the analysis again.");
  }
  const lines = [[...columns, "ds_anomaly", "ds_anomaly_score"].map(quote).join(",")];
  rows.forEach((row, i) => {
    const originals = rawCells.get(row);
    const cells = columns.map((name) => quote(originals?.get(name) ?? row[name]));
    cells.push(quote(Number(flags[i])), quote(scores[i]));
    lines.push(cells.join(","));
  });
  return lines.join("\r\n") + "\r\n";
}
