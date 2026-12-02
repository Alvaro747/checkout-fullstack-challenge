import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// En desarrollo, /api va al backend local: misma ruta que en producción (CloudFront), sin CORS.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: { sourcemap: false },
});
