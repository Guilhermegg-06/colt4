import { defineConfig } from '@playwright/test';
const baseURL=process.env.PLAYWRIGHT_BASE_URL??'http://127.0.0.1:5175';
export default defineConfig({testDir:'./tests',testIgnore:['**/live.spec.ts'],fullyParallel:false,workers:1,reporter:'list',use:{baseURL,launchOptions:{executablePath:process.env.CHROMIUM_PATH},trace:'retain-on-failure'},webServer:process.env.PLAYWRIGHT_BASE_URL?undefined:{command:'npm run dev -- --port 5175',url:baseURL,reuseExistingServer:false,timeout:60000,env:{VITE_SUPABASE_URL:'',VITE_SUPABASE_PUBLISHABLE_KEY:''}}});
