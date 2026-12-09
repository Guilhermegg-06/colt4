import { defineConfig } from '@playwright/test';
import base from './playwright.config';
export default defineConfig({...base,testMatch:'live.spec.ts',testIgnore:[],timeout:90000,use:{...base.use,baseURL:'http://127.0.0.1:5174'},webServer:undefined});
