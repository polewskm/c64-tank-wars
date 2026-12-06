// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

// Builds the page into artifacts/web/, which tools/site-build.mjs turns into each version folder's page and the root
// page (ADR-1012). The relative base makes the built index.html name its files ./assets/<name>, and every import
// inside the bundle relative to the bundle itself, so one build serves a page at any depth of the site:
// site-build.mjs points ./assets/ at the site's own assets/ folder for each page.
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    outDir: '../artifacts/web',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
