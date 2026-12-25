const fs = require('node:fs/promises');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const modules = path.join(root, 'node_modules');
const fontPackage = '@fontsource-variable/noto-sans-tc';

async function loadLayoutAssets(origin) {
  // 課程只剩字型來自外部網站，其他元件都在專案內。
  const fontCss = await fs.readFile(path.join(modules, fontPackage, 'index.css'), 'utf8');
  const font = {
    contentType: 'text/css; charset=utf-8',
    body: fontCss.replaceAll('Noto Sans TC Variable', 'Noto Sans TC')
      .replaceAll('./files/', new URL(`node_modules/${fontPackage}/files/`, origin).href)
  };
  const localOrigin = new URL(origin).origin;
  return async context => {
    await context.route(url => url.origin !== localOrigin, async route => {
      const url = new URL(route.request().url());
      const asset = url.hostname === 'fonts.googleapis.com' && url.searchParams.get('family')?.startsWith('Noto Sans TC') ? font : null;
      if (asset) await route.fulfill({ ...asset, headers: { 'Access-Control-Allow-Origin': '*' } });
      else await route.abort();
    });
  };
}

module.exports = { loadLayoutAssets };
