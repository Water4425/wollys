import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev` proxies the API to the Spring Boot server on :8080 (or $WOLLY_API).
// `npm run build` writes into the backend's static folder so one jar serves everything.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': process.env.WOLLY_API ?? 'http://localhost:8080' },
  },
  build: {
    outDir: '../backend/src/main/resources/static',
    emptyOutDir: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        // three.js and the r3f libraries in their own file: it rarely changes, so after an update
        // browsers only download the (much smaller) game code again
        manualChunks(id) {
          if (/node_modules\/(three|@react-three|three-stdlib|troika|maath|camera-controls)/.test(id)) return 'three';
          return undefined;
        },
      },
    },
  },
});
