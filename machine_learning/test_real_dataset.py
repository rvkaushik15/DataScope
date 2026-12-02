
import sys
from pathlib import Path

import pandas as pd

ROOT_DIR = Path(__file__).resolve().parent.parent

sys.path.insert(0, str(ROOT_DIR / "backend"))

from analytics.ml_engine import analyze_dataset


# Load the Kaggle dataset
dataset_path = ROOT_DIR / "datasets" / "winequality-red.csv"

df = pd.read_csv(
    dataset_path,
    sep=None,
    engine="python"
)

print("=" * 50)
print("DATASCOPE - REAL WORLD DATASET ANALYSIS")
print("=" * 50)

print("\nDataset preview:")
print(df.head())

print("\nDataset shape:")
print(df.shape)

print("\nColumn names:")
print(df.columns.tolist())

# Exclude the quality target from ML features
features = df.drop(columns=["quality"], errors="ignore")

# Run the DataScope ML engine
results = analyze_dataset(
    features,
    contamination=0.05
)

print("\nDataset overview:")
print(results["overview"])

print("\nAnomaly summary:")
print(results["anomaly_summary"])

print("\nPCA explained variance:")
print(results["pca"]["total_explained_variance"])

print("\nTop 5 unusual observations:")

for anomaly in results["anomalies"][:5]:
    print(anomaly)

# Export results
output_path = ROOT_DIR / "datasets" / "wine_analysis.csv"

output_path.write_text(
    results["export_csv"],
    encoding="utf-8"
)

print(f"\nAnalysis saved to: {output_path}")

print("=" * 50)
