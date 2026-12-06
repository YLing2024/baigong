import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径：产物可挂在任意子路径下，不需要额外配 base。
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    // 工具自带 CSS，随各自的动态 chunk 一起加载，避免把所有工具样式塞进首屏。
    cssCodeSplit: true,
  },
});
