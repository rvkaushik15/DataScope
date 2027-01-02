# DataScope architecture

[Run DataScope](../README.md) · [Live site](https://rvkaushik15.github.io/DataScope/) · [QA report](QA.md)

The public app is a static React and TypeScript frontend. A Web Worker runs an independent implementation of Isolation Forest, exploratory statistics and principal component analysis. The same UI can talk to a private Django REST Framework service by setting `VITE_API_URL` before Vite starts or builds. This choice governs where user files go and who can read history.

## Data flow

```mermaid
flowchart TD
    Input[CSV and review rate] --> UI[React workspace]
    UI --> Choice{API URL configured?}
    Choice -->|No| Worker[TypeScript Web Worker]
    Worker --> Local[Browser analysis result]
    Local -->|If saving is enabled| History[localStorage summaries]
    Choice -->|Yes| Request[Fetch multipart POST]
    Request --> Django[Django REST API]
    Django --> Python[pandas, NumPy and scikit-learn]
    Python --> Server[Server analysis result]
    Server --> DB[SQLite summaries]
    Local --> Report[Report and CSV download]
    Server --> Report
```

### Browser mode

1. [DatasetUpload](../frontend/src/components/DatasetUpload.tsx) receives a dropped or selected CSV. For the sample preview it fetches a bundled public CSV and analyzes it locally. The user can also open the sample as a full report.
2. [App](../frontend/src/App.tsx) tracks the selected file, rate, active report and cancellation controller. It converts the displayed percentage to a fraction before calling [the analysis service](../frontend/src/services/api.ts).
3. The service creates a fresh [module worker](../frontend/src/engine/worker.ts) for the run. The worker decodes UTF-8, validates records, fits the model and reports progress between stages. The service terminates the worker on success, failure, timeout or cancellation. The analysis deadline is 120 seconds.
4. [AnalysisResults](../frontend/src/components/AnalysisResults.tsx) uses the returned [AnalysisResult](../frontend/src/types/analysis.ts) for the summary, feature statistics, correlation matrix and scored observations. The [Canvas plot](../frontend/src/components/PCAChart.tsx) supports pointer inspection, filtering and a keyboard-operated row slider with a text readout.
5. The browser creates a downloadable CSV from the returned text. It keeps the report in memory and saves a summary if the user selected that option. Reopening the page requires rerunning a file for full results.

A failed worker does not trigger an upload. Sample previews use the local worker even when the full report uses Django. In server mode, opening the full report sends the selected dataset to the configured endpoint.

## Input processing and analysis

The browser [CSV parser](../frontend/src/engine/csv.ts) and Python [input preparation](../backend/analytics/dataset.py) follow the same main rules. The [file limits](../README.md#file-limits-and-privacy) bound the amount of data processed in one run.

| Step | Behavior and interpretation |
| --- | --- |
| Parse | Decode UTF-8, detect the delimiter in the header outside quotes and reject missing names, duplicate names or rows of inconsistent width. Trim names and compare them after Unicode NFKC normalization and lowercasing. |
| Exclude targets | Drop `quality`, `is_anomaly`, `Class`, `ds_anomaly` and `ds_anomaly_score` before calculating the overview. This protects the supplied examples from label leakage and permits reanalysis of exported files. Other numeric identifiers and labels require manual review. |
| Profile | Count missing cells and duplicate observations across the retained columns before imputation. Empty cells, supported missing-value tokens and explicit infinities count as missing. Keep text and constant columns in the report but exclude them from model fitting. Duplicate records remain in the dataset. |
| Impute and summarize | Fill each varying numeric feature with its observed median where needed. Calculate count, mean, sample standard deviation, minimum, median and maximum on the filled data. Imputation can reduce apparent variability. |
| Standardize | Center each feature and divide by its population standard deviation. Pearson coefficients summarize pairwise linear association. Extreme values can influence correlations, and association does not establish causality. |
| Score and project | Feed the standardized matrix into two independent calculations. Isolation Forest ranks rows. PCA produces coordinates and explained variance for visualization. Neither calculation uses labels. |
| Export | Preserve row order and the retained source fields. Append `ds_anomaly` (0 or 1) and `ds_anomaly_score`. Quote fields and neutralize spreadsheet formula prefixes on headings and values while preserving valid signed numbers. The original CSV file remains unchanged. |

### Isolation Forest and PCA

The [browser math module](../frontend/src/engine/math.ts) grows 100 randomized trees using a per-run seed of 42. Each tree samples up to 256 observations without replacement. Random feature splits isolate observations. Shorter paths on average produce higher scores, with a correction for leaves containing multiple rows.

The [analysis coordinator](../frontend/src/engine/analyze.ts) interpolates the score quantile at `1 − review rate` and flags scores strictly above the cutoff. Ties at the cutoff stay together. A 5% rate can therefore yield fewer than 5% flagged rows. The rate controls review volume and does not measure the true incidence of anomalies.

The browser computes the covariance of standardized features and uses Jacobi rotations to find its principal axes. Each point has a one-based row number after the header, two coordinates, a score and a flag. The plot retains all points. The searchable details contain the 100 highest-scoring flagged rows at most. A row’s largest individual standardized deviation is descriptive context. The forest considers combinations of features.

The [Django analysis engine](../backend/analytics/ml_engine.py) uses scikit-learn’s median imputer, StandardScaler, IsolationForest and PCA. Its 100 trees also use seed 42. Different random number generators, split decisions and numerical solvers can change scores, flags and axis directions between the engines. Compare the [browser evaluation](browser-evaluation.json) and [Python evaluation](MODEL_EVALUATION.md) with their distinct evaluation designs in mind.

## History and privacy

Both implementations expose the same [summary fields](../frontend/src/types/analysis.ts). The [Django model](../backend/analytics/models.py) stores them in SQLite.

| Fields | Meaning |
| --- | --- |
| `id`, `filename`, `created_at` | Run identifier, supplied filename and timestamp |
| `total_rows`, `total_columns`, `numeric_columns` | Observations, retained columns and usable numeric features |
| `missing_values`, `total_anomalies` | Missing cells before imputation and number of flagged observations |
| `contamination`, `anomaly_rate` | Requested fraction (0.05 for 5%) and actual flagged percentage (5 for 5%) |
| `pca_variance` | Percentage of variance explained by both displayed axes |

**Browser storage.** With summary saving enabled, `localStorage` under `datascope.v2.summaries` retains the latest 50 entries. The default is enabled on page load. Turning it off prevents new writes during that session and leaves earlier summaries untouched. Clear History removes the saved list. These records include filenames and are readable by scripts sharing the same origin and users of that browser profile. Site data removal or storage restrictions can erase or prevent history. A failed write leaves the current report available for download.

**Server storage.** Each successful analysis creates a SQLite record. The history endpoint returns the latest 50 in reverse chronological order. Older rows can remain in the database. The clear endpoint deletes all rows. The server has no account separation. Its history table has no source CSV or report field, but the server receives the entire upload during processing. Host logs, temporary upload files and backups depend on the private deployment.

## Optional REST API

[The service](../frontend/src/services/api.ts) uses `fetch` with credentials omitted and redirects rejected. Configure a trusted API base including `/api/`. See [local setup](../README.md#optional-django-setup).

| Method | Route | Behavior |
| --- | --- | --- |
| GET | `/api/health/` | Returns application status and version |
| POST | `/api/analyze/` | Accepts multipart `file` and `contamination` from 0.01 to 0.20, default 0.05. Returns the analysis, CSV string and summary metadata |
| GET | `/api/history/` | Returns up to 50 summaries |
| DELETE | `/api/history/clear/` | Deletes all summaries in this database |

Example from the repository root while the local Django server is running.

```powershell
curl.exe "http://127.0.0.1:8000/api/analyze/" -F "file=@datasets/server_metrics.csv" -F "contamination=0.05"
```

The [views](../backend/analytics/views.py) process each analysis synchronously. Invalid uploads return HTTP 400 before storing a summary. Cancelling the browser request cannot recall a file already sent or guarantee that server execution has stopped.

[Django settings](../backend/config/settings.py) default to local development with debug enabled, `localhost` and `127.0.0.1` as allowed hosts, and both HTTP origins on port 5173 as allowed CORS origins. Configure `DJANGO_DEBUG`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS` and `DJANGO_CORS_ALLOWED_ORIGINS` in the server environment. Disabling debug requires an explicit secret key and enables HTTPS redirect. CORS does not authenticate users. Keep this API private unless you implement authentication, per-user authorization, request and resource limits, and a suitable HTTPS deployment.

## Delivery

The [Pages workflow](../.github/workflows/pages.yml) checks the frontend, builds the static files and publishes from `main`. The public build uses `DATASCOPE_BASE=/DataScope/` and leaves `VITE_API_URL` unset. GitHub Pages serves the application, worker and public samples. Visitors supply the compute for their own analyses. The optional Python stack has a separate lifecycle and does not run on Pages.

See [QA evidence](QA.md) for executed checks and limitations. The [frontend development guide](../frontend/README.md) describes the build and test commands.
