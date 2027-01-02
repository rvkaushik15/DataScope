# DataScope release checks

[Open the public workspace](https://rvkaushik15.github.io/DataScope/) · [Architecture](ARCHITECTURE.md) · [Measured results](browser-evaluation.json)

## What the numbers mean

The [evaluation script](../frontend/checks/evaluate.mjs) calls the TypeScript pipeline used by the browser worker. Each run below used a 5% review rate. The independent Python model's earlier holdout study is documented in [Model evaluation](MODEL_EVALUATION.md).

| Input | Rows | Varying features | Flagged | Variance shown by PCA |
| --- | ---: | ---: | ---: | ---: |
| Server metrics | 500 | 4 | 25 | 88.72% |
| Labelled server metrics | 500 | 4 | 25 | 88.72% |
| UCI red wine | 1,599 | 11 | 80 | 45.68% |

All 25 injected anomalies were flagged on the synthetic server fixture. Removing the label column left predictions unchanged. This is an in-sample diagnostic with a known injection rate. It cannot predict accuracy on new data.

The wine dataset has 240 duplicates across the retained columns. The strongest linear relationship was between fixed acidity and pH (Pearson r = −0.683). Row 152 ranked first. Wine quality was excluded, and there are no verified anomaly labels. A flag suggests a row to inspect. PCA displays only part of the variation, and the forest uses all retained features. The TypeScript and scikit-learn implementations shared 65 of their top 80 wine rows. The two implementations use different random sequences.

## Executed locally

- 24 JavaScript tests cover the CSV reader, export, deterministic scoring, PCA, threshold ties, original fixtures and a 10,000 × 50 numerical matrix.
- 28 Django tests cover the private API, validation, history, numerical precision, formula handling and regression cases.
- A separate Edge run used the optional React API configuration and a disposable Django database. Upload, wine statistics, summary storage and clearing succeeded.
- TypeScript, ESLint, the production build and the release file checks passed. A production npm audit reported zero known vulnerabilities at the time of testing.

## Reproduce

Run from the repository root with the dependencies in the [setup guide](../README.md). The browser journey script uses the installed Edge channel by default. Use the Playwright Firefox browser with the BROWSER environment variable set to firefox. Set CAPTURE to 1 for synthetic and public-data screenshots. The public build requires DATASCOPE_BASE set to /DataScope/ and VITE_API_URL unset.

```sh
python backend/manage.py test analytics
cd frontend
npm ci --ignore-scripts
npm run lint
npm test
node --experimental-strip-types checks/evaluate.mjs
DATASCOPE_BASE=/DataScope/ npm run build
node checks/release.mjs
npm run e2e
BROWSER=firefox npm run e2e
TEST_URL=https://rvkaushik15.github.io/DataScope/ npm run e2e
```

## Operating boundaries

The public version uses a browser worker and two static samples. No paid provider, secret key, remote Python process or hosted database is needed. The optional Django API should run only in a trusted environment. History on the public site stores up to 50 summary records with filenames in local browser storage by default. Turn it off before analyzing sensitive files on a shared browser.

The free public project uses [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and [standard public workflow runners](https://docs.github.com/en/billing/concepts/product-billing/github-actions). The hosting limits include 1 GB per published site and a monthly soft limit of 100 GB of traffic. Pages has restrictions on commercial use. Device memory and CPU limit local throughput.

The browser checks use desktop browsers with simulated viewport sizes. Physical phones, Safari, screen readers and sustained traffic have not been verified. Automated accessibility tests cannot establish complete conformance.
