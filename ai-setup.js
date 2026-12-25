// AI 判讀設定頁：複製後端程式，並檢查老師部署好的網址。
(() => {
  const copyResult = document.querySelector('[data-copy-result]');
  document.querySelector('[data-copy-code]').addEventListener('click', async () => {
    try {
      const response = await fetch('backend/Code.gs');
      if (!response.ok) throw new Error(response.status);
      await navigator.clipboard.writeText(await response.text());
      copyResult.textContent = '已複製，請到 Apps Script 貼上。';
    } catch {
      copyResult.textContent = '無法自動複製。請按「開啟原始檔」，全選後複製。';
    }
  });

  const form = document.querySelector('[data-check-form]');
  const result = document.querySelector('[data-check-result]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const url = form.querySelector('input').value.trim();
    if (!/^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(url)) {
      result.textContent = '網址格式不對。請複製「網頁應用程式」的網址，開頭是 https://script.google.com/，結尾是 /exec。';
      return;
    }
    result.textContent = '檢查中…';
    try {
      const data = await (await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(20000) })).json();
      if (data.service !== 'unforte-ai-review') throw new Error('service');
      if (!data.ready) { result.textContent = '網址正確，但指令碼屬性還缺 CLAUDE_API_KEY 或 CLASS_CODE。'; return; }
      result.textContent = '後端已就緒。請貼進 ai-review.js：';
      const line = document.createElement('code');
      line.textContent = `const endpoint = '${url}';`;
      result.append(document.createElement('br'), line);
    } catch {
      result.textContent = '連不上這個網址。請確認「誰可以存取」是「所有人」，並且已經部署。';
    }
  });
})();
