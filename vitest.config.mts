import { defineConfig } from 'vitest/config';

export default defineConfig({
   test: {
      include: ['src/**/*.test.ts', 'src/**/*.spec.ts', 'src/**/*.vitest.ts', 'tests/**/*.test.ts'],
      coverage: {
         provider: 'v8',
         include: ['src/services/**/*.ts', 'src/repositories/**/*.ts'],
         exclude: ['**/*.spec.ts', '**/*.test.ts'],
         reporter: ['text', 'json-summary', 'html'],
         thresholds: {
            perFile: true,
            statements: 91,
            branches: 91,
            functions: 91,
            lines: 91,
         },
      },
   },
});
