'use strict';

// 課程總覽：顯示這個瀏覽器裡的個人能量與稱號，並可把進度存成檔案帶走。
(() => {
  const prefix = 'unforte:lesson:v1:';
  const lessonFile = /^1150[78]0[1-6]\.html$/;
  const badgeNames = { firstRun: '🚀 第一次跑成功', debugger: '🔧 除錯高手', challenger: '💎 挑戰者', finish: '🏁 抵達終點' };
  const ranks = [[0, '見習生'], [0.25, '探索員'], [0.5, '領航員'], [0.75, '艦長'], [1, '星際指揮官']];
  const maxFileSize = 2000000;
  const folder = new URL('.', location.href).pathname;
  const cards = [...document.querySelectorAll('.course-overview__card')];
  const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const read = file => {
    try {
      const record = JSON.parse(localStorage.getItem(prefix + folder + file));
      return isRecord(record) ? record : null;
    } catch { return null; }
  };
  const energyOf = record => {
    const [earned, total] = Array.isArray(record?.energy) ? record.energy : [];
    return Number.isInteger(earned) && Number.isInteger(total) && total > 0 && earned >= 0 && earned <= total ? [earned, total] : null;
  };
  const fileOf = card => new URL(card.href).pathname.split('/').pop();
  // CodeGame 的紀錄一起帶走；讀回時只收這兩類鍵，內容由 CodeGame 自己再驗證。
  const gameKey = key => key === 'codegame.student.v1' || key.startsWith('codegame.codehour.v1:');
  function gameRecords() {
    try { return Object.fromEntries(Object.keys(localStorage).filter(gameKey).map(key => [key, localStorage.getItem(key)])); } catch { return {}; }
  }
  const allLessons = ['7', '8'].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));

  const panel = document.createElement('section');
  panel.className = 'course-overview__progress';
  panel.id = 'progress-file';
  panel.setAttribute('aria-labelledby', 'progress-file-title');
  panel.innerHTML = `
    <h2 id="progress-file-title">我的闖關紀錄</h2>
    <p class="course-overview__rank" data-progress-rank></p>
    <p data-progress-badges></p>
    <div class="course-overview__progress-actions">
      <button type="button" data-progress-download>下載進度檔</button>
      <label>讀回進度檔 <input type="file" accept=".json,application/json" data-progress-upload></label>
    </div>
    <p>紀錄只存在這臺電腦的瀏覽器。電腦重開機會清除資料時，下課前先下載，下次上課再讀回。</p>
    <p role="status" data-progress-status></p>`;
  document.querySelector('.course-overview__grid')?.closest('section')?.before(panel);
  const status = panel.querySelector('[data-progress-status]');

  function render() {
    let sum = 0;
    let finished = 0;
    const badges = new Set();
    for (const card of cards) {
      card.querySelector('.course-overview__energy')?.remove();
      const record = read(fileOf(card));
      const energy = energyOf(record);
      if (!energy) continue;
      const done = record.route?.finished === true;
      sum += done ? 1 : energy[0] / energy[1];
      if (done) finished += 1;
      if (Array.isArray(record.badges)) record.badges.filter(id => Object.hasOwn(badgeNames, id)).forEach(id => badges.add(id));
      const badge = document.createElement('span');
      badge.className = 'course-overview__energy';
      badge.textContent = done ? '🏁 已完成' : `⚡ ${energy[0]}／${energy[1]}`;
      card.querySelector('.course-overview__meta')?.append(badge);
    }
    const ratio = cards.length ? sum / cards.length : 0;
    const rank = ranks.findLast(([needed]) => ratio >= needed)[1];
    const next = ranks.find(([needed]) => ratio < needed);
    panel.querySelector('[data-progress-rank]').textContent =
      `稱號：${rank}｜完成 ${finished}／${cards.length} 課${next ? `｜再收集一些能量，就能成為「${next[1]}」` : '｜全部完成！'}`;
    panel.querySelector('[data-progress-badges]').textContent =
      badges.size ? `徽章：${[...badges].map(id => badgeNames[id]).join('、')}` : '徽章：還沒有。完成第一次成功執行就能拿到第一枚。';
  }

  panel.querySelector('[data-progress-download]').addEventListener('click', () => {
    const lessons = Object.fromEntries(allLessons.flatMap(file => { const record = read(file); return record ? [[file, record]] : []; }));
    const count = Object.keys(lessons).length;
    const game = gameRecords();
    if (!count && !Object.keys(game).length) { status.textContent = '目前還沒有紀錄可以下載。先完成一個步驟再來。'; return; }
    const blob = new Blob([JSON.stringify({ type: 'unforte-progress', version: 1, savedAt: new Date().toISOString(), lessons, game })], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, '0')).join('');
    link.download = `unforte-progress-${stamp}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    status.textContent = `已下載 ${count} 課的進度${Object.keys(game).length ? '和 CodeGame 紀錄' : ''}。請存到隨身碟或自己的雲端硬碟。`;
  });

  panel.querySelector('[data-progress-upload]').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    try {
      if (file.size > maxFileSize) throw new Error('檔案太大，請選「unforte-progress」開頭的檔案。');
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('讀不懂這個檔案，請選「unforte-progress」開頭的檔案。'); }
      if (data?.type !== 'unforte-progress' || data.version !== 1 || !isRecord(data.lessons)) throw new Error('這不是闖關進度檔，請重新選擇。');
      const lessons = Object.entries(data.lessons).filter(([name, record]) => lessonFile.test(name) && isRecord(record));
      const game = Object.entries(isRecord(data.game) ? data.game : {}).filter(([key, value]) => gameKey(key) && typeof value === 'string');
      if (!lessons.length && !game.length) throw new Error('檔案裡沒有課程紀錄。');
      const current = gameRecords();
      const replaced = lessons.some(([name]) => read(name)) || game.some(([key]) => Object.hasOwn(current, key));
      if (replaced && !window.confirm('這臺電腦已經有闖關紀錄，要用進度檔取代嗎？')) { status.textContent = '已取消，原本的紀錄沒有改變。'; return; }
      for (const [name, record] of lessons) localStorage.setItem(prefix + folder + name, JSON.stringify(record));
      for (const [key, value] of game) localStorage.setItem(key, value);
      render();
      status.textContent = `已讀回 ${lessons.length} 課的進度${game.length ? '和 CodeGame 紀錄' : ''}，可以繼續闖關。`;
    } catch (error) {
      status.textContent = error.name === 'Error' ? error.message : '無法寫入紀錄，請確認瀏覽器允許儲存資料。';
    } finally { input.value = ''; }
  });

  render();
  if (location.hash === '#progress-file') panel.scrollIntoView();
})();
