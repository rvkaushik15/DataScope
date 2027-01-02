# DataScope frontend

The React and TypeScript frontend runs numerical CSV analysis in a Web Worker by default. A separate build can send files to the [private Django API](../docs/ARCHITECTURE.md#optional-rest-api). See the [project guide](../README.md) for sample data, file limits and privacy details.

## Development

Use Node.js 24 and npm. Run these commands in `frontend/` within the full checkout so Vite can import the two sample CSVs from `../datasets/`.

```sh
npm ci
npm run dev
```

Leave `VITE_API_URL` unset to keep analysis on the device. The workspace shows **On device** in this mode. For a private Django instance, set `VITE_API_URL=http://127.0.0.1:8000/api/` before starting Vite. The URL is public in the compiled JavaScript. Do not include credentials.

## Checks and build

| Command | Purpose |
| --- | --- |
| `npm test` | Run the Node tests for parsing, analysis and numerical routines |
| `npm run lint` | Check the TypeScript and React source with ESLint |
| `npm run build` | Run the TypeScript build and bundle the app, worker and sample files into `dist/` |
| `npm run preview` | Serve the latest build for local inspection |
| `node --experimental-strip-types checks/evaluate.mjs` | Refresh [browser evaluation results](../docs/browser-evaluation.json) from the repository datasets |

Vite defaults to the root URL. The public build sets `DATASCOPE_BASE=/DataScope/` to match the repository path on GitHub Pages. Use the same setting for build and preview when checking that deployment path. Serve the bundle over HTTP so the module worker and sample URLs can resolve.

## Source map

- [App.tsx](src/App.tsx) coordinates the workspace, report, guide, history and active job.
- [services/api.ts](src/services/api.ts) selects the local worker or configured API, handles cancellation and manages summaries.
- [engine/](src/engine/) contains the worker, CSV preparation, statistical calculations, Isolation Forest, PCA and export logic.
- [components/](src/components/) contains the file picker, sample preview, Canvas plot, report tables and history.
- [types/analysis.ts](src/types/analysis.ts) defines the common result and history contracts.

The [QA report](../docs/QA.md) records the browser journeys and release checks.
