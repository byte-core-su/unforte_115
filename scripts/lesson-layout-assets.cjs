const fs = require('node:fs/promises');
const path = require('node:path');
const postcss = require('postcss');
const tailwindcss = require('tailwindcss');

const root = path.resolve(__dirname, '..');
const modules = path.join(root, 'node_modules');
const fontPackage = '@fontsource-variable/noto-sans-tc';

async function loadLayoutAssets(origin, entries) {
  const scripts = await fs.readdir(root);
  const content = [...entries, ...scripts.filter(file => file.endsWith('.js'))]
    .map(file => path.join(root, file).replaceAll(path.sep, '/'));
  const { css } = await postcss([tailwindcss({ content })])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const js = 'application/javascript; charset=utf-8';
  const assets = new Map();
  assets.set('https://cdn.tailwindcss.com/', {
    contentType: js,
    body: `document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = ${JSON.stringify(css)};
      document.head.appendChild(style);
    });`
  });
  for (const [url, file] of [
    ['https://unpkg.com/react@18/umd/react.production.min.js', 'react/umd/react.production.min.js'],
    ['https://unpkg.com/react-dom@18/umd/react-dom.production.min.js', 'react-dom/umd/react-dom.production.min.js'],
    ['https://unpkg.com/@babel/standalone@7.24.4/babel.min.js', '@babel/standalone/babel.min.js'],
    ['https://unpkg.com/lucide@1.72.0', 'lucide/dist/umd/lucide.min.js']
  ]) {
    assets.set(url, { contentType: js, body: await fs.readFile(path.join(modules, file)) });
  }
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
      const asset = assets.get(url.href) || (url.hostname === 'fonts.googleapis.com' && url.searchParams.get('family')?.startsWith('Noto Sans TC') ? font : null);
      if (asset) await route.fulfill({ ...asset, headers: { 'Access-Control-Allow-Origin': '*' } });
      else await route.abort();
    });
  };
}

module.exports = { loadLayoutAssets };
