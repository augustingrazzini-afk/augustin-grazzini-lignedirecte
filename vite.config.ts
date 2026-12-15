import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// COOP/COEP : requis pour SharedArrayBuffer (FFmpeg.wasm multithread) et l'isolation cross-origin.
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

export default defineConfig({
  plugins: [react()],
  server: { headers: isolation },
  preview: { headers: isolation },
  optimizeDeps: { exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'] },
  worker: { format: 'es' },
});
