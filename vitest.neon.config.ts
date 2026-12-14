import { defineConfig } from 'vitest/config';
export default defineConfig({test:{include:['integration/neon-live.test.ts'],fileParallelism:false,testTimeout:90000,hookTimeout:90000}});
