
# DataScope

An automated data intelligence platform for exploratory
data analysis, anomaly detection, and interactive
visualization of numerical datasets.

DataScope combines a Django REST API, a React and TypeScript
frontend, and unsupervised machine learning to transform
CSV datasets into structured analytical reports.

## Project Overview

Manually exploring unfamiliar datasets can be time-consuming.
DataScope simplifies this process by automatically identifying
data quality issues, calculating descriptive statistics,
visualizing relationships, and flagging unusual observations.

The application runs locally without external AI services,
paid APIs, or cloud infrastructure.


## Application Preview

### Dashboard

![DataScope Dashboard](docs/screenshots/01-dashboard.png)

### Analysis Overview

![Analysis Overview](docs/screenshots/02-analysis-overview.png)

### PCA Visualization

![PCA Scatter Plot](docs/screenshots/03-pca-visualization.png)

### Correlation Matrix

![Correlation Matrix](docs/screenshots/04-correlation-matrix.png)

### Anomaly Detection

![Anomaly Detection](docs/screenshots/05-anomaly-detection.png)

### Analysis History

![Analysis History](docs/screenshots/06-analysis-history.png)


## Features

- CSV upload with drag-and-drop support
- Automatic CSV delimiter detection
- Dataset overview and data quality reporting
- Missing value detection and median imputation
- Descriptive statistical analysis
- Pearson correlation heatmap
- Isolation Forest anomaly detection
- Adjustable anomaly contamination parameter
- Interactive PCA scatter plot
- Searchable anomaly records
- Analyzed CSV export
- Persistent analysis history using SQLite
- Responsive, accessible frontend design
- Lazy-loaded data visualizations
- Automated backend integration tests

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, TypeScript |
| Styling | Custom CSS design system |
| Build tools | Vite, Rolldown |
| Visualization | Recharts |
| Icons | Lucide React |
| HTTP client | Axios |
| Backend | Python, Django |
| REST API | Django REST Framework |
| Database | SQLite |
| Data processing | Pandas, NumPy |
| Machine learning | Scikit-learn |
| Anomaly detection | Isolation Forest |
| Dimensionality reduction | PCA |
| Testing | Django APITestCase |

## Application Architecture

```mermaid
flowchart TD
    A[React Frontend] -->|CSV Upload| B[Django REST API]
    B --> C[Input Validation]
    C --> D[Pandas Data Processing]
    D --> E[Median Imputation]
    E --> F[Feature Standardization]
    E --> G[Statistical Analysis]
    F --> H[Isolation Forest]
    F --> I[PCA Visualization]
    G --> J[Analysis Results]
    H --> J
    I --> J
    J --> K[SQLite History]
    J --> L[CSV Export Sanitization]
    K --> M[JSON Response]
    L --> M
    M --> A
```

See [Architecture Documentation](docs/ARCHITECTURE.md)
for additional technical details.

## Machine Learning

DataScope uses Isolation Forest, an unsupervised learning
algorithm that identifies unusual observations based on
their relative isolation within a dataset.

Principal Component Analysis (PCA) projects standardized
numerical features into two dimensions for visualization.

PCA is used for visualization rather than as input to the
anomaly detection model.

## Model Evaluation

The model was evaluated using a reproducible synthetic
server-monitoring dataset containing:

- 500 observations
- Four numerical features
- 475 normal observations
- 25 injected anomalies

A stratified 70:30 training and testing split was used
for held-out evaluation.

| Metric | Held-out model | All-normal baseline |
|---|---:|---:|
| Accuracy | 100% | 95.33% |
| Precision | 100% | 0% |
| Recall | 100% | 0% |
| F1-score | 1.00 | 0.00 |
| ROC-AUC | 1.00 | N/A |
| False positive rate | 0% | 0% |

The model correctly identified all seven anomalies in the
150-observation held-out test set.

These results represent controlled synthetic benchmark
performance and do not establish real-world accuracy.

See [Model Evaluation](docs/MODEL_EVALUATION.md)
and the [Evaluation Report](docs/evaluation_results.json).

## Frontend Performance

Data visualizations are dynamically imported using React
lazy loading and Suspense.

| Asset | Minified | Gzip |
|---|---:|---:|
| Initial JavaScript | 301.88 kB | 97.85 kB |
| Deferred PCA chart | 421.92 kB | 119.97 kB |
| CSS | 13.98 kB | 3.26 kB |

Approximately 58.29% of the combined generated JavaScript
is deferred until visualization is required.

These measurements were recorded during a successful
production build.

## Project Structure

