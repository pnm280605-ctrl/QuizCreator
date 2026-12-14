import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// GitHub Pages phục vụ site tại https://<user>.github.io/<tên-repo>/
// Workflow deploy truyền BASE_PATH=/<tên-repo>/; khi chạy cục bộ dùng "/".
export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1600 },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
