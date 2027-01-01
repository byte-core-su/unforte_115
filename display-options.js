// 積木字的顏色。Scratch 的積木是亮色底配白字，顏色照原樣保留，學生才認得出類別；看不清楚時可以把字改成黑色。
// 電腦設定了「提高對比」時自動開啟；自己選過就照自己的。這是這臺裝置的設定，不是學生紀錄，換人使用時不清除。
(() => {
  'use strict';
  const key = 'unforte-block-text-v1', root = document.documentElement;
  const saved = () => { try { return localStorage.getItem(key); } catch { return null; } };
  const on = () => root.classList.contains('dark-block-text');
  function apply(value) {
    root.classList.toggle('dark-block-text', value);
    for (const box of document.querySelectorAll('[data-block-text]')) box.checked = value;
  }
  apply(saved() ? saved() === 'black' : matchMedia('(prefers-contrast: more)').matches);
  document.addEventListener('change', event => {
    if (!event.target.matches?.('[data-block-text]')) return;
    apply(event.target.checked);
    try { localStorage.setItem(key, on() ? 'black' : 'white'); } catch { /* 無法儲存時只在這一頁有效。 */ }
  });
  addEventListener('DOMContentLoaded', () => apply(on()));
  addEventListener('storage', event => { if (event.key === key) apply(event.newValue === 'black'); });
  window.DisplayOptions = { on };
})();
