import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({...base,testDir:'./tests-api',testMatch:'*.spec.ts',testIgnore:[],timeout:90000,use:{...base.use,baseURL:'http://127.0.0.1:5176'},webServer:undefined});
