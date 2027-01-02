import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { prepare, exportCSV } from "../src/engine/csv.ts";

const csv = (header, body = i => [i, 2 * i], n = 10, sep = ",") =>
  [header, ...Array.from({ length: n }, (_, i) => body(i).join(sep))].join("\r\n");
const sample = name => readFileSync(new URL("../../datasets/" + name + ".csv", import.meta.url), "utf8");
function near(a, b, tolerance = 1e-10) {
  assert.ok(Math.abs(a - b) <= tolerance, a + " differs from " + b);
}

test("the bundled wine data has 1,599 rows and 11 features, excluding the target", () => {
  const { overview, statistics, correlation } = prepare(sample("winequality-red"));
  assert.equal(overview.total_rows, 1599);
  assert.equal(overview.numeric_columns, 11);
  assert.equal(overview.duplicate_rows, 240);
  assert.ok(!overview.columns.includes("quality"));
  near(statistics[0].mean, 8.3196372733);
  near(statistics[0].std, 1.74109631813);
  near(correlation.values[0][1], -0.25613089477);
});

test("the server metrics have identical model inputs with or without ground truth", () => {
  const metrics = prepare(sample("server_metrics"));
  assert.equal(metrics.rows.length, 500);
  assert.deepEqual(prepare(sample("server_metrics_labelled")), metrics);
  near(metrics.statistics[0].mean, 47.3058);
});

test("label and prior score columns are stripped before all calculations, rows and exports", () => {
  const parsed = prepare(csv(" x ,y,QUALITY , ClAsS , ＩＳ_Anomaly,Ds_Anomaly,ds_anomaly_SCORE", i =>
    [i, i * 4, "", 3, i * 5, 0, i / 4]));
  assert.deepEqual(parsed.overview.columns, ["x", "y"]);
  assert.equal(parsed.overview.total_columns, 2);
  assert.equal(parsed.overview.missing_values, 0);
  assert.deepEqual(Object.keys(parsed.rows[0]), ["x", "y"]);
  assert.deepEqual(parsed.missing_values, { x: 0, y: 0 });
});

test("handles BOM, empty lines, quoted headers, embedded newlines and escaped quotes", () => {
  for (const sep of [",", "\t", "|", ";"]) {
    const header = ["x", "y", '"details,|,;,"'].join(sep);
    const input = "\uFEFF\r\n" + csv(header, i => [i, -i, '"said ""yes""\r\nor,no"'], 10, sep) + "\n\n";
    const parsed = prepare(input);
    assert.equal(parsed.rows.length, 10);
    assert.equal(parsed.rows[0]["details,|,;,"], 'said "yes"\r\nor,no');
    assert.deepEqual(parsed.overview.numeric_features, ["x", "y"]);
  }
});

test("rejects malformed quoting, mismatched widths, ambiguous headers, binary and empty files", () => {
  assert.throws(() => prepare(" \n"), /empty/);
  assert.throws(() => prepare("a,b\n1,\0"), /UTF-8/);
  assert.throws(() => prepare("a,b\n1,2,3"), /fields/);
  assert.throws(() => prepare("a,b\n1"), /fields/);
  for (const row of ['1,"2', '1,"2"x', '1,2"']) assert.throws(() => prepare("a,b\n" + row), /quotation/);
  assert.throws(() => prepare(csv("x, Ｘ ")), /Duplicate/);
  assert.throws(() => prepare(csv("x, ")), /column a name/);
  assert.throws(() => prepare(csv("x," + "y".repeat(129))), /128/);
});

test("bounds row counts, feature counts, physical columns and UTF-8 byte size", () => {
  assert.throws(() => prepare(csv("x,y", undefined, 9)), /at least 10 rows/);
  assert.equal(prepare(csv("x,y", undefined, 10000)).overview.total_rows, 10000);
  assert.throws(() => prepare(csv("x,y", undefined, 10001)), /10,000/);
  const names = Array.from({ length: 101 }, (_, i) => "f" + i);
  assert.throws(() => prepare(names.join(",")), /100 columns/);
  assert.throws(() => prepare(csv(names.slice(0, 51).join(","), i => Array(51).fill(i))), /50 varying/);
  assert.throws(() => prepare("a,b\n" + "é".repeat(3 * 1024 * 1024)), /5 MB/);
  assert.throws(() => prepare("a,b\n1," + "x".repeat(131073)), /131,072/);
});

