const { createServer } = require('node:http');
const { createReadStream } = require('node:fs');
const { createGzip } = require('node:zlib');
const { stat } = require('node:fs/promises');
const { resolve, relative, extname, sep } = require('node:path');

const root = resolve(__dirname, '..');
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.mp4': 'video/mp4',
  '.webm': 'video/webm', '.svg': 'image/svg+xml', '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2',
};

createServer(async (request, response) => {
  try {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    let filename = resolve(root, '.' + pathname.replaceAll('\\', '/'));
    const parts = relative(root, filename).split(sep);
    if (parts.some(part => part.startsWith('.') || ['functions', 'worker', 'scripts', 'test', 'node_modules'].includes(part))) {
      response.writeHead(404).end();
      return;
    }
    if ((await stat(filename)).isDirectory()) {
      if (!pathname.endsWith('/')) {
        response.writeHead(308, { Location: pathname + '/' }).end();
        return;
      }
      filename = resolve(filename, 'index.html');
    }
    const { size } = await stat(filename);
    const type = types[extname(filename).toLowerCase()];
    if (!type) {
      response.writeHead(404).end();
      return;
    }

    let start = 0;
    let end = size - 1;
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
    if (request.headers.range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range);
      start = Number(match?.[1]);
      end = match?.[2] ? Math.min(Number(match[2]), end) : end;
      if (!match || start > end) {
        response.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
        return;
      }
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
    }
    const gzip = !request.headers.range && /\bgzip\b/.test(request.headers['accept-encoding'] || '') && type.startsWith('text/');
    if (gzip) {
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
    } else {
      headers['Content-Length'] = Math.max(0, end - start + 1);
    }
    response.writeHead(request.headers.range ? 206 : 200, headers);
    if (request.method === 'HEAD' || !size) response.end();
    else {
      const file = createReadStream(filename, { start, end }).on('error', () => response.destroy());
      (gzip ? file.pipe(createGzip()) : file).pipe(response);
    }
  } catch {
    if (!response.headersSent) response.writeHead(404);
    response.end();
  }
}).listen(Number(process.env.PORT || 5000), '127.0.0.1');
