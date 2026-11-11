import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    define: {
      // Client Key is intentionally public; keep Server Key out of Vite env.
      'import.meta.env.VITE_MIDTRANS_CLIENT_KEY': JSON.stringify(
        env.VITE_MIDTRANS_CLIENT_KEY || env.MIDTRANS_CLIENT_KEY || ''
      )
    },
    server: { port: 5174 }
  };
});
