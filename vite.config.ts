import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // 线上挂在域名根：资源必须用 /assets/* 绝对路径，否则 /json 这类深链会去
  // /json/assets/* 找文件。静态服务器负责把未知路径回落到 index.html。
  base: '/',
  plugins: [react()],
  build: {
    target: 'es2022',
    // 工具自带 CSS，随各自的动态 chunk 一起加载，避免把所有工具样式塞进首屏。
    cssCodeSplit: true,
  },
});
