import node from '@astrojs/node';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://github.com/cleberli/Game-Collection',
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: {
    host: '127.0.0.1',
    port: 4321,
    strictPort: true,
  },
});
