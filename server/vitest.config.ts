import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: false,
    testTimeout: 15000,
    env: {
      DATABASE_URL: 'file:./test.db',
      OPENROUTER_API_KEY: '',
      OPENROUTER_MODEL: 'google/gemini-2.5-flash',
    },
  },
});
