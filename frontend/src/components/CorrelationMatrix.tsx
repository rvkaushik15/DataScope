import type { CorrelationResult } from "../types/analysis";
import TableRegion from "./TableRegion";

function tint(value: number): string {
  const base = value < 0 ? "--ochre" : "--forest";
  return `color-mix(in srgb, var(${base}) ${Math.min(1, Math.abs(value)) * 30}%, var(--paper))`;
}

export default function CorrelationMatrix({ data }: { data: CorrelationResult }) {
  return (
    <figure className="correlation-figure" aria-labelledby="correlation-title">
      <h3 id="correlation-title">Correlation matrix</h3>
      <p className="small muted">Pearson correlation between numerical features.</p>
      <TableRegion label="Scrollable correlation matrix">
        <table className="correlation-table">
          <caption className="sr-only">Pearson correlation coefficients, from −1 to +1</caption>
          <thead><tr><th scope="col">Feature</th>{data.columns.map((name) => <th scope="col" key={name}>{name}</th>)}</tr></thead>
          <tbody>
            {data.values.map((row, i) => (
              <tr key={data.columns[i]}>
                <th scope="row">{data.columns[i]}</th>
                {row.map((value, j) => (
                  <td key={data.columns[j]} style={{ backgroundColor: tint(value) }} title={`${data.columns[i]} × ${data.columns[j]}: ${value.toFixed(4)}`}>{value.toFixed(2)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </TableRegion>
      <figcaption className="correlation-key small">
        <span><i className="negative-swatch" /> −1 Negative</span>
        <span>0 No linear correlation</span>
        <span><i className="positive-swatch" /> +1 Positive</span>
      </figcaption>
    </figure>
  );
}
