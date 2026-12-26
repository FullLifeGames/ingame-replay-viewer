import { defineConfig } from 'vitest/config'

// The unit specs run in Node; the build machine allows four workers at most (AGENTS.md).
export default defineConfig({
  test: {
    environment: 'node',
    maxWorkers: 4,
    // Some specs play a whole battle, which takes the build machine 3 to 5 s beside other work, so
    // Vitest's own 5 s end a sound one now and then.
    testTimeout: 30_000,
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // main.ts, view.ts and replay-view.ts are the page's DOM wiring; the e2e covers them, and the
      // Node specs have no DOM to run them in.
      // The same holds for the viewer's wiring in src/web/wasm/, its run, its worker and its audio
      // worklet.
      exclude: [
        'src/**/*.test.ts',
        'src/web/main.ts',
        'src/web/view.ts',
        'src/web/replay-view.ts',
        'src/web/page-element.ts',
        'src/web/wasm/main.ts',
        'src/web/wasm/view.ts',
        'src/web/wasm/run.ts',
        'src/web/wasm/worker.ts',
        'src/web/wasm/audio-worklet.ts',
      ],
      reporter: ['text-summary', 'html'],
      thresholds: {
        'src/script/**': { lines: 90, branches: 90 },
        'src/live/**': { lines: 90, branches: 90 },
        'src/gen3/**': { lines: 90, branches: 90 },
        'src/gen5/**': { lines: 90, branches: 90 },
        'src/patch/**': { lines: 90, branches: 90 },
      },
    },
  },
})
