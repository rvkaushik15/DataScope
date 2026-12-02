
# DataScope — Datasets

## 1. Synthetic Server Metrics

### Files

- server_metrics.csv
- server_metrics_labelled.csv

### Description

A reproducible synthetic dataset designed to simulate
normal and anomalous server-monitoring observations.

| Property | Value |
|---|---|
| Total observations | 500 |
| Numerical features | 4 |
| Normal observations | 475 |
| Anomalous observations | 25 |
| Anomaly proportion | 5% |
| Random seed | 42 |

### Features

| Column | Description |
|---|---|
| cpu_usage | Simulated CPU utilization percentage |
| ram_usage | Simulated RAM utilization percentage |
| response_time | Simulated response time in milliseconds |
| network_traffic | Simulated network traffic |
| is_anomaly | Binary ground-truth label, labelled file only |

Generate both files using:

```powershell
python scripts/generate_dataset.py
```

The synthetic dataset does not contain actual server
monitoring records or personal information.

It is intended for demonstration and controlled
machine learning evaluation.

## 2. Red Wine Quality Dataset

### File

winequality-red.csv

### Source

UCI Machine Learning Repository — Wine Quality Dataset

https://archive.ics.uci.edu/dataset/186/wine+quality

DOI: https://doi.org/10.24432/C56S3T

### Attribution

Cortez, P., Cerdeira, A., Almeida, F., Matos, T.,
and Reis, J. (2009). Wine Quality [Dataset].
UCI Machine Learning Repository.

Original research:

Modeling wine preferences by data mining from
physicochemical properties.

Decision Support Systems, 47(4), 547–553, 2009.

### Dataset License

Creative Commons Attribution 4.0 International (CC BY 4.0)

https://creativecommons.org/licenses/by/4.0/

### Description

The red wine subset contains 1,599 observations,
11 physicochemical input features, and one quality label.

### Usage in DataScope

The dataset is used to demonstrate exploratory analysis
and unsupervised anomaly detection on real-world data.

The original quality label is excluded from the
machine learning features.

Quality scores are not verified anomaly labels.
Consequently, this dataset is not used to calculate
anomaly detection accuracy, precision, recall, or F1-score.

The source CSV is retained without intentional modification.
Preprocessing and anomaly columns are applied to generated
analysis outputs.

## 3. Generated Analysis Outputs

Files such as `wine_analysis.csv` and downloaded
`*_analyzed.csv` files are generated analysis outputs.

They are not required source datasets and can be reproduced
using the application or evaluation scripts.
