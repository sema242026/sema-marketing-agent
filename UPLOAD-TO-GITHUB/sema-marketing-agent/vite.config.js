import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
// Two pages: the website (/) and the phone app (/m/).
export default defineConfig({plugins:[react()],server:{host:'127.0.0.1',port:4173,strictPort:true},build:{rollupOptions:{input:{main:'index.html',mobile:'m/index.html'}}}});
