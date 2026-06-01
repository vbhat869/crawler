import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In docker the backend is reachable at http://backend:3001; locally it's localhost.
const backendUrl = process.env.VITE_BACKEND_URL || 'http://localhost:3001';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      // Proxy all API + SSE traffic to the Fastify backend.
      '/api': {
        target: backendUrl,
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
