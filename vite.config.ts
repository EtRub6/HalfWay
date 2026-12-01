import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the repo at https://etrub6.github.io/HalfWay/ — the path is
// case-sensitive, so this must match the repo name exactly.
export default defineConfig({
  base: '/HalfWay/',
  plugins: [react()],
});
