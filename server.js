// Minimal zero-dependency static server for the PCA Lab.
// Serves ./public, gzips text assets, and listens on Railway's $PORT.

const http = require('http');
const fs   = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.join(__dirname, 'public');
const PORT = process.env.PORT || 8080;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js'  : 'application/javascript; charset=utf-8',
  '.css' : 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png' : 'image/png',
  '.svg' : 'image/svg+xml',
  '.ico' : 'image/x-icon'
};
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.svg']);

const server = http.createServer((req, res) => {
  // Health check for Railway
  if (req.url === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    return res.end('ok');
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (e) {
    res.writeHead(400); return res.end('Bad request');
  }
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  // Resolve inside ROOT only — no path traversal
  const filePath = path.join(ROOT, path.normalize(urlPath));
  if (!filePath.startsWith(ROOT + path.sep) && filePath !== ROOT) {
    res.writeHead(403); return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // Unknown paths fall back to the lab itself
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-cache' });
      const fb = fs.createReadStream(path.join(ROOT, 'index.html'));
      fb.on('error', () => res.destroy());
      return fb.pipe(res);
    }

    const ext  = path.extname(filePath).toLowerCase();
    const type = TYPES[ext] || 'application/octet-stream';
    const gzip = COMPRESS.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');

    const headers = {
      'Content-Type' : type,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    };
    if (gzip) headers['Content-Encoding'] = 'gzip';
    else      headers['Content-Length']   = stat.size;

    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => res.destroy());
    if (gzip) stream.pipe(zlib.createGzip({ level: 6 })).pipe(res);
    else      stream.pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PCA Lab listening on :${PORT}`);
});
