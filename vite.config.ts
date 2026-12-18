import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { loader } from './vite.loader.ts';
import { prerender } from './vite.prerender.ts';

// GLSL lives in src/shaders/*.glsl and is imported with Vite's built-in `?raw`
// suffix, so no extra shader plugin is required.
export default defineConfig({
  plugins: [react(), loader(), prerender()],
  server: { port: 5173, strictPort: false },
  // Deep imports keep drei's barrel out of the bundle. Listing them lets the dev
  // server prepare them up front instead of reloading the page on first use.
  optimizeDeps: {
    include: [
      '@react-three/drei/core/Lightformer',
      'three/examples/jsm/postprocessing/Pass.js',
      'three/examples/jsm/shaders/HorizontalBlurShader.js',
      'three/examples/jsm/shaders/VerticalBlurShader.js',
      'three/examples/jsm/utils/BufferGeometryUtils.js',
    ],
  },
  build: {
    // iPhone 6s, 7 and SE stay on iOS 15. three.js uses class syntax that has to be translated for it.
    target: ['es2020', 'safari15', 'chrome90', 'firefox90', 'edge90'],
    cssTarget: 'es2022',
    chunkSizeWarningLimit: 1600,
  },
});
