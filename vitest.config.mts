import { defineConfig } from 'vitest/config';

export default defineConfig({
   test: {
      include: ['src/**/*.test.ts', 'src/**/*.spec.ts', 'src/**/*.vitest.ts', 'tests/**/*.test.ts'],
   },
});
