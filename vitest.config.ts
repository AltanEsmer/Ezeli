import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/import/**/*.test.ts'],
    // Import tests run the owner CLI and wait on the local database and storage.
    testTimeout: 20_000,
  },
})
