
# DataScope — Machine Learning Evaluation

## Objective

Evaluate the effectiveness of Isolation Forest in detecting
known anomalies within a controlled synthetic dataset.

## Dataset

The synthetic server-monitoring dataset contains
500 observations and four numerical features:

- CPU usage
- RAM usage
- Response time
- Network traffic

The dataset contains 475 normal observations and
25 deliberately injected anomalies.

The `is_anomaly` column is used exclusively for evaluation
and is excluded from the model's input features.

## Experimental Configuration

| Parameter | Value |
|---|---|
| Algorithm | Isolation Forest |
| Estimators | 100 |
| Random seed | 42 |
| Contamination | 0.05 |
| Training proportion | 70% |
| Testing proportion | 30% |
| Preprocessing | Median imputation and standardization |

## Dataset Split

| Subset | Normal | Anomalous | Total |
|---|---:|---:|---:|
| Training | 332 | 18 | 350 |
| Testing | 143 | 7 | 150 |
| Total | 475 | 25 | 500 |

## Evaluation Methodology

### In-sample Evaluation

The existing DataScope engine was fitted and evaluated
on the complete synthetic dataset.

This measures the behavior of the application's
upload-and-analyze workflow.

### Held-out Evaluation

A separate Isolation Forest pipeline was trained on
350 observations and evaluated on 150 unseen observations.

Preprocessing was fitted exclusively on the training subset.

### Baseline

An all-normal baseline classified every test observation
as normal, providing a reference for class imbalance.

## Results

| Metric | In-sample | Held-out | Baseline |
|---|---:|---:|---:|
| Accuracy | 1.0000 | 1.0000 | 0.9533 |
| Precision | 1.0000 | 1.0000 | 0.0000 |
| Recall | 1.0000 | 1.0000 | 0.0000 |
| F1-score | 1.0000 | 1.0000 | 0.0000 |
| ROC-AUC | 1.0000 | 1.0000 | N/A |
| Average precision | 1.0000 | 1.0000 | N/A |
| False positive rate | 0.0000 | 0.0000 | 0.0000 |

## Confusion Matrices

Rows represent actual classifications.
Columns represent predicted classifications.

### In-sample

| Actual / Predicted | Normal | Anomaly |
|---|---:|---:|
| Normal | 475 | 0 |
| Anomaly | 0 | 25 |

### Held-out

| Actual / Predicted | Normal | Anomaly |
|---|---:|---:|
| Normal | 143 | 0 |
| Anomaly | 0 | 7 |

### All-normal Baseline

| Actual / Predicted | Normal | Anomaly |
|---|---:|---:|
| Normal | 143 | 0 |
| Anomaly | 7 | 0 |

## Interpretation

Isolation Forest identified every injected anomaly in both
synthetic evaluations without producing false positives.

The all-normal baseline achieved 95.33% accuracy but
failed to detect any anomalies.

This demonstrates why precision, recall, and F1-score
are essential when evaluating imbalanced anomaly
detection datasets.

## Limitations

- The benchmark dataset is synthetic.
- Injected anomalies differ substantially from normal data.
- Only seven anomalies appear in the held-out test set.
- Training and testing data share the same synthetic distribution.
- Contamination was selected using the known synthetic design.
- In-sample ranking metrics use rounded scores.
- Real-world detection performance remains unverified.

Perfect benchmark performance must not be interpreted as
perfect anomaly detection accuracy in production environments.

## Reproducibility

Run from the project root:

```powershell
python scripts/generate_dataset.py
python machine_learning/evaluate_model.py
```

The machine-readable evaluation output is available in
[evaluation_results.json](evaluation_results.json).

## Future Evaluation

Future experiments should include:

- Overlapping normal and anomalous distributions
- Multiple random seeds
- Subtle and multivariate anomalies
- Different contamination settings
- Independent real-world labelled anomaly datasets
- Runtime and resource consumption comparisons
