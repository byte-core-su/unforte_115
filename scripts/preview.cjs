const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.md': 'text/plain; charset=utf-8', '.css': 'text/css; charset=utf-8', '.py': 'text/plain; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.gs': 'text/plain; charset=utf-8', '.zip': 'application/zip', '.woff2': 'font/woff2' };
async function servePreview(request, response) {
  try {
    let relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (relative.endsWith('/')) relative += 'index.html';
    const filename = path.resolve(root, `.${relative}`);
    const within = path.relative(root, filename);
    if (within.startsWith('..') || path.isAbsolute(within) || within.split(path.sep).some(part => part.startsWith('.'))) {
      response.writeHead(403); response.end('Forbidden'); return;
    }
    const content = await fs.readFile(filename);
    response.writeHead(200, { 'Content-Type': types[path.extname(filename)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    response.end(content);
  } catch { response.writeHead(404); response.end('Not found'); }
}

function createPreviewServer() {
  return http.createServer(servePreview);
}

if (require.main === module) {
  const port = Number(process.env.PYTHONLAB_PREVIEW_PORT || 4173);
  createPreviewServer().listen(port, '127.0.0.1', () => {
    console.log(`教材首頁：http://127.0.0.1:${port}/\nPython Lab：http://127.0.0.1:${port}/pythonlab/index.html`);
  });
}

module.exports = { createPreviewServer };
