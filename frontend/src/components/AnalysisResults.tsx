
import { lazy, Suspense, useState } from "react";
import { Download } from "lucide-react";

import type { AnalysisResult } from "../types/analysis";

import CorrelationMatrix from "./CorrelationMatrix";
import TableRegion from "./TableRegion";


// Lazy-loaded visualization
const PCAChart = lazy(() => import("./PCAChart"));


// Number formatting
const number = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 4,
});


// ==========================================
// Component interfaces
// ==========================================

interface SectionHeadingProps {
  index: string;
  title: string;
  description?: string;
  id: string;
}

interface ResultProps {
  result: AnalysisResult;
}

interface AnalysisResultsProps {
  result: AnalysisResult;
  previous: boolean;
  loading: boolean;
  onExport: () => void;
}


// ==========================================
// Section heading
// ==========================================

function SectionHeading({
  index,
  title,
  description,
  id,
}: SectionHeadingProps) {
  return (
    <div className="section-heading">
      <div>
        <p className="section-index">
          {index}
        </p>

        <h2 id={id}>
          {title}
        </h2>

        {description && (
          <p className="muted small">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}


// ==========================================
// Chart loading placeholder
// ==========================================

function ChartLoading() {
  return (
    <div
      className="chart-figure"
      aria-busy="true"
    >
      <h3>PCA projection</h3>

      <div className="chart-frame chart-loading">
        <p role="status">
          Loading visualization…
        </p>
      </div>
    </div>
  );
}


// ==========================================
// Statistical summary
// ==========================================

function Summary({ result }: ResultProps) {
  const {
    overview,
    anomaly_summary: summary,
  } = result;

  const metrics = [
    {
      label: "Records",
      value: number.format(overview.total_rows),
    },
    {
      label: "ML features",
      value: number.format(overview.numeric_columns),
    },
    {
      label: "Flagged observations",
      value: number.format(summary.total_anomalies),
      warning: true,
    },
    {
      label: "Flagged proportion",
      value: `${summary.anomaly_rate.toFixed(2)}%`,
      warning: true,
    },
    {
      label: "Missing cells",
      value: number.format(overview.missing_values),
    },
    {
      label: "Duplicate rows",
      value: number.format(overview.duplicate_rows),
    },
  ];

  return (
    <dl className="summary-strip">

      {metrics.map((metric) => (
        <div
          className="summary-item"
          key={metric.label}
        >
          <dt>
            {metric.label}
          </dt>

          <dd
            className={
              metric.warning
                ? "warning-text"
                : undefined
            }
          >
            {metric.value}
          </dd>

        </div>
      ))}

    </dl>
  );
}


// ==========================================
// Descriptive statistics
// ==========================================

function Statistics({ result }: ResultProps) {
  const headings = [
    "Feature",
    "Count",
    "Mean",
    "Std. dev.",
    "Minimum",
    "Median",
    "Maximum",
  ];

  return (
    <section
      className="report-section"
      aria-labelledby="statistics-heading"
    >

      <SectionHeading
        index="04 / Statistics"
        title="Descriptive statistics"
        description="Numerical feature summary after median imputation."
        id="statistics-heading"
      />


      <TableRegion label="Scrollable descriptive statistics">

        <table className="data-table">

          <caption className="sr-only">
            Descriptive statistics for each numerical feature
          </caption>


          <thead>
            <tr>

              {headings.map((label) => (
                <th
                  scope="col"
                  key={label}
                >
                  {label}
                </th>
              ))}

            </tr>
          </thead>


          <tbody>

            {result.statistics.map((item) => (
              <tr key={item.column}>

                <th scope="row">
                  {item.column}
                </th>

                {[
                  item.count,
                  item.mean,
                  item.std,
                  item.min,
                  item.median,
                  item.max,
                ].map((value, index) => (
                  <td key={index}>
                    {number.format(value)}
                  </td>
                ))}

              </tr>
            ))}

          </tbody>

        </table>

      </TableRegion>


      {/* Missing value report */}

      <h3 className="subheading">
        Missing values by column
      </h3>


      <dl className="quality-list">

        {Object.entries(result.missing_values).map(
          ([column, count]) => (
            <div key={column}>

              <dt>
                {column}
              </dt>

              <dd
                className={
                  count > 0
                    ? "warning-text"
                    : "muted"
                }
              >
                {number.format(count)}
              </dd>

            </div>
          )
        )}

      </dl>

    </section>
  );
}


// ==========================================
// Anomaly detection results
// ==========================================

function Anomalies({ result }: ResultProps) {
  const [search, setSearch] = useState("");

  const normalizedSearch = search.trim().toLowerCase();

  const matches = result.anomalies.filter((item) => {
    const searchableText = [
      item.row,
      item.score,
      ...Object.values(item.values),
    ]
      .join(" ")
      .toLowerCase();

    return searchableText.includes(normalizedSearch);
  });


  return (
    <section
      className="report-section"
      aria-labelledby="anomalies-heading"
    >

      <SectionHeading
        index="05 / Review"
        title="Flagged observations"
        description="Up to 100 highest-scoring anomalies, in descending score order."
        id="anomalies-heading"
      />


      {/* Search and result count */}

      <div className="table-tools">

        <div className="search-field">

          <label htmlFor="anomaly-search">
            Search observations
          </label>

          <input
            id="anomaly-search"
            type="search"
            placeholder="Row, value or score"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
            }}
          />

        </div>


        <p
          className="small muted"
          role="status"
        >
          {matches.length} of {result.anomalies.length} displayed
        </p>

      </div>


      {/* Anomaly data table */}

      <TableRegion label="Scrollable flagged observations">

        <table className="data-table">

          <caption className="sr-only">
            Flagged observations and their anomaly scores
          </caption>


          <thead>
            <tr>

              <th scope="col">
                Row
              </th>

              <th scope="col">
                Score
              </th>

              {result.overview.numeric_features.map(
                (name) => (
                  <th
                    scope="col"
                    key={name}
                  >
                    {name}
                  </th>
                )
              )}

            </tr>
          </thead>


          <tbody>

            {matches.map((item) => (
              <tr key={item.row}>

                <th scope="row">
                  #{item.row}
                </th>

                <td className="warning-text">
                  {item.score.toFixed(4)}
                </td>

                {result.overview.numeric_features.map(
                  (feature) => (
                    <td key={feature}>
                      {item.values[feature] ?? "—"}
                    </td>
                  )
                )}

              </tr>
            ))}


            {matches.length === 0 && (
              <tr>
                <td
                  colSpan={
                    result.overview.numeric_features.length + 2
                  }
                >
                  No matching observations.
                </td>
              </tr>
            )}

          </tbody>

        </table>

      </TableRegion>


      {/* Model interpretation note */}

      <p className="model-note small">

        <strong>Interpretation. </strong>

        Anomaly scores express unusualness, not the
        probability of fraud or defects. Review flagged
        rows before drawing conclusions.

      </p>

    </section>
  );
}


// ==========================================
// Main analysis results component
// ==========================================

export default function AnalysisResults({
  result,
  previous,
  loading,
  onExport,
}: AnalysisResultsProps) {

  return (
    <div
      className="report"
      aria-busy={loading}
    >

      {/* SECTION 02 — Analysis overview */}

      <section
        className="report-section"
        aria-labelledby="overview-heading"
      >

        <div className="section-heading result-heading">

          <div>

            <p className="section-index">
              02 / Overview
            </p>

            <h2 id="overview-heading">
              Analysis overview
            </h2>

            <p className="muted small filename">

              {result.filename}

              {" · "}

              {(
                result.anomaly_summary.contamination * 100
              ).toFixed(0)}% assumed proportion

            </p>

          </div>


          <button
            type="button"
            className="button secondary"
            onClick={onExport}
            disabled={loading}
          >
            <Download
              size={18}
              aria-hidden="true"
            />

            Export CSV

          </button>

        </div>


        <p
          className="result-context small"
          role="status"
        >
          {previous
            ? "Previous result — run analysis to apply current inputs."
            : "Showing the most recent completed analysis."}
        </p>


        <Summary result={result} />

      </section>


      {/* SECTION 03 — Data visualization */}

      <section
        className="report-section"
        aria-labelledby="patterns-heading"
      >

        <SectionHeading
          index="03 / Patterns"
          title="Explore the data"
          description="Compare the model’s two-dimensional projection with relationships between features."
          id="patterns-heading"
        />


        <div className="visual-grid">

          {/* Load Recharts only when required */}

          <Suspense fallback={<ChartLoading />}>

            <PCAChart data={result.pca} />

          </Suspense>


          {/* Correlation matrix loads independently */}

          <CorrelationMatrix
            data={result.correlation}
          />

        </div>

      </section>


      {/* SECTION 04 — Descriptive statistics */}

      <Statistics result={result} />


      {/* SECTION 05 — Anomaly review */}

      <Anomalies
        key={result.analysis_id}
        result={result}
      />

    </div>
  );
}
