'use strict';

// 課程總覽：顯示這個瀏覽器裡的個人能量與稱號，並可把進度存成檔案帶走。
(() => {
  const badgeNames = { firstRun: '🚀 第一次跑成功', debugger: '🔧 除錯高手', challenger: '💎 挑戰者', finish: '🏁 抵達終點' };
  const ranks = [[0, '見習生'], [0.25, '探索員'], [0.5, '領航員'], [0.75, '艦長'], [1, '星際指揮官']];
  const cards = [...document.querySelectorAll('.course-overview__card')];
  const read = window.ProgressFile.readLesson;
  const energyOf = record => {
    const [earned, total] = Array.isArray(record?.energy) ? record.energy : [];
    return Number.isInteger(earned) && Number.isInteger(total) && total > 0 && earned >= 0 && earned <= total ? [earned, total] : null;
  };
  const fileOf = card => new URL(card.href).pathname.split('/').pop();
  const panel = document.createElement('section');
  panel.className = 'course-overview__progress';
  panel.id = 'progress-file';
  panel.setAttribute('aria-labelledby', 'progress-file-title');
  panel.innerHTML = `
    <h2 id="progress-file-title">我的闖關紀錄</h2>
    <p data-progress-owner></p>
    <p class="course-overview__rank" data-progress-rank></p>
    <p data-progress-badges></p>
    <div class="course-overview__progress-actions">
      <button type="button" data-progress-download>下載進度檔</button>
      <label>讀回進度檔 <input type="file" accept=".json,application/json" data-progress-upload></label>
      <button type="button" class="course-overview__switch" data-progress-switch>換人使用</button>
    </div>
    <p>紀錄只存在這臺電腦的瀏覽器。電腦重開機會清除資料時，下課前先下載，下次上課再讀回。檔案只存你自己的紀錄，包含七、八年級各課、CodeGame 和 Python Lab。</p>
    <p>和別人共用這臺電腦時，離開前先下載，再按「換人使用」清除。畫面上不是你的紀錄時，也按「換人使用」。</p>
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
    const { student, content } = window.ProgressFile.ownerSummary();
    panel.querySelector('[data-progress-owner]').textContent = content ? `目前是這位學生的紀錄：${student}` : '目前沒有紀錄，可以直接開始。';
    const ratio = cards.length ? sum / cards.length : 0;
    const rank = ranks.findLast(([needed]) => ratio >= needed)[1];
    const next = ranks.find(([needed]) => ratio < needed);
    panel.querySelector('[data-progress-rank]').textContent =
      `稱號：${rank}｜完成 ${finished}／${cards.length} 課${next ? `｜再收集一些能量，就能成為「${next[1]}」` : '｜全部完成！'}`;
    panel.querySelector('[data-progress-badges]').textContent =
      badges.size ? `徽章：${[...badges].map(id => badgeNames[id]).join('、')}` : '徽章：還沒有。完成第一次成功執行就能拿到第一枚。';
  }

  panel.querySelector('[data-progress-download]').addEventListener('click', async () => { status.textContent = await window.ProgressFile.download(); });

  panel.querySelector('[data-progress-upload]').addEventListener('change', async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    const { done, message } = await window.ProgressFile.restore(file);
    if (done) render();
    status.textContent = message;
    input.value = '';
  });

  panel.querySelector('[data-progress-switch]').addEventListener('click', async () => {
    const { done, message } = await window.ProgressFile.switchStudent();
    if (done) render();
    status.textContent = message;
  });

  // 按瀏覽器的上一頁回到總覽時，顯示最新的紀錄。
  window.addEventListener('pageshow', event => { if (event.persisted) render(); });
  // 別的分頁換人或讀回進度，或在這一頁確認「不是我」之後，重新載入。
  window.addEventListener('storage', event => { if (event.key === 'unforte-progress-restored') location.reload(); });
  render();
  if (location.hash === '#progress-file') panel.scrollIntoView();
})();
