import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'chrome120', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { port: 5199 } });
