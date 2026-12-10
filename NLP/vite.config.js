
import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig({
  base: '/CSC-113-Final/',

  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        app: resolve(__dirname, 'app.html'),
      },
    },
  },
});
