import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, '.', '');
  const isDevServer = command === 'serve' && mode === 'development';
  const geminiKey = env.VITE_GEMINI_API_KEY || env.GEMINI_API_KEY || env.VITE_API_KEY || '';
  const serperKey = env.VITE_SERPER_API_KEY || env.SERPER_API_KEY || '';
  return {
    base: './', // Required for Electron file:// protocol
    envPrefix: 'VITE_PUBLIC_',
    server: {
      port: 3000,
      host: '0.0.0.0', // Listen on all local IPs
      watch: {
        ignored: ['**/android/**', '**/dist/**', '**/electron/**'],
      },
    },
    optimizeDeps: {
      entries: ['index.html'],
    },
    plugins: [react(), tailwindcss(), basicSsl()],
    define: {
      'process.env.API_KEY': JSON.stringify(isDevServer ? geminiKey : ''),
      'process.env.SERPER_API_KEY': JSON.stringify(isDevServer ? serperKey : ''),
      'import.meta.env.VITE_VERCEL_API_URL': JSON.stringify(env.VITE_VERCEL_API_URL || ''),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
