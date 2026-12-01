import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import { localEnvironment } from './src/local.mjs';
import { secure } from './src/app.js';
import { reminders } from './src/reminders.js';
const root = fileURLToPath(new URL('./public/', import.meta.url)),
  port = Number(process.env.PORT || 4173),
  host = process.env.HOST || '127.0.0.1';
const env = await localEnvironment(resolve(process.env.DATA_DIR || '.data'));
const base = env.PUBLIC_ORIGIN || 'http://' + host + ':' + port,
  types = {
    '.json':'application/json',
    '.woff2': 'font/woff2',
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
  };
env.asset = async (path) => {
  if (!/^\/(?:[\w.-]+|img\/[\w.-]+)$/.test(path) || !types[extname(path)]) return null;
  try {
    return new Response(await readFile(root + path.slice(1)), {
      headers: {
        'Content-Type': types[extname(path)],
        'Cache-Control': 'public,max-age=0,must-revalidate',
      },
    });
  } catch {
    return null;
  }
};
const server = createServer(async (input, output) => {
  try {
    const parts = [];
    let size = 0;
    for await (const part of input) {
      size += part.length;
      if (size > 9 * 1048576) {
        output.writeHead(413);
        output.end('Envio muito grande.');
        return;
      }
      parts.push(part);
    }
    const req = new Request(new URL(input.url, base), {
      method: input.method,
      headers: input.headers,
      body: parts.length ? Buffer.concat(parts) : undefined,
    });
    const res = await secure(req, { ...env, peer: input.socket.remoteAddress });
    output.writeHead(res.status, Object.fromEntries(res.headers));
    if (res.body && input.method !== 'HEAD') Readable.fromWeb(res.body).pipe(output);
    else output.end();
  } catch {
    if (!output.headersSent) output.writeHead(500);
    output.end();
  }
});
server.listen(port, host, () => console.log('Vianu disponível em ' + base));
const interval = setInterval(
  () => reminders(env).catch(() => console.error('Falha no processamento de lembretes.')),
  60000,
);
interval.unref();
process.on('SIGTERM', () =>
  server.close(() => {
    clearInterval(interval);
    env.close();
  }),
);
