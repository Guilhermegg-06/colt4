import { defineConfig } from '@playwright/test';
const baseURL=process.env.PLAYWRIGHT_BASE_URL??'http://127.0.0.1:5173';
export default defineConfig({testDir:'./tests',fullyParallel:false,workers:1,reporter:'list',use:{baseURL,launchOptions:{executablePath:process.env.CHROMIUM_PATH},trace:'retain-on-failure'},webServer:process.env.PLAYWRIGHT_BASE_URL?undefined:{command:'npm run dev',url:baseURL,reuseExistingServer:true,timeout:30000}});
