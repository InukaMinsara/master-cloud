import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import { localDrivePlugin } from './vite-plugin-local-drive';
import { aiProxyPlugin } from './vite-plugin-ai-proxy';
import { mapsProxyPlugin } from './vite-plugin-maps-proxy';
import { playProxyPlugin } from './vite-plugin-play-proxy';
import { audioAiPlugin } from './vite-plugin-audio-ai';
import { createSecurityApiMiddleware } from './server/security/index.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function securityCorePlugin() {
  const middleware = createSecurityApiMiddleware(process.cwd());
  return {
    name: 'vite-plugin-security-core',
    configureServer(server: any) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server: any) {
      server.middlewares.use(middleware);
    },
  };
}

function ortWasmPlugin() {
  return {
    name: 'vite-plugin-ort-wasm',
    enforce: 'pre' as const,
    resolveId(id: string) {
      if (id.startsWith('/ort/') || id.includes('ort-wasm')) {
        return '\0' + id.split('?')[0];
      }
      return null;
    },
    load(id: string) {
      if (id.startsWith('\0') && (id.includes('.mjs') || id.includes('.js'))) {
        const cleanId = id.slice(1);
        const fileName = path.basename(cleanId);
        const distPath = path.resolve(__dirname, 'node_modules', 'onnxruntime-web', 'dist', fileName);
        if (fs.existsSync(distPath)) {
          return fs.readFileSync(distPath, 'utf-8');
        }
        const pubPath = path.resolve(__dirname, 'public', 'ort', fileName);
        if (fs.existsSync(pubPath)) {
          return fs.readFileSync(pubPath, 'utf-8');
        }
      }
      return null;
    },
    configureServer(server: any) {
      server.middlewares.use((req: any, res: any, next: any) => {
        if (req.url && (req.url.startsWith('/ort/') || req.url.includes('ort-wasm'))) {
          const rawUrl = req.url.split('?')[0];
          const fileName = path.basename(rawUrl);
          const distPath = path.resolve(__dirname, 'node_modules', 'onnxruntime-web', 'dist', fileName);
          const localPath = fs.existsSync(distPath) ? distPath : path.resolve(__dirname, 'public', 'ort', fileName);
          if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
            if (fileName.endsWith('.wasm')) {
              res.setHeader('Content-Type', 'application/wasm');
            } else {
              res.setHeader('Content-Type', 'text/javascript');
            }
            res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
            res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
            res.setHeader('Cache-Control', 'no-cache');
            if (req.method === 'HEAD') {
              return res.end();
            }
            return res.end(fs.readFileSync(localPath));
          }
        }
        next();
      });
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react(), securityCorePlugin(), localDrivePlugin(), ortWasmPlugin(), aiProxyPlugin(), mapsProxyPlugin(), playProxyPlugin(), audioAiPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: process.env.MC_DEV_HOST || '127.0.0.1',
    watch: {
      ignored: ['**/android/**', '**/.git/**', '**/.master_cloud_data', '**/.master_cloud_data/**', '**/.master-ai-models/**', '**/dist/**', '**/dist-desktop/**'],
    },
    hmr: {
      overlay: false,
    },
    proxy: {
      '/api/litter-stream': {
        target: 'https://litter.catbox.moe',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/litter-stream/, ''),
      },
      '/api/catbox-stream': {
        target: 'https://files.catbox.moe',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/catbox-stream/, ''),
      },
      '/api/telegram-proxy': {
        target: 'https://api.telegram.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/telegram-proxy/, ''),
      },
      '/api/catbox-proxy': {
        target: 'https://catbox.moe',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/catbox-proxy/, ''),
      },
      '/api/litterbox-proxy': {
        target: 'https://litterbox.catbox.moe',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/litterbox-proxy/, ''),
      },
    },
  },
  optimizeDeps: {
    exclude: ['maplibre-gl'],
    esbuildOptions: {
      target: 'esnext',
    },
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
    sourcemap: false,
    minify: false,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      maxParallelFileOps: 2,
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('pdfjs-dist')) return 'vendor-pdf';
            if (id.includes('xlsx')) return 'vendor-xlsx';
            if (id.includes('jszip')) return 'vendor-jszip';
            if (id.includes('hls.js')) return 'vendor-hls';
            if (id.includes('react') || id.includes('react-dom') || id.includes('react-router-dom')) return 'vendor-react';
            if (id.includes('lucide-react')) return 'vendor-lucide';
            if (id.includes('@supabase')) return 'vendor-supabase';
          }
        },
      },
    },
  },
});
