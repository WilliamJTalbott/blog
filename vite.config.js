import { defineConfig } from 'vite';
import { sitePages } from './build/site-pages.js';

export default defineConfig({
  plugins: [sitePages()],
});
