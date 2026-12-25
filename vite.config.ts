import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'web',
  base: './',
  plugins: [react()],
  build: { outDir: '../dist', emptyOutDir: true, target: 'chrome111', chunkSizeWarningLimit: 900 },
  server: { port: 5199, strictPort: true, fs: { allow: ['..'] }, proxy: { '/api': 'http://127.0.0.1:8096' } },
});
