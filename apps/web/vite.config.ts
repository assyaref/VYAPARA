import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev: /v1/* is proxied to the sync server so the browser stays same-origin.
// Prod: either serve dist/ behind the same reverse proxy as the sync server (recommended),
// or set VITE_API_BASE_URL and add the dashboard origin to OWNER_DASHBOARD_ORIGINS on the server.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: '/',
    plugins: [react(), tailwindcss()],
    server: {
      port: 5180,
      proxy: {
        '/v1': { target: env.SYNC_SERVER_URL || 'http://127.0.0.1:8787', changeOrigin: true },
      },
    },
    build: { outDir: 'dist', emptyOutDir: true },
  };
});
