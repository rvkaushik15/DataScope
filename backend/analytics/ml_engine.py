
import numpy as np
import pandas as pd

from sklearn.ensemble import IsolationForest
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler
from sklearn.impute import SimpleImputer

from .dataset import MAX_ROWS, prepare_frame
from .security import sanitize_csv_export


def analyze_dataset(df, contamination=0.05):
    """
    Analyze a dataset using statistical analysis,
    Isolation Forest and Principal Component Analysis.
    """

    # 1. Validate the dataset
    if df.empty:
        raise ValueError("The dataset is empty.")

    if len(df) < 10:
        raise ValueError(
            "The dataset must contain at least 10 rows."
        )

    if len(df) > MAX_ROWS:
        raise ValueError(
            "The dataset cannot exceed 10,000 rows."
        )

    if not 0.01 <= contamination <= 0.20:
        raise ValueError(
            "Contamination must be between 0.01 and 0.20."
        )

    df, original = prepare_frame(df)


    # 2. Generate dataset overview
    overview = {
        "total_rows": int(df.shape[0]),
        "total_columns": int(df.shape[1]),
        "missing_values": int(df.isnull().sum().sum()),
        "duplicate_rows": int(df.duplicated().sum()),
        "columns": [str(col) for col in df.columns],
    }


    # 3. Labels, old predictions and non-finite values were handled above.
    numeric_df = df.select_dtypes(include=[np.number])

    # Remove empty and constant columns
    numeric_df = numeric_df.dropna(axis=1, how="all")

    numeric_df = numeric_df.loc[
        :, numeric_df.nunique(dropna=True) > 1
    ]

    if numeric_df.shape[1] < 2:
        raise ValueError(
            "At least two varying numerical columns "
            "are required."
        )

    if numeric_df.shape[1] > 50:
        raise ValueError(
            "A maximum of 50 numerical features is supported."
        )

    numeric_columns = numeric_df.columns.tolist()

    overview["numeric_columns"] = len(numeric_columns)
    overview["numeric_features"] = numeric_columns


    # 4. Identify missing values in each column
    missing_values = {
        str(column): int(df[column].isnull().sum())
        for column in df.columns
    }


    # 5. Handle missing numerical values
    imputer = SimpleImputer(strategy="median")

    # Bound extreme inputs before squaring. Restore their original units for
    # user-facing statistics. Normal inputs retain the original sklearn path.
    magnitude = numeric_df.abs().max()
    units = magnitude.where((magnitude > 1e100) | (magnitude < 1e-100), 1.0)
    cleaned_data = imputer.fit_transform(numeric_df / units)

    cleaned_df = pd.DataFrame(
        cleaned_data,
        columns=numeric_columns
    )


    # 6. Calculate descriptive statistics
    stats_df = cleaned_df.describe().transpose()

    measures = ["mean", "std", "min", "50%", "max"]
    with np.errstate(over="ignore"):
        stats_df[measures] = stats_df[measures].mul(units, axis=0)
    if not np.isfinite(stats_df[measures].to_numpy()).all():
        raise ValueError("Statistics exceed the supported range. Rescale the data.")

    statistics = []

    for column, row in stats_df.iterrows():
        statistics.append({
            "column": str(column),
            "count": int(row["count"]),
            "mean": float(row["mean"]),
            "std": float(row["std"]),
            "min": float(row["min"]),
            "median": float(row["50%"]),
            "max": float(row["max"]),
        })


    # 7. Generate correlation matrix
    correlation_df = cleaned_df.corr().round(4)

    if not np.isfinite(correlation_df.to_numpy()).all():
        raise ValueError("Could not calculate finite correlations. Rescale the data.")

    correlation_matrix = {
        "columns": numeric_columns,
        "values": correlation_df.clip(-1, 1).values.tolist(),
    }


    # 8. Standardize numerical features
    scaler = StandardScaler()

    scaled_data = scaler.fit_transform(cleaned_data)


    # 9. Train the Isolation Forest model
    model = IsolationForest(
        n_estimators=100,
        contamination=contamination,
        random_state=42,
        n_jobs=1
    )

    predictions = model.fit_predict(scaled_data)

    anomaly_scores = -model.score_samples(scaled_data)

    # Isolation Forest returns:
    #  1 = normal
    # -1 = anomaly

    anomaly_labels = (predictions == -1).astype(int)


    # 10. Calculate anomaly summary
    total_anomalies = int(anomaly_labels.sum())

    total_normal = int(len(df) - total_anomalies)

    anomaly_rate = round(
        total_anomalies / len(df) * 100,
        2
    )


    # 11. Reduce dimensions using PCA
    pca = PCA(
        n_components=2,
        random_state=42
    )

    coordinates = pca.fit_transform(scaled_data)

    if not (np.isfinite(coordinates).all() and np.isfinite(pca.explained_variance_ratio_).all()):
        raise ValueError("Could not project the data. Rescale the numeric features.")

    explained_variance = [
        round(float(value * 100), 2)
        for value in pca.explained_variance_ratio_
    ]


    # 12. Generate chart data
    scatter_data = []

    for index in range(len(df)):
        scatter_data.append({
            "row": index + 1,
            "x": round(float(coordinates[index, 0]), 4),
            "y": round(float(coordinates[index, 1]), 4),
            "is_anomaly": bool(anomaly_labels[index]),
            "score": round(float(anomaly_scores[index]), 4),
        })


    # 13. Generate complete analysed dataset
    result_df = original.copy()

    result_df["ds_anomaly"] = anomaly_labels
    result_df["ds_anomaly_score"] = anomaly_scores.round(4)


    # 14. Extract the most unusual observations
    anomaly_indices = np.where(anomaly_labels == 1)[0]

    sorted_indices = sorted(
        anomaly_indices,
        key=lambda index: anomaly_scores[index],
        reverse=True
    )

    anomaly_records = []

    for index in sorted_indices[:100]:

        row_data = df.iloc[int(index)].to_dict()

        clean_row = {}

        for key, value in row_data.items():

            if pd.isna(value):
                clean_row[str(key)] = None

            elif isinstance(value, (int, float, np.number)):
                clean_row[str(key)] = (
                    float(value)
                    if np.isfinite(value)
                    else None
                )

            else:
                clean_row[str(key)] = str(value)

        anomaly_records.append({
            "row": int(index) + 1,
            "score": round(
                float(anomaly_scores[index]),
                4
            ),
            "values": clean_row,
        })


    # 15. Return JSON-compatible results
    return {
        "overview": overview,

        "missing_values": missing_values,

        "statistics": statistics,

        "correlation": correlation_matrix,

        "anomaly_summary": {
            "total_anomalies": total_anomalies,
            "total_normal": total_normal,
            "anomaly_rate": anomaly_rate,
            "contamination": float(contamination),
        },

        "pca": {
            "explained_variance": explained_variance,
            "total_explained_variance": round(
                float(pca.explained_variance_ratio_.sum() * 100),
                2
            ),
            "points": scatter_data,
        },

        "anomalies": anomaly_records,

        "export_csv": sanitize_csv_export(
            result_df.to_csv(index=False, lineterminator="\r\n")
        ),
    }
