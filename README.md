# DataScope

[Open DataScope](https://rvkaushik15.github.io/DataScope/) · [Test results](docs/QA.md) · [Architecture](docs/ARCHITECTURE.md) · [Datasets](datasets/README.md)

DataScope turns a numerical CSV into an interactive report. Check missing values and duplicate rows, explore feature relationships, and review observations ranked by Isolation Forest. The public app runs the analysis in your browser. You can use it without an account, an API key or a Python installation.

![DataScope workspace with CSV import and a sample analysis](docs/screenshots/01-dashboard.png)

## Try a report

1. Choose **Open sample report** to explore the UCI red wine measurements. Use the arrows to switch to synthetic server metrics. You can also drag in a CSV or choose one from your device.
2. For your own data, pick a review rate and choose **Analyze dataset**. Start with 5% if you want to inspect roughly one in twenty rows. Tied scores can change the actual count.
3. Start at **Overview**. Inspect **Statistics**, **Correlations** and the two-dimensional PCA plot. On the plot, use **Flagged only** and move the row slider with the arrow keys.
4. Open **Flagged rows** and compare a high-scoring observation with the source data. Export the analyzed CSV to keep every row with its flag and score. History holds summaries, so download the file before leaving if you need the full results.

| Overview | Principal components |
| --- | --- |
| ![Report overview](docs/screenshots/02-analysis-overview.png) | ![PCA scatter plot](docs/screenshots/03-pca-visualization.png) |

| Correlations | Flagged observations | History |
| --- | --- | --- |
| ![Pearson correlation matrix](docs/screenshots/04-correlation-matrix.png) | ![Ranked observations](docs/screenshots/05-anomaly-detection.png) | ![Analysis summaries](docs/screenshots/06-analysis-history.png) |

## What the results mean

DataScope fits a new forest for each dataset. A higher score means a row was easier for the trees to isolate. Scores measure unusualness within that file. They cannot tell you the probability of a fault or identify its cause.

Only varying numerical columns enter the model. DataScope counts missing values before filling gaps in those columns with their medians. The statistical summaries, correlations and projections use the filled values. The forest uses all standardized features. PCA projects those features into two dimensions for inspection. When the plot retains little variance, points that look close can still differ on other dimensions.

Remove numeric IDs, timestamps used as identifiers and any custom target labels before importing. DataScope automatically excludes `quality`, `is_anomaly`, `Class`, `ds_anomaly` and `ds_anomaly_score` from the analysis and export. It ignores case and surrounding spaces when matching these names. The export adds fresh `ds_anomaly` and `ds_anomaly_score` fields and protects spreadsheet readers against formula-like cell contents. Keep the source CSV for an unchanged copy.

### Results on the included data

The [browser-engine evaluation](docs/browser-evaluation.json) ran the same TypeScript analysis functions in Node at a 5% review rate.

| Input | Rows | Model features | Duplicate rows | Flagged | Variance in PC1 + PC2 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Synthetic server metrics | 500 | 4 | 0 | 25 | 88.72% |
| UCI red wine | 1,599 | 11 | 240 | 80 | 45.68% |

The synthetic flags matched all 25 injected anomalies on the same rows used to fit the model. Removing the label column left predictions unchanged. A [separate Python experiment](docs/MODEL_EVALUATION.md) held out 150 synthetic rows, including seven anomalies. See its [recorded metrics](docs/evaluation_results.json). Neither experiment establishes accuracy on new real-world files. The wine dataset has no verified anomaly labels.

## File limits and privacy

| Setting | Supported range |
| --- | --- |
| Input | One UTF-8 `.csv` up to 5 MiB. Comma, semicolon, tab or pipe delimiters |
| Rows | 10–10,000 observations, plus the header |
| Columns | Up to 100 input columns, including 2–50 varying numerical features |
| Headers and fields | Unique nonblank headers up to 128 characters. Up to 131,072 characters per field |
| Review rate | 1–20%, default 5% |
| Detailed anomaly list | Up to 100 highest-scoring flagged rows. The export includes every observation |

**On device** is the default. The site loads static assets and public sample files over HTTPS. Your own CSV stays in a Web Worker on your device. Processing speed and memory use depend on your browser and hardware. Use a recent browser with JavaScript, Web Workers and Canvas enabled. A run has a two-minute timeout.

By default the latest 50 summaries, including filenames, are stored in unencrypted `localStorage` for this browser and origin. On shared devices, uncheck **Save summary in this browser** before analysis. Clear **History** to remove existing summaries. Reloading closes the current report. Clearing site data also removes saved summaries.

**Server mode** sends the file to your configured Django API and saves summaries in SQLite. Everyone with access to that API shares the history and can clear it. Keep the server private. Cancelling a request cannot recall an upload already sent.

## Run locally

Use Node.js 24 and npm from the repository root. The frontend is a React and TypeScript application built with Vite. Leave `VITE_API_URL` unset for on-device analysis.

```sh
cd frontend
npm ci
npm run dev
```

Open the address Vite prints, usually [localhost:5173](http://localhost:5173/). Run these checks from `frontend/`. The last command refreshes the browser evaluation JSON.

```sh
npm test
npm run lint
npm run build
node --experimental-strip-types checks/evaluate.mjs
```

For browser journeys and deployment checks, see [QA](docs/QA.md). The [GitHub Pages workflow](.github/workflows/pages.yml) publishes the static frontend at `/DataScope/`. The public build requires no Django server or paid inference service.

### Optional Django setup

For the Python implementation, use a separate private development server. Run these commands in PowerShell from the repository root with Python 3.13.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
Set-Location backend
..\.venv\Scripts\python.exe manage.py test analytics -v 2
..\.venv\Scripts\python.exe manage.py migrate
..\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

In a second PowerShell session, start Vite from the repository root after installing the frontend dependencies. Stop the previous Vite instance first so the allowed development origin stays on port 5173.

```powershell
Set-Location frontend
$env:VITE_API_URL = "http://127.0.0.1:8000/api/"
npm run dev
```

To return to browser mode, stop Vite, remove the variable with `Remove-Item Env:VITE_API_URL`, check for overrides in `frontend/.env*` and restart Vite. The URL is part of the frontend build. Never put a secret in it. See the [architecture guide](docs/ARCHITECTURE.md) for endpoints, server defaults and storage behavior.

### Reproduce the Python evaluation

These PowerShell commands run from the repository root. The generator replaces both synthetic fixtures and the evaluator refreshes `docs/evaluation_results.json`.

```powershell
.\.venv\Scripts\python.exe scripts/generate_dataset.py
.\.venv\Scripts\python.exe machine_learning/evaluate_model.py
```

## Attribution

The [UCI Wine Quality dataset](https://doi.org/10.24432/C56S3T) by Cortez, Cerdeira, Almeida, Matos and Reis (2009) is distributed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The server measurements are synthetic. See [dataset notes](datasets/README.md) and the [project license](LICENSE).

