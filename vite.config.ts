/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base: the build works on GitHub Pages under any repository name.
  base: './',
  plugins: [react(), tailwindcss()],
  // The big chunk is the Gemini SDK, loaded lazily on the admin page only.
  build: { chunkSizeWarningLimit: 800 },
  test: {
    include: ['src/**/*.test.ts'],
  },
});
