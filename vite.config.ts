import { defineConfig,loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
export default defineConfig(({mode})=>{
  const env=loadEnv(mode,process.cwd(),'VITE_');
  if(env.VITE_SUPABASE_PUBLISHABLE_KEY&&!env.VITE_SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_')||Object.keys(env).some(key=>/^VITE_.*(?:SERVICE_ROLE|SECRET)/i.test(key)))throw new Error('Build bloqueado: apenas chave publicável é permitida em VITE_*.');
  return{plugins:[react(),tailwindcss()]};
});
