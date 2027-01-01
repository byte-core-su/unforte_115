// 12 課共用的外部元件改放在專案內，教室網路只要連得到本站就能上課。
// 用法：node scripts/build-lesson-assets.cjs；加上 --check 只檢查產生的檔案是否為最新。
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const lessons = [7, 8].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));

// 和白字、白底的對比至少 4.5：1，視力較弱的學生也看得清楚（WCAG 2.1 AA）。
const readable = {
  slate: { 500: '#526077' }, emerald: { 500: '#047857', 600: '#047857' }, rose: { 500: '#be123c', 600: '#be123c' }, orange: { 500: '#c2410c', 600: '#c2410c' },
  amber: { 500: '#b45309', 600: '#b45309' }, cyan: { 500: '#0e7490', 600: '#0e7490' }, red: { 500: '#b91c1c' }, teal: { 600: '#0f766e' }, blue: { 500: '#1d4ed8', 600: '#1d4ed8' }
};

async function build() {
  const postcss = require('postcss');
  const tailwindcss = require('tailwindcss');
  const babel = require('@babel/standalone');
  // 只看課程頁真的載入的程式，資料夾裡其他檔案不影響結果。
  const loaded = lessons.flatMap(page => [...read(page).matchAll(/<script src="([\w.-]+\.js)"/g)].map(([, file]) => file));
  const own = [...new Set([...loaded, 'list-lesson.jsx'])].filter(file => !/^(blockly-|lucide-|react-|list-lesson\.js$)/.test(file)).sort();
  const content = [...lessons, ...own].map(file => ({ raw: read(file), extension: path.extname(file).slice(1) }));
  const { css } = await postcss([tailwindcss({ content, theme: { extend: { colors: readable } } })])
    .process('@tailwind base; @tailwind components; @tailwind utilities;', { from: undefined });
  const { code } = babel.transform(read('list-lesson.jsx'), { presets: [['react', { runtime: 'classic' }]], sourceType: 'script' });
  const generated = '由 scripts/build-lesson-assets.cjs 產生，請勿直接修改。';
  return {
    'lesson-tailwind.css': `/* ${generated} Tailwind CSS（MIT）。 */\n${css}\n`,
    'list-lesson.js': `// ${generated} 原始檔是 list-lesson.jsx。\n(() => {\n${code}\n})();\n`,
    'lucide-1.72.0.js': read('node_modules/lucide/dist/umd/lucide.min.js'),
    'react-18.3.1.js': `${read('node_modules/react/umd/react.production.min.js')}\n${read('node_modules/react-dom/umd/react-dom.production.min.js')}`
  };
}

async function main() {
  const files = await build();
  const stale = Object.entries(files).filter(([file, text]) => !fs.existsSync(path.join(root, file)) || read(file) !== text).map(([file]) => file);
  if (process.argv.includes('--check')) {
    if (stale.length) throw Error(`這些檔案不是最新：${stale.join('、')}。請執行 npm run build:lesson-assets。`);
    console.log('課程共用元件都是最新版本。');
    return;
  }
  for (const file of stale) fs.writeFileSync(path.join(root, file), files[file]);
  console.log(stale.length ? `已更新：${stale.join('、')}` : '沒有需要更新的檔案。');
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
