import { defineConfig } from 'vite';

const backendProxyTarget = process.env.VITE_BACKEND_ORIGIN || 'http://127.0.0.1:5000';

const apiProxyConfig = {
  '/api': {
    target: backendProxyTarget,
    changeOrigin: true,
    secure: false,
  },
};

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  server: {
    proxy: apiProxyConfig,
  },
  preview: {
    proxy: apiProxyConfig,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-motion': ['framer-motion'],
          'vendor-icons': ['lucide-react'],
        },
      },
    },
  },
});

