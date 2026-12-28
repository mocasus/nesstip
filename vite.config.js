import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: ['es2019', 'safari13.1'],
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('@sentry')) return 'vendor-sentry';
          if (id.includes('react-dom') || id.includes('/node_modules/react/')) return 'vendor-react';
          if (id.includes('@supabase')) return 'vendor-supabase';
          if (id.includes('lucide-react')) return 'vendor-icons';
          if (id.includes('leaflet')) return 'vendor-map';
          if (id.includes('qrcode-generator') || id.includes('jsqr')) return 'vendor-qr';
          return undefined;
        }
      }
    }
  },
  server: {
    host: true,
    port: 5175
  }
});
