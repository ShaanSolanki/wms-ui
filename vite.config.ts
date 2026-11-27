import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Real environment variables win over an optional local .env file.
  const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };

  // The evaluator may supply any of these names; the first one set wins.
  const apiBaseUrl =
    env.VITE_API_BASE_URL || env.REACT_APP_API_BASE_URL || env.API_BASE_URL || 'http://127.0.0.1:8000';

  return {
    plugins: [react()],
    define: {
      __API_BASE_URL__: JSON.stringify(apiBaseUrl),
    },
    build: {
      // Main bundle is ~185 kB gzipped (mostly Mantine); the chart library is split into the dashboard chunk.
      chunkSizeWarningLimit: 700,
    },
    server: {
      host: env.HOST || '127.0.0.1',
      port: Number(env.PORT) || 5173,
      strictPort: true,
      watch: {
        // Playwright rewrites these while tests run; watching them made Vite reload open pages mid-test.
        ignored: ['**/playwright-report/**', '**/test-results/**', '**/playwright/.auth/**', '**/e2e/**'],
      },
    },
  };
});
