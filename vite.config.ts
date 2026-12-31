import type { IncomingMessage } from 'node:http';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

/** Chạy các hàm trong api/ khi dev, hộp thư nằm trong bộ nhớ. */
function devApi(): Plugin {
  const readBody = async (req: IncomingMessage) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    return Buffer.concat(chunks).toString('utf8');
  };
  return {
    name: 'dev-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const match = req.url?.match(/^\/api\/(mcp|inbox|history)\//);
        if (!match) return next();
        try {
          const mod = await server.ssrLoadModule(`/server/${match[1]}.ts`);
          const method = req.method ?? 'GET';
          const request = new Request(`http://localhost${req.url}`, {
            method,
            headers: req.headers as Record<string, string>,
            body: method === 'GET' ? undefined : await readBody(req),
          });
          const response: Response = await (mod.handleMcp ?? mod.handleInbox ?? mod.handleHistory)(request);
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(await response.text());
        } catch (error) {
          console.error(error);
          res.writeHead(500).end();
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [
    preact(),
    devApi(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      workbox: { globPatterns: ['**/*.{js,css,html,woff2}'], navigateFallbackDenylist: [/^\/api\//] },
      manifest: {
        name: 'Sổ tay orderflow',
        short_name: 'Orderflow',
        lang: 'vi',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#10141c',
        theme_color: '#10141c',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
