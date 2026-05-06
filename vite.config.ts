import { defineConfig } from 'vite';
import { resolve } from 'path';

export default defineConfig(({ command }) => ({
  root: command === 'serve' ? 'example' : undefined,
  publicDir: command === 'serve' ? '../public' : false,
  build: {
    lib: {
      entry: resolve(__dirname, 'src/lib/index.ts'),
      name: 'minim',
      formats: ['es', 'cjs'],
      fileName: (format) => `minim.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: {
      external: [],
    },
  },
}));
