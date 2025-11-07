/*
 * @Author: wangyahao 798304394@qq.com
 * @Date: 2025-08-18 11:16:30
 * @LastEditors: wangyahao 798304394@qq.com
 * @LastEditTime: 2025-11-04 10:10:00
 * @FilePath: /人脸识别h5/vite.config.js
 * @Description: 请输入描述
 * 
 * Copyright (c) 2025 by wangyahao 798304394@qq.com, All Rights Reserved. 
 */
// vite.config.js
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { resolve } from 'path';

export default defineConfig({
  base: '',
  server: {
    https: true,
    port: 3001,
  },
  plugins: [basicSsl()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    minify: 'terser',
    sourcemap: false
  }
});