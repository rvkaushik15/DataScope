import {
  ScatterChart, Scatter, CartesianGrid, XAxis, YAxis, ZAxis,
  Tooltip, Legend, ResponsiveContainer,
} from "recharts";
import type { PCAResult } from "../types/analysis";

export default function PCAChart({ data }: { data: PCAResult }) {
  const normal = data.points.filter((point) => !point.is_anomaly);
  const flagged = data.points.filter((point) => point.is_anomaly);
  return (
    <figure className="chart-figure" aria-labelledby="pca-title" aria-describedby="pca-caption">
      <div className="section-heading compact">
        <h3 id="pca-title">PCA projection</h3>
        <strong className="chart-metric">{data.total_explained_variance.toFixed(2)}%</strong>
      </div>
      <p className="small muted">Combined explained variance</p>
      <div className="chart-frame">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <ScatterChart margin={{ top: 12, right: 12, bottom: 12, left: 0 }}>
            <CartesianGrid stroke="#DADFD9" strokeDasharray="3 4" />
            <XAxis type="number" dataKey="x" name="PC1" stroke="#59655D" tick={{ fontSize: "0.875rem" }} tickCount={5} />
            <YAxis type="number" dataKey="y" name="PC2" stroke="#59655D" tick={{ fontSize: "0.875rem" }} tickCount={5} width={44} />
            <ZAxis range={[22, 22]} />
            <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "#FFFFFF", border: "1px solid #DADFD9", borderRadius: 4, color: "#202923" }} />
            <Legend verticalAlign="bottom" wrapperStyle={{ fontSize: "0.875rem", lineHeight: 1.5 }} />
            <Scatter name="Normal" data={normal} fill="#17634A" fillOpacity={0.7} shape="circle" legendType="circle" isAnimationActive={false} />
            <Scatter name="Flagged" data={flagged} fill="#A15C12" shape="diamond" legendType="diamond" isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <figcaption id="pca-caption" className="small muted">
        {normal.length.toLocaleString()} normal (circles), {flagged.length.toLocaleString()} flagged (diamonds). X: PC1 ({data.explained_variance[0]}%); Y: PC2 ({data.explained_variance[1]}%).
      </figcaption>
    </figure>
  );
}
