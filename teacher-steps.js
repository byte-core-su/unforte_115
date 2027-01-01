// 教師頁的閱讀方式和學生教材相同：一次只看一件事。
// [data-teacher-tabs] 是分類頁籤，連結指向同一頁的 .teacher-panel；[data-teacher-steps] 裡的 .teacher-step 一次顯示一個。
// data-rows 讓每一組各排一列；data-word 換掉「上一步、下一步」的量詞；步驟的 data-mark 換掉圓圈裡的數字，空白就不顯示。
// 沒有 JavaScript 或列印時，全部內容照順序顯示。
(() => {
  'use strict';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function setupSteps(root) {
    const steps = [...root.querySelectorAll(':scope > .teacher-step')];
    if (steps.length < 2) return;
    steps.forEach((step, index) => { step.id ||= `${root.id || 'step'}-${index + 1}`; });
    const word = root.dataset.word || '步';
    let current = 0;
    const map = document.createElement('ol');
    map.className = 'teacher-steps__map';
    map.setAttribute('aria-label', word === '步' ? '步驟' : '目錄');
    const buttons = steps.map((step, index) => {
      const item = document.createElement('li');
      const group = step.dataset.group;
      if (group && group !== steps[index - 1]?.dataset.group) {
        const label = document.createElement('span');
        label.className = 'teacher-steps__group';
        label.textContent = group;
        item.append(label);
        map.classList.add('has-groups');
        if (group.startsWith('第二節') || (index && 'rows' in root.dataset)) { // 電腦上每組各排一列，全部都看得到。
          const line = document.createElement('li');
          line.className = 'teacher-steps__break';
          line.setAttribute('aria-hidden', 'true');
          map.append(line);
        }
      }
      const button = document.createElement('button');
      button.type = 'button';
      const mark = step.dataset.mark ?? index + 1;
      button.innerHTML = `${mark === '' ? '' : `<b>${mark}</b>`}<span></span>`;
      button.lastElementChild.textContent = step.dataset.step;
      button.addEventListener('click', () => show(index, true));
      item.append(button);
      map.append(item);
      return button;
    });
    const bar = document.createElement('div');
    bar.className = 'teacher-steps__bar';
    bar.innerHTML = `<button type="button" data-steps-previous>← 上一${word}</button><span role="status"></span><button type="button" class="is-main" data-steps-next></button>`;
    const [previous, status, next] = bar.children;
    previous.addEventListener('click', () => show(current - 1, true));
    next.addEventListener('click', () => show(current + 1, true));

    function show(index, move) {
      current = Math.max(0, Math.min(index, steps.length - 1));
      steps.forEach((step, position) => { step.hidden = position !== current; });
      buttons.forEach((button, position) => {
        if (position === current) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      previous.disabled = current === 0;
      next.hidden = current === steps.length - 1;
      // 小螢幕只顯示「上一步」「下一步」，字才不會被切掉。完整名稱留給讀屏和上方的步驟列。
      const name = position => steps[position]?.dataset.step || '';
      next.innerHTML = next.hidden ? '' : `下一${word}<span class="teacher-steps__name"></span> →`;
      if (!next.hidden) next.firstElementChild.textContent = `｜${name(current + 1)}`;
      for (const [button, label, position] of [[previous, `上一${word}`, current - 1], [next, `下一${word}`, current + 1]]) {
        if (name(position)) button.setAttribute('aria-label', `${label}｜${name(position)}`);
        else button.removeAttribute('aria-label');
      }
      status.textContent = `${current + 1}／${steps.length}`;
      buttons[current].scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (!move) return;
      history.replaceState(null, '', `#${steps[current].id}`); // 重新整理，或開了教材再返回，都停在同一步。
      const heading = steps[current].querySelector('h2, h3');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
      if (root.getBoundingClientRect().top < 0) root.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
    }
    root.classList.add('is-stepped');
    root.prepend(map);
    steps.at(-1).after(bar);
    root.showStepOf = node => { const index = steps.findIndex(step => step.contains(node)); if (index >= 0) show(index, false); };
    // 補充內容預設打開。手機先收起截圖、追問和延伸說明，還是放不下才收「可以這樣說」，要做的事和交件提醒一直打開；
    // 電腦只有一個畫面放不下時，才收起延伸說明。標題都看得到，點一下就打開。
    if (matchMedia('screen').matches) for (const step of steps) {
      const phone = innerWidth < 721;
      const extra = [...step.querySelectorAll(phone ? '.teacher-more[open], .note-fold[open]' : '.teacher-more[open]')];
      if (!extra.length && !phone) continue;
      show(steps.indexOf(step), false);
      const room = innerHeight - (phone ? 0 : map.offsetHeight) - bar.offsetHeight - parseFloat(getComputedStyle(bar).marginTop);
      while (extra.length && (phone || step.offsetHeight > room)) extra.pop().open = false;
      const say = phone && step.offsetHeight > room ? step.querySelector('.note-say[open]') : null;
      if (say) say.open = false;
    }
    // 網址的 # 可以指向一步，也可以指向那一步裡的任何一段。有分類頁籤的頁面，之後的變動由頁籤處理。
    const follow = move => {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      const index = target ? steps.findIndex(step => step.contains(target)) : -1;
      if (index < 0 && move) return;
      show(index, false);
      if (index >= 0 && !document.querySelector('[data-teacher-tabs]')) (target === steps[index] ? root : target).scrollIntoView({ block: 'start' });
    };
    follow(false);
    if (!document.querySelector('[data-teacher-tabs]')) addEventListener('hashchange', () => follow(true));
  }

  const tabKey = 'teacher-page-tab';
  const recall = (key = tabKey) => { try { return sessionStorage.getItem(key) || ''; } catch { return ''; } };
  const remember = (id, key = tabKey) => { try { sessionStorage.setItem(key, id); } catch { /* 記不住時，從第一類開始。 */ } };

  // 備課的年級和「圖卡／概念圖」：看完別的頁面回來，還是原來選的。網址寫明年級（#grade-8）時，以網址為準。
  function setupChoices() {
    const choices = [...document.querySelectorAll('.teacher-panel input[type="radio"][id^="course-map-"]')];
    const pick = id => { const choice = document.getElementById(id); if (choices.includes(choice)) choice.checked = true; };
    const fromHash = () => { const grade = location.hash.match(/^#grade-([78])$/)?.[1]; if (grade) { pick(`course-map-grade-${grade}`); remember(`course-map-grade-${grade}`, 'course-map-grade'); } };
    for (const name of new Set(choices.map(choice => choice.name))) pick(recall(name));
    fromHash();
    addEventListener('hashchange', fromHash);
    // 瀏覽器「上一頁」會自己還原選項，畫面還原後再記一次。
    const save = () => choices.filter(choice => choice.checked).forEach(choice => remember(choice.id, choice.name));
    choices.forEach(choice => choice.addEventListener('change', save));
    addEventListener('pageshow', () => setTimeout(save));
  }

  function setupTabs(nav) {
    const links = [...nav.querySelectorAll('a[href^="#"]')];
    const panels = links.map(link => document.querySelector(link.getAttribute('href')));
    // 網址的 # 可以指向分類，也可以指向分類裡的任何一段。沒有 # 時，回到這個分頁上次看的分類。
    function open(move) {
      const id = decodeURIComponent(location.hash.slice(1)) || recall();
      const target = id ? document.getElementById(id) : null;
      const found = panels.findIndex(panel => target && panel.contains(target));
      const index = found < 0 ? 0 : found;
      panels.forEach((panel, position) => { panel.hidden = position !== index; });
      links.forEach((link, position) => {
        if (position === index) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
      });
      remember(panels[index].id);
      if (!target || found < 0) return;
      target.closest('[data-teacher-steps]')?.showStepOf?.(target);
      for (let node = target; node; node = node.parentElement) if (node.matches('details')) node.open = true;
      if (panels.includes(target) || target.matches('.teacher-step')) { if (move) window.scrollTo({ top: 0, behavior: 'auto' }); } else target.scrollIntoView({ block: 'start' });
    }
    document.body.classList.add('has-teacher-tabs');
    addEventListener('hashchange', () => open(true));
    open(false);
  }

  // 收起來的內容，列印時要全部展開。
  let closed = [];
  addEventListener('beforeprint', () => { closed = [...document.querySelectorAll('.teacher-more:not([open]), .note-fold:not([open]), .note-say:not([open])')]; closed.forEach(item => { item.open = true; }); });
  addEventListener('afterprint', () => { closed.forEach(item => { item.open = false; }); });

  document.querySelectorAll('[data-teacher-steps]').forEach(setupSteps);
  setupChoices();
  document.querySelectorAll('[data-teacher-tabs]').forEach(setupTabs);
})();
