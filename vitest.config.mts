import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  resolve: {
    alias: { '@': path.resolve(__dirname, 'src') },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    // Live-API tests need a running Keygen; they skip themselves unless
    // KEYGEN_TEST_URL is set (see tests/live/README.md).
    testTimeout: 30_000,
  },
})
