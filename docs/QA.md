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

## Independent numerical checks

The [comparison script](../scripts/check_browser_results.py) recalculated the two sample reports using pandas and scikit-learn. It checked all 90 summary values, 61 distinct feature pairs and 4,198 plotted coordinates across 2,099 rows. The largest absolute difference in Pearson correlation was below 0.000000000000031. Every PCA coordinate agreed within 0.00005, the rounding tolerance for four decimal places. The script aligns the sign of each PCA axis before comparing coordinates. See the [recorded differences and flag overlap](checks/numerical-reference.json).

## Published site

The [release workflow](https://github.com/rvkaushik15/DataScope/actions/runs/53294911453) built and deployed [4b1914e](https://github.com/rvkaushik15/DataScope/commit/4b1914e1acc6df933f40bfd3239b78db16f7fe1a). All 14 files served over HTTPS matched the GitHub Pages artifact by SHA-256, totaling 476,089 bytes before compression. Windows line endings changed the bytes of some static files in older checkouts. Git now pins the HTML template, CSV samples and SVG icon to LF. Use a fresh checkout of the matching release with those attributes for an exact comparison.

| Check | Evidence |
| --- | --- |
| CSV analysis, changing the review rate, PCA, search, export, validation and local history | Passed on the public site in [Edge](checks/live.txt) and [Firefox](checks/ff-live.txt) |
| Browser traffic during those tests | Only same-site GET requests observed. No browser errors recorded |
| Seven automated axe scans per browser | No violations reported under the selected WCAG 2.0 and 2.1 A and AA rules |
| Responsive workspace and reports | [Screenshots](screenshots/) at 320, 390, 768, 1,024 and 1,440 CSS pixels |
| [Lighthouse mobile simulation](checks/lighthouse.json) | Performance 96, accessibility 100, best practices 100 and SEO 100. Largest contentful paint was 1.2 s and total blocking time was 220 ms |

Lighthouse measured a single load of the public workspace. Device speed, connection and caching affect these scores. The performance score does not measure the time to analyze an imported file.

## Executed locally

- 24 JavaScript tests cover the CSV reader, export, deterministic scoring, PCA, threshold ties, original fixtures and a 10,000 × 50 numerical matrix.
- 28 Django tests cover the private API, validation, history, numerical precision, formula handling and regression cases.
- A separate Edge run used the optional React API configuration and a disposable Django database. Upload, wine statistics, summary storage and clearing succeeded.
- TypeScript, ESLint, the production build and the release file checks passed. The full npm audit including development dependencies reported zero known vulnerabilities at the time of testing.
- [Edge](checks/edge.txt) and [Firefox](checks/firefox.txt) passed the local production browser journeys. The [engine](checks/engine.txt) and [Django](checks/django.txt) test logs are included.

## Reproduce

Run from the repository root with the dependencies in the [setup guide](../README.md). The browser journey script uses the installed Edge channel by default. Use the Playwright Firefox browser with the BROWSER environment variable set to firefox. Set CAPTURE to 1 for synthetic and public-data screenshots. The public build requires DATASCOPE_BASE set to /DataScope/ and VITE_API_URL unset.

```sh
(cd backend && python manage.py test analytics)
python scripts/check_browser_results.py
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
BROWSER=firefox TEST_URL=https://rvkaushik15.github.io/DataScope/ npm run e2e
node checks/release.mjs --live
```

## Operating boundaries

The public version uses a browser worker and two static samples. No paid provider, secret key, remote Python process or hosted database is needed. The optional Django API should run only in a trusted environment. History on the public site stores up to 50 summary records with filenames in local browser storage by default. Turn it off before analyzing sensitive files on a shared browser.

The free public project uses [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and [standard public workflow runners](https://docs.github.com/en/billing/concepts/product-billing/github-actions). The hosting limits include 1 GB per published site and a monthly soft limit of 100 GB of traffic. Pages has restrictions on commercial use. Device memory and CPU limit local throughput.

The browser checks use desktop browsers with simulated viewport sizes. Physical phones, Safari, screen readers and sustained traffic have not been verified. Automated accessibility tests cannot establish complete conformance.
