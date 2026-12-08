import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Every build gets its own id: the git commit plus the build time. It is baked into the code
// (__WOLLY_BUILD__) and written to version.json, which the server reads; a page running another
// build is told to reload and the server refuses its saves. The dev server uses 'dev' (no checks).
function buildId() {
  let commit = 'nogit';
  try {
    commit = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    // not a git checkout
  }
  return `${commit}-${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}`;
}

// `npm run dev` proxies the API to the Spring Boot server on :8080 (or $WOLLY_API).
// `npm run build` writes into the backend's static folder so one jar serves everything.
export default defineConfig(({ command }) => {
  const build = command === 'build' ? buildId() : 'dev';
  return {
  define: { __WOLLY_BUILD__: JSON.stringify(build) },
  plugins: [react(), {
    name: 'wolly-version',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build }) });
    },
  }],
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
};
});
