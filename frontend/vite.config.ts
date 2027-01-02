import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react(), {
    name: "static-pages-policy",
    apply: "build",
    transformIndexHtml(html) {
      if (process.env.DATASCOPE_BASE !== "/DataScope/") return html
      const policy = "default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; worker-src 'self'; base-uri 'none'; form-action 'none'"
      return html.replace("<head>", '<head>\n    <meta http-equiv="Content-Security-Policy" content="'+policy+'"/>')
    },
  }],
  base: process.env.DATASCOPE_BASE || '/',
  server: { fs: { allow: [resolve('.'), resolve('../datasets/server_metrics.csv'), resolve('../datasets/winequality-red.csv')] } },
  build: { assetsInlineLimit: 0, license: {fileName:'licenses.txt'} },
})