test("median imputation preserves missing source values and uses sample statistics", () => {
  const missing = ["", "NA", "null", "NaN", "+Inf", "-inFinity"];
  const result = prepare(csv("x,y,constant,empty,mixed", i =>
    [i < 6 ? missing[i] : i, i, 9, "", i === 0 ? "cold" : i]));
  assert.deepEqual(result.overview.numeric_features, ["x", "y"]);
  assert.deepEqual(result.missing_values, { x: 6, y: 0, constant: 0, empty: 10, mixed: 0 });
  assert.equal(result.overview.missing_values, 16);
  assert.equal(result.rows[4].x, null);
  assert.equal(result.rows[1].mixed, "1");
  assert.equal(result.statistics[0].count, 10);
  near(result.statistics[0].median, 7.5);
  near(result.statistics[0].mean, 7.5);
  near(result.statistics[0].std, Math.sqrt(5 / 9));
  for (const col of [0, 1]) {
    near(result.standard.reduce((n, z) => n + z[col], 0), 0);
    near(result.standard.reduce((n, z) => n + z[col] ** 2, 0), 10);
  }
});

test("requires at least two varying numerical columns and rejects overflow", () => {
  assert.throws(() => prepare(csv("x,y", i => [i, 1])), /two varying/);
  assert.throws(() => prepare(csv("x,y", i => [i, "1e999"])), /Rescale/);
});

test("PCA inputs and Pearson values remain finite for extreme scales", () => {
  const { standard, correlation } = prepare(csv("x,y", i => [i * 1e-230, -i * 1e230]));
  assert.ok(standard.flat().every(Number.isFinite));
  near(correlation.values[0][1], -1);
  assert.equal(correlation.values[0][1], correlation.values[1][0]);
  assert.equal(correlation.values[0][0], 1);
});

test("prototype-named columns remain own data properties and duplicate counting uses all source features", () => {
  const { rows, missing_values, overview } = prepare(csv("__proto__,constructor,toString", i =>
    [i % 2, i % 2, i === 0 ? "special" : "normal"]));
  assert.equal(rows[1].__proto__, 1);
  assert.equal(rows[1].constructor, 1);
  assert.equal(missing_values.__proto__, 0);
  assert.equal(overview.duplicate_rows, 7);
});

test("exports original lexical values and quotes all fields, including hostile headers", () => {
  const input = csv("=header,x,y,note", i => ["000" + i, i ? i : "NA", i ? i : "-1.0e-5", '"hello, ""reader"""']);
  const { rows, overview } = prepare(input);
  const output = exportCSV(rows, overview.columns, rows.map(() => .7), rows.map((_, i) => !i));
  const lines = output.split("\r\n");
  assert.equal(lines[0], '"\'=header","x","y","note","ds_anomaly","ds_anomaly_score"');
  assert.equal(lines[1], '"0000","NA","-1.0e-5","hello, ""reader""","1","0.7"');
  assert.equal(rows[0].x, null);
  assert.equal(rows[0]["=header"], 0);
  assert.throws(() => exportCSV(rows, overview.columns, [], []), /incomplete/);
});

test("neutralizes spreadsheet formulas, whitespace, controls and compatibility characters", () => {
  for (const value of ["=1+1", "+cmd", "-A1", "@SUM", "   =2", "＝SUM", "\ttext", "\ntext", "\u200b=1+1"]) {
    const text = exportCSV([{ x: value }], ["x"], [0.52], [true]);
    assert.ok(text.includes('"\'' + value + '"'));
  }
  for (const value of ["-12.05", "+12", "-1.25e+3", ".09"]) {
    const text = exportCSV([{ x: value }], ["x"], [0.3], [false]);
    assert.ok(text.includes('"' + value + '"'));
  }
});
