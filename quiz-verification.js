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

  const decodeFeedback = encoded => new TextDecoder().decode(Uint8Array.from(atob(encoded), char => char.charCodeAt(0)));
  const unavailable = '目前無法檢查。請用 HTTPS 或本機檔案重新開啟教材。';
  window.QuizVerification = { shuffle, verify, decodeFeedback, unavailable };
})();
