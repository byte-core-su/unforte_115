// Static exercises compare salted digests without publishing a plain answer index.
// The browser still performs grading, so this is a deterrent to casual lookup.
(() => {
  'use strict';

  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }

  async function verify(seal, value) {
    const [salt, expected] = seal.split('.');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${value}`));
    const actual = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    return actual === expected;
  }

  // 找出哪幾格選錯：逐一比對選項組合的雜湊，不必在頁面放答案。回傳錯誤欄位的索引。
  async function wrongFields(seal, fields) {
    const options = fields.map(field => [...new Set(Array.from(field.options || [], option => option.value).filter(Boolean))]);
    if (options.reduce((total, list) => total * list.length, 1) > 5000) return [];
    const search = async picked => {
      if (picked.length === options.length) return await verify(seal, picked.join(':')) ? picked : null;
      for (const value of options[picked.length]) {
        const found = await search([...picked, value]);
        if (found) return found;
      }
      return null;
    };
    const answer = await search([]);
    return answer ? fields.flatMap((field, index) => field.value === answer[index] ? [] : [index]) : [];
  }

  const decodeFeedback = encoded => new TextDecoder().decode(Uint8Array.from(atob(encoded), char => char.charCodeAt(0)));
  const unavailable = '目前無法檢查。請用 HTTPS 或本機檔案重新開啟教材。';
  window.QuizVerification = { shuffle, verify, wrongFields, decodeFeedback, unavailable };
})();
