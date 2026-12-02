
# DataScope — System Architecture

## 1. Overview

DataScope follows a client-server architecture with
independent frontend, backend, and machine learning layers.

The React frontend handles user interaction and visualization.
The Django backend handles validation, analytical processing,
machine learning, and persistent analysis summaries.

## 2. System Layers

```mermaid
flowchart TB
    subgraph Presentation
        A[React and TypeScript]
        B[Recharts]
        C[CSS Design System]
    end

    subgraph Communication
        D[Axios]
        E[Django REST Framework]
    end

    subgraph Processing
        F[CSV Validation]
        G[Pandas and NumPy]
        H[Scikit-learn]
        I[CSV Sanitization]
    end

    subgraph Persistence
        J[SQLite]
    end

    A --> D
    D --> E
    E --> F
    F --> G
    G --> H
    H --> I
    H --> J
    B --> A
    C --> A
```

## 3. Request Lifecycle

```mermaid
sequenceDiagram
    actor User
    participant React
    participant Django
    participant ML as ML Engine
    participant DB as SQLite

    User->>React: Select CSV and contamination
    React->>Django: POST /api/analyze/
    Django->>Django: Validate uploaded dataset
    Django->>ML: Analyze numerical features
    ML->>ML: Imputation and statistics
    ML->>ML: Isolation Forest and PCA
    ML-->>Django: Analysis results
    Django->>Django: Sanitize exported CSV
    Django->>DB: Save analysis summary
    DB-->>Django: Analysis ID
    Django-->>React: JSON response
    React-->>User: Display analytical dashboard
```

## 4. Machine Learning Pipeline

The pipeline excludes known target columns and selects
usable numerical features.

```mermaid
flowchart TD
    A[CSV Dataset] --> B[Target Column Exclusion]
    B --> C[Numerical Feature Selection]
    C --> D[Handle Infinite Values]
    D --> E[Remove Unusable Features]
    E --> F[Median Imputation]
    F --> G[Descriptive Statistics]
    F --> H[Pearson Correlation]
    F --> I[StandardScaler]
    I --> J[Isolation Forest]
    I --> K[Two-component PCA]
    G --> L[Structured Results]
    H --> L
    J --> L
    K --> L
```

Isolation Forest uses 100 estimators and a fixed random
seed of 42.

The assumed anomaly proportion is configurable by the user.

PCA is performed separately for visualization and does not
determine anomaly classifications.

## 5. Backend Components

| Component | Responsibility |
|---|---|
| views.py | REST endpoints and input validation |
| ml_engine.py | Data processing and machine learning |
| security.py | CSV formula injection mitigation |
| models.py | Analysis history database model |
| serializers.py | Model-to-JSON serialization |
| urls.py | API routing |
| tests.py | Automated integration and security tests |

## 6. Frontend Components

| Component | Responsibility |
|---|---|
| App.tsx | Application orchestration |
| DatasetUpload.tsx | File selection and analysis controls |
| AnalysisResults.tsx | Analytical report rendering |
| AnalysisHistory.tsx | History management |
| PCAChart.tsx | Interactive scatter visualization |
| CorrelationMatrix.tsx | Correlation heatmap |
| TableRegion.tsx | Accessible scrollable tables |
| useBackend.ts | Backend connectivity and synchronization |
| api.ts | API communication |
| analysis.ts | TypeScript data interfaces |

## 7. Database Schema

```mermaid
erDiagram
    ANALYSIS_HISTORY {
        integer id PK
        string filename
        integer total_rows
        integer total_columns
        integer numeric_columns
        integer missing_values
        integer total_anomalies
        float anomaly_rate
        float contamination
        float pca_variance
        datetime created_at
    }
```

The database stores analysis summaries, not the entire
uploaded dataset or complete analysis report.

## 8. Design Decisions

### SQLite

SQLite provides lightweight local persistence without
requiring an external database server.

### Isolation Forest

Isolation Forest supports unsupervised anomaly detection
without requiring labelled training datasets for uploads.

### PCA

PCA enables visualization of multidimensional numerical
data in a two-dimensional chart.

### Modular Frontend

Reusable components separate application state,
data presentation, and API communication.

### Code Splitting

The PCA visualization is dynamically imported to reduce
the amount of JavaScript required during initial startup.

### Local Execution

Local execution avoids hosting expenses and external
data-processing services.

## 9. Trade-offs

The architecture prioritizes simplicity, reproducibility,
maintainability, and low resource consumption.

The current implementation processes requests synchronously
and is intended for local usage.

A production version would require authentication,
rate limiting, request isolation, deployment configuration,
and additional security controls.
