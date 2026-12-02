
from pathlib import Path

import numpy as np
import pandas as pd


# ==========================================
# Configuration
# ==========================================

ROOT_DIR = Path(__file__).resolve().parent.parent

DATASET_DIR = ROOT_DIR / "datasets"

DATASET_DIR.mkdir(parents=True, exist_ok=True)

RANDOM_STATE = 42

NORMAL_ROWS = 475

ANOMALY_ROWS = 25

rng = np.random.default_rng(RANDOM_STATE)


# ==========================================
# Generate normal server observations
# ==========================================

normal_data = pd.DataFrame({

    "cpu_usage": rng.normal(
        45, 10, NORMAL_ROWS
    ),

    "ram_usage": rng.normal(
        60, 8, NORMAL_ROWS
    ),

    "response_time": rng.normal(
        150, 30, NORMAL_ROWS
    ),

    "network_traffic": rng.normal(
        300, 60, NORMAL_ROWS
    ),

    "is_anomaly": np.zeros(
        NORMAL_ROWS, dtype=int
    ),

})


# ==========================================
# Generate anomalous server observations
# ==========================================

anomaly_data = pd.DataFrame({

    "cpu_usage": rng.uniform(
        85, 100, ANOMALY_ROWS
    ),

    "ram_usage": rng.uniform(
        85, 100, ANOMALY_ROWS
    ),

    "response_time": rng.uniform(
        800, 2500, ANOMALY_ROWS
    ),

    "network_traffic": rng.uniform(
        900, 2000, ANOMALY_ROWS
    ),

    "is_anomaly": np.ones(
        ANOMALY_ROWS, dtype=int
    ),

})


# ==========================================
# Combine and shuffle observations
# ==========================================

dataset = pd.concat(
    [normal_data, anomaly_data],
    ignore_index=True
)

dataset = dataset.sample(
    frac=1,
    random_state=RANDOM_STATE
).reset_index(drop=True)


# ==========================================
# Validate numerical ranges
# ==========================================

dataset["cpu_usage"] = dataset[
    "cpu_usage"
].clip(0, 100)

dataset["ram_usage"] = dataset[
    "ram_usage"
].clip(0, 100)

dataset["response_time"] = dataset[
    "response_time"
].clip(lower=0)

dataset["network_traffic"] = dataset[
    "network_traffic"
].clip(lower=0)

dataset = dataset.round(2)


# ==========================================
# Save labelled dataset
# ==========================================

labelled_path = (
    DATASET_DIR / "server_metrics_labelled.csv"
)

dataset.to_csv(
    labelled_path,
    index=False
)


# ==========================================
# Save unlabelled dataset
# ==========================================

unlabelled_dataset = dataset.drop(
    columns=["is_anomaly"]
)

unlabelled_path = (
    DATASET_DIR / "server_metrics.csv"
)

unlabelled_dataset.to_csv(
    unlabelled_path,
    index=False
)


# ==========================================
# Display generation summary
# ==========================================

print("=" * 60)
print("DATASCOPE - DATASET GENERATOR")
print("=" * 60)

print(f"\nTotal observations: {len(dataset)}")

print(f"Normal observations: {NORMAL_ROWS}")

print(f"Anomalous observations: {ANOMALY_ROWS}")

print(
    f"Anomaly proportion: "
    f"{ANOMALY_ROWS / len(dataset) * 100:.2f}%"
)

print("\nDataset preview:")

print(dataset.head(10).to_string(index=False))

print("\nGenerated files:")

print(f"1. {labelled_path}")

print(f"2. {unlabelled_path}")

print("\nDataset generation completed successfully.")
