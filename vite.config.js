import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base: './' so the same build works at a domain root, in Docker, and on GitHub Pages sub-paths.
export default defineConfig({
  plugins: [react()],
  base: './',
});