```text
DataScope/
├── backend/
│   ├── analytics/
│   │   ├── migrations/
│   │   ├── ml_engine.py
│   │   ├── models.py
│   │   ├── security.py
│   │   ├── serializers.py
│   │   ├── tests.py
│   │   ├── urls.py
│   │   └── views.py
│   ├── config/
│   ├── manage.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── hooks/
│   │   ├── services/
│   │   ├── types/
│   │   ├── App.tsx
│   │   ├── App.css
│   │   └── index.css
│   └── package.json
├── datasets/
├── machine_learning/
│   ├── evaluate_model.py
│   └── test_real_dataset.py
├── scripts/
│   └── generate_dataset.py
├── docs/
└── README.md
```

## Getting Started

### Prerequisites

- Python compatible with the backend dependencies
- Node.js compatible with the installed Vite version
- npm
- Git

The following setup instructions use Windows PowerShell.

### Backend Setup

From the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install -r backend/requirements.txt

cd backend

$env:DJANGO_SECRET_KEY = python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"

$env:DJANGO_DEBUG = "True"

python manage.py migrate
python manage.py runserver
```

The backend runs at:

http://127.0.0.1:8000/

### Frontend Setup

Open another terminal from the project root.

```powershell
cd frontend
npm ci
npm run dev
```

The frontend normally runs at:

http://localhost:5173/

### Environment Configuration

The frontend API URL can be configured in
`frontend/.env`:

```env
VITE_API_URL=http://127.0.0.1:8000/api/
```

Django configuration supports environment variables
for secret keys, debug mode, allowed hosts, and
permitted CORS origins.

## Usage

1. Start the Django and React development servers.
2. Open the frontend in a browser.
3. Upload a supported CSV dataset.
4. Select the assumed anomaly proportion.
5. Run the analysis.
6. Explore statistics, correlations, and PCA results.
7. Review flagged observations.
8. Export the analyzed dataset.
9. View previous analysis summaries in History.

## API Reference

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/health/` | Backend connectivity |
| POST | `/api/analyze/` | Analyze an uploaded CSV |
| GET | `/api/history/` | Retrieve analysis history |
| DELETE | `/api/history/clear/` | Delete analysis history |

Example API request from the project root:

```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/analyze/" -F "file=@datasets/server_metrics.csv" -F "contamination=0.05"
```

## Application Limits

| Constraint | Limit |
|---|---:|
| CSV upload size | 5 MiB |
| Minimum observations | 10 |
| Maximum observations | 10,000 |
| Maximum total columns | 100 |
| Minimum usable numerical features | 2 |
| Maximum usable numerical features | 50 |
| Contamination range | 1% to 20% |
| Anomaly records displayed | 100 |
| Recent history records | 50 |

## Automated Testing

Run backend tests:

```powershell
cd backend
python manage.py test analytics -v 2
```

Frontend code quality checks:

```powershell
cd frontend
npm run lint
npm run build
```

The initial backend integration suite passed all 19 tests
in 1.827 seconds. Additional security tests cover CSV
sanitization and dataset column limits.

## Reproduce the ML Evaluation

From the project root with the virtual environment active:

```powershell
python scripts/generate_dataset.py
python machine_learning/evaluate_model.py
```

The evaluation report is generated at:

`docs/evaluation_results.json`

## Security

DataScope includes local-development safeguards such as:

- File extension and size validation
- Dataset row and column limits
- Restricted CORS origins
- Environment-based secret configuration
- UTF-8 encoding validation
- CSV formula injection mitigation
- Internal error logging

DataScope is a local-development portfolio project,
not a production-ready public service.

## Datasets

The project uses a synthetic server-monitoring dataset
and the UCI Red Wine Quality dataset.

See [Dataset Documentation](datasets/README.md)
for source information, attribution, and usage limitations.

## Known Limitations

- Only usable numerical features are analyzed by the model.
- Anomaly contamination is specified by the user.
- Anomaly scores are not probabilities.
- Models are fitted separately for each uploaded dataset.
- Analysis history stores summaries rather than full reports.
- Known target columns are excluded from analysis and export.
- Synthetic benchmark results may not generalize to real data.
- User authentication and public deployment are not implemented.

## Future Improvements

- User-selectable feature exclusion
- Additional anomaly detection algorithms
- Model comparison and threshold calibration
- Support for categorical feature encoding
- Downloadable analytical reports
- Larger and more challenging benchmark datasets
- Frontend automated testing
- Authentication and production deployment

## Acknowledgements

Built using Django, Django REST Framework, React,
TypeScript, Pandas, NumPy, Scikit-learn, Recharts,
and other open-source libraries.

The Wine Quality dataset is provided by the UCI
Machine Learning Repository under CC BY 4.0.

