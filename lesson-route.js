// 學習路線引導：把一頁教材整理成「一步接一步」的單一路線。
// - 學生一次看一個步驟，完成後才開啟下一步。回看已完成的步驟不影響進度。
// - 操作說明放在活動前，完成標準和繼續按鈕放在活動後。
// - 步驟、文字草稿與積木程式保存在同一瀏覽器的設定檔。
// - 教師示範模式：從「教師備課」開啟，或網址加 ?teacher=1／?route=all。只在目前分頁有效，
//   可直接跳到任一步、不必勾選完成標準，也可一鍵全部展開。
// 使用：LessonRoute.start({ steps: [...], next: { href, label } })
(() => {
  'use strict';

  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const formatPrompt = window.CourseScenarios.formatPrompt;
  const formatInstruction = window.CourseScenarios.formatInstruction || formatPrompt;
  const questionBox = (text, label = '題目', focusable = false) =>
    `<p class="lesson-question" data-question-label="${escapeHtml(label)}"${focusable ? ' tabindex="-1"' : ''}>${formatPrompt(text)}</p>`;
  const stepsMarkup = steps => `<ol class="lesson-route__criteria" role="list">${steps.map(({ label, done }, index) =>
    `<li><span class="lesson-route__criterion-number" aria-hidden="true">${index + 1}</span>
    <span>${formatInstruction(label)}</span><strong class="${done === null ? 'is-self-check' : done ? 'is-met' : 'is-pending'}">${done === null ? '自行確認' : done ? '已完成' : '待完成'}</strong></li>`).join('')}</ol>`;
  const renderedCriteria = new WeakMap();
  function showCriteria(container, steps) {
    if (!container) return;
    const markup = stepsMarkup(steps);
    if (renderedCriteria.get(container) === markup) return;
    renderedCriteria.set(container, markup);
    container.innerHTML = markup;
  }
  const isProgram = step => Boolean(step?.anchors?.some(anchor => /^#(?:[\w-]+-)?block-program$/.test(anchor)));
  const programActions = {
    variables: { label: '新增變數', target: '[data-program-variable-name]' },
    functions: { label: '建立函式積木', target: '[data-program-function-name]' },
    palette: { label: '從工具箱拖積木', target: '[data-program-palette-heading]' },
    values: { label: '填入積木空格', target: '[data-program-number-slot]:placeholder-shown, button[data-program-operand-slot][draggable="false"], [data-program-canvas]' },
    branches: { label: '放入分支積木', target: '[data-program-branch-slot][draggable="false"], [data-program-canvas]' },
    edit: { label: '修改本組積木', target: '[data-program-work] h4' },
    cases: { label: '更換測試資料', target: '[data-program-case]' },
    base: { label: '選原組', target: '[data-program-case]' },
    restore: { label: '改回原組的數字', target: '[data-program-restore]', activate: true },
    fields: { label: '只改一個數字', target: '[data-program-value]' },
    run: { label: '執行本組', target: '[data-program-run]', activate: true },
    compare: { label: '比對檢查', target: '[data-program-compare]', activate: true },
    'copy-all': { label: '複製試跑紀錄', target: '[data-program-copy-all]', activate: true }
  };
  const teacher = window.TeacherDemo;
  const demo = teacher.isOn();
  let lessonDomReady = typeof document === 'undefined' || !['loading', 'interactive'].includes(document.readyState);
  if (!lessonDomReady) document.addEventListener('DOMContentLoaded', () => { lessonDomReady = true; }, { once: true });
  if (demo) document.documentElement.setAttribute('data-teacher-route', '');

  function findAnchor(locator) {
    if (typeof locator === 'string') return document.querySelector(locator);
    if (locator.up) return document.querySelector(locator.up);
    if (locator.common) {
      const nodes = locator.common.map(selector => document.querySelector(selector));
      if (nodes.some(node => !node)) return null;
      let ancestor = nodes[0];
      while (ancestor && !nodes.every(node => ancestor.contains(node))) ancestor = ancestor.parentElement;
      return ancestor;
    }
    return null;
  }

  // A heading's region is its highest ancestor that does not also hold another step's anchor.
  function regionFor(anchor, locator, foreignAnchors) {
    if (typeof locator === 'string' || locator.common) return anchor;
    let region = anchor;
    while (region.parentElement && region.parentElement !== document.body &&
      !foreignAnchors.some(other => other !== anchor && region.parentElement.contains(other))) {
      region = region.parentElement;
    }
    return region;
  }

  const flowNode = (label, kind = 'step') => `<span class="lesson-flow-hint__node is-${kind}">${formatInstruction(label)}</span>`;
  const flowArrow = '<span class="lesson-flow-hint__arrow" aria-hidden="true">↓</span>';

  function flowCard(card) {
    if (typeof card === 'string') return flowNode(card);
    if (card.branches) {
      return `<span class="lesson-flow-hint__card">${flowNode(card.label, 'condition')}
        ${flowArrow}<span class="lesson-flow-hint__branches">${card.branches.map(label => flowNode(label)).join('')}</span></span>`;
    }
    return `<span class="lesson-flow-hint__loop"><strong>${formatInstruction(card.label)}</strong>
      ${card.loop.map(label => flowNode(label)).join(flowArrow)}</span>`;
  }

  function flowChart(flow) {
    const nodes = [flowNode('開始', 'terminal'), ...flow.map(flowCard), flowNode('結束', 'terminal')];
    return `<div class="lesson-flow-hint__chart">${nodes.join(flowArrow)}</div>`;
  }

  function mixedOrder(length) {
    const order = Array.from({ length }, (_, i) => i);
    for (let i = length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((id, index) => id === index)) order.push(order.shift());
    return order;
  }

  function migrateAssemblyRoute(previous, steps, secondStart, version) {
    if (!previous?.version || previous.version === version) return previous;
    let priorSteps;
    try { priorSteps = JSON.parse(previous.version); } catch { return previous; }
    if (!Array.isArray(priorSteps) || !Number.isInteger(previous.current) ||
        !priorSteps[previous.current] || !Array.isArray(priorSteps[0]?.[1]) ||
        !priorSteps[0][1].includes('#learning-guide')) return previous;
    const mapped = priorSteps.map(entry => {
      if (!Array.isArray(entry)) return -1;
      const [title, anchors, optional] = entry;
      // 活動改名，或從選做改成必做時，仍沿用同一步的進度。
      for (const same of [step => Boolean(step.optional) === optional, () => true]) {
        const replacement = steps.findIndex(step => step.replaces === title && same(step));
        if (replacement >= 0) return replacement;
        const direct = steps.findIndex(step => step.title === title && same(step));
        if (direct >= 0) return direct;
      }
      if (!Array.isArray(anchors)) return -1;
      if (anchors.some(anchor => anchor?.up === '#route-variable-spiral')) {
        return steps.findIndex(step => step.anchors?.includes('#route-spiral-prediction'));
      }
      return steps.findIndex(step => Boolean(step.optional) === optional &&
        JSON.stringify(step.anchors) === JSON.stringify(anchors));
    });
    if (mapped[0] !== 0 || mapped.at(-1) !== steps.length - 1) return previous;
    const current = mapped.slice(previous.current).find(index => index >= 0);
    if (current === undefined) return previous;
    const carry = record => Object.fromEntries(Object.entries(record || {}).flatMap(([key, value]) =>
      steps[mapped[key]]?.response ? [[mapped[key], value]] : []));
    const answers = carry(previous.answers), fills = carry(previous.fills);
    const skipped = Array.isArray(previous.skipped) ? previous.skipped.map(index => mapped[index]).filter(index => steps[index]?.optional) : [];
    return { ...previous, version, current, answers, fills, skipped, part: steps[current].parts ? previous.part : 0,
      startAt: previous.startAt > 1 && current >= secondStart ? secondStart : 1 };
  }

  function packBookPages(blocks, height) {
    const units = [];
    let keepWithNext = false;
    for (const { start, end, heading } of blocks.sort((a, b) => a.start - b.start)) {
      const unit = units.at(-1);
      if (unit && (keepWithNext || start < unit.end - .5)) unit.end = Math.max(unit.end, end);
      else units.push({ start, end });
      keepWithNext = heading;
    }
    const pages = [];
    for (const unit of units) {
      const page = pages.at(-1);
      if (page && unit.end - page.start <= height) page.end = unit.end;
      else pages.push({ ...unit });
    }
    return pages;
  }

  const BADGES = {
    firstRun: { icon: '🚀', name: '第一次跑成功', how: '讓自己排的程式通過一組測試' },
    debugger: { icon: '🔧', name: '除錯高手', how: '執行失敗後，修改到通過' },
    challenger: { icon: '💎', name: '挑戰者', how: '在挑戰模式排除用不到的積木' },
    finish: { icon: '🏁', name: '抵達終點', how: '走完本課的闖關地圖' }
  };

  const lessonKey = () => `unforte:lesson:v1:${location.pathname}`;
  // 課程總覽讀回進度或換人使用後，這一頁還留著上一位的內容：重新載入，而且不能再存回去。
  const recordStamp = () => { try { return localStorage.getItem('unforte-progress-restored'); } catch { return null; } };
  const openedWith = recordStamp();
  let replaced = false;
  const reloadIfReplaced = () => { if (replaced || recordStamp() === openedWith) return; replaced = true; location.reload(); };
  // 活動可以把做到一半的內容存在本課紀錄裡，清除本課進度時會一起刪除。
  const activityStore = {
    read(name) {
      if (demo) return undefined;
      try { return JSON.parse(localStorage.getItem(lessonKey()))?.activities?.[name]; } catch { return undefined; }
    },
    // 學生是不是已經走過這個活動所在的步驟。
    finished(anchor) {
      if (demo) return false;
      try {
        const record = JSON.parse(localStorage.getItem(lessonKey())), at = JSON.parse(record.version).findIndex(([, anchors]) => anchors?.includes(anchor));
        return at >= 0 && record.current > at;
      } catch { return false; }
    },
    write(name, value) {
      if (demo || replaced) return;
      try {
        const record = JSON.parse(localStorage.getItem(lessonKey())) || {};
        localStorage.setItem(lessonKey(), JSON.stringify({ ...record, activities: { ...record.activities, [name]: value } }));
      } catch { /* 無法儲存時，活動仍可照常進行。 */ }
    }
  };

  function mountBook(title, progress, overview) {
    const book = document.createElement('div');
    book.className = 'lesson-book';
    book.innerHTML = `
      <header class="lesson-book__top">
        <div>${overview ? `<a class="lesson-book__home" href="${escapeHtml(overview)}">課程總覽</a>` : ''}
          <strong>${escapeHtml(title)}</strong><span class="lesson-book__step" hidden></span>
          <p class="lesson-book__toast" data-book-toast role="status"></p></div>
        <details class="lesson-book__progress"><summary>闖關地圖 <span class="lesson-book__energy" data-book-energy></span></summary></details>
      </header>
      <div class="lesson-book__viewport" role="main" aria-label="教材內頁">
        <div class="lesson-book__surface"></div><div data-book-spacer aria-hidden="true"></div>
      </div>
      <button type="button" class="lesson-book__below" data-book-more-below hidden>下面還有內容 <span aria-hidden="true">↓</span></button>
      <footer class="lesson-book__footer">
        <details class="lesson-book__assistant">
          <summary><span class="lesson-book__sprite" aria-hidden="true"></span><span>小助手</span></summary>
          <div class="lesson-book__speech">
            <p data-book-help role="status"></p>
            <p data-book-directions hidden></p>
            <div data-book-hint hidden></div>
            <div class="lesson-book__help-actions">
              <button type="button" data-book-more hidden>給我一個提示</button>
              <button type="button" data-action="flow-hint" aria-haspopup="dialog" hidden>流程圖提示</button>
            </div>
            <div data-book-checklist></div>
          </div>
        </details>
        <p class="lesson-book__glance" aria-hidden="true"></p>
        <button type="button" class="lesson-book__task" data-book-task hidden></button>
        <nav aria-label="教材翻頁">
          <button type="button" data-book-flow data-action="flow-hint" aria-haspopup="dialog" aria-label="流程圖提示" hidden>流程圖</button>
          <button type="button" data-book-prev aria-label="本步上一頁" title="本步上一頁">← <span>本步上一頁</span></button>
          <span data-book-page role="status" aria-label="教材頁碼"></span>
          <button type="button" data-book-next aria-label="本步下一頁" title="本步下一頁"><span>本步下一頁</span> →</button>
        </nav>
      </footer>`;
    const content = book.querySelector('.lesson-book__surface');
    const viewport = content.parentElement;
    const spacer = book.querySelector('[data-book-spacer]');
    const menu = book.querySelector('.lesson-book__progress');
    const stepLabel = book.querySelector('.lesson-book__step');
    const assistant = book.querySelector('.lesson-book__assistant');
    const sprite = assistant.querySelector('.lesson-book__sprite');
    const help = assistant.querySelector('[data-book-help]');
    const directions = assistant.querySelector('[data-book-directions]');
    const glance = book.querySelector('.lesson-book__glance');
    const hint = assistant.querySelector('[data-book-hint]');
    let helpMessage, helpDirections, helpPrompt = '';
    const turnMessage = formatInstruction('看完這一頁，再按「本步下一頁」。');
    const more = assistant.querySelector('[data-book-more]');
    const flow = assistant.querySelector('[data-action="flow-hint"]');
    const directFlow = book.querySelector('[data-book-flow]');
    const previous = book.querySelector('[data-book-prev]');
    const next = book.querySelector('[data-book-next]');
    const below = book.querySelector('[data-book-more-below]');
    const taskButton = book.querySelector('[data-book-task]');
    const counter = book.querySelector('[data-book-page]');
    const energy = book.querySelector('[data-book-energy]');
    const toast = book.querySelector('[data-book-toast]');
    let toastTimer = 0;
    menu.append(progress);
    [...document.body.children].filter(element => !element.matches('script, link, style, footer, dialog'))
      .forEach(element => content.append(element));
    document.body.append(book);
    document.body.classList.add('lesson-book-active');
    content.querySelector('[data-lesson-main]')?.removeAttribute('role'); // 教材內頁才是主要內容，一頁只留一個。

    const indivisible = '[data-book-unit], .block-program, #learning-guide-heading, h1, h2, h3, h4, h5, p, label, button, summary, svg, img, video, iframe, canvas, pre, li:not(.block-program__c), tr';
    const panels = '.lesson-route, .learning-guide__card, .learning-guide__item, .lesson-preview, .lesson-question, .lesson-next-case, .lesson-route__response, .lesson-route__requirements, .curriculum-lab__card, .curriculum-lab__result, .adaptive-practice__card, .sim-window, article, section, details, fieldset, form, table, [class*="rounded"][class*="border"]';
    const belowHeight = 44; // 頁底「下面還有內容」那一列預留的高度。
    // 有外框或底色的方框看起來是一整塊，放得進一頁時不從中間切開。
    const isBox = style => (parseFloat(style.borderTopWidth) > 0 && parseFloat(style.borderBottomWidth) > 0) ||
      (parseFloat(style.borderTopLeftRadius) > 0 && style.backgroundColor !== 'rgba(0, 0, 0, 0)');
    let pages = [{ start: 0, end: 0 }];
    let page = 0;
    let size = 1;
    let refresher = 0;
    let snapTimer = 0;
    let revealed = 0;
    let tips = [];
    let task = null;
    let marked = null;
    let previewPending = false;
    function wave() {
      sprite.classList.remove('is-waving');
      void sprite.offsetWidth;
      sprite.classList.add('is-waving');
    }
    function show(index, position) {
      page = Math.max(0, Math.min(pages.length - 1, index));
      const { start, end } = pages[page];
      const tall = end - start > size;
      viewport.toggleAttribute('data-book-scroll', tall);
      viewport.tabIndex = tall ? 0 : -1;
      viewport.scrollTop = Math.max(start, Math.min(position ?? start, end - size));
      viewport.style.setProperty('--book-clip', `${Math.max(0, size - (end - start))}px`);
      previous.disabled = page === 0;
      next.disabled = previewPending || page === pages.length - 1;
      const more = !next.disabled;
      book.toggleAttribute('data-book-has-more', more);
      // 內容占滿整頁時不蓋住內容，只靠頁尾變色的「本步下一頁」提醒。
      below.hidden = !more || size - (end - start) < belowHeight - 2;
      next.title = previewPending ? '請先播放並看完範例' : '本步下一頁';
      const label = `${page + 1} / ${pages.length}`;
      if (counter.textContent !== label) counter.textContent = label;
      counter.toggleAttribute('data-book-overflow', tall);
      // 只有一頁時收起翻頁鈕，畫面上只留「下一步」。
      book.toggleAttribute('data-book-single', pages.length === 1);
      renderTask();
    }
    const topOf = target => target.getBoundingClientRect().top - content.getBoundingClientRect().top;
    function renderTask() {
      const target = task?.target?.isConnected && content.contains(task.target) && task.target.getClientRects().length ? task.target : null;
      const place = target ? Math.sign(pageAt(topOf(target.closest('[data-program-canvas]') || target) + 4) - page) : 0;
      const ahead = task ? place > 0 : !next.disabled;
      book.toggleAttribute('data-book-turn', ahead && !next.disabled);
      if (marked && marked !== target) marked.removeAttribute('data-now');
      marked = target;
      if (target && !target.hasAttribute('data-now')) target.setAttribute('data-now', '');
      const label = !task || ahead ? '' : place < 0 ? '← 回到現在要做的地方' : `${task.wait ? '請稍等' : task.advance ? '下一步' : '現在要做'}｜${task.label.replace(/^前往/, task.advance ? '前往' : '')}`;
      if (taskButton.textContent !== label) taskButton.textContent = label;
      taskButton.hidden = !label;
      taskButton.disabled = Boolean(task?.wait);
      taskButton.toggleAttribute('data-advance', Boolean(task?.advance) && place === 0);
      // 小助手的一句話和主要按鈕說同一件事。
      const say = book.hasAttribute('data-book-turn') ? turnMessage : task?.wait ? `${task.label}，再做下一件事。` : task?.say ? formatInstruction(task.say) : helpPrompt;
      if (glance.innerHTML !== say) glance.innerHTML = say;
      // 這一頁還有事要做，就先不催學生翻頁。
      below.hidden = below.hidden || Boolean(label) && task.target !== null;
    }
    function pageAt(top) {
      const index = pages.findIndex(({ end }) => end > top);
      return index < 0 ? pages.length - 1 : index;
    }
    function measure(keepFocus = true) {
      const oldPage = page;
      const oldCount = pages.length;
      const oldStart = pages[page].start;
      const oldTop = viewport.scrollTop;
      const wasScrollable = viewport.hasAttribute('data-book-scroll');
      size = Math.max(1, viewport.clientHeight);
      // 積木工作檯依這個高度排成一頁，不必整頁捲動。
      book.style.setProperty('--book-height', `${size}px`);
      const rect = content.getBoundingClientRect();
      const length = Math.max(1, Math.ceil(rect.height));
      const blocks = [];
      function collect(element) {
        if (!element.getClientRects().length) return;
        const style = getComputedStyle(element);
        if (style.visibility === 'hidden' || style.position === 'absolute' || style.position === 'fixed') return;
        if (element.matches('details:not([open])')) {
          const summary = element.querySelector(':scope > summary');
          if (summary && !isBox(style)) { collect(summary); return; }
        }
        const bounds = element.getBoundingClientRect();
        const children = [...element.children];
        if (element.matches(indivisible) || ((element.matches(panels) || isBox(style)) && bounds.height <= size - 12) || element.matches('details:not([open])') || !children.length) {
          if (bounds.height > 0) blocks.push({
            start: Math.max(0, bounds.top - rect.top),
            end: bounds.bottom - rect.top,
            heading: element.matches('h1, h2, h3, h4, h5')
          });
        } else {
          children.forEach(collect);
        }
      }
      [...content.children].forEach(collect);
      // 一頁放得下就用滿；要分頁時，每頁底部留一列給「下面還有內容」。
      const pack = height => packBookPages(blocks.map(block => ({ ...block })), height);
      const whole = pack(size - 8);
      const room = size - belowHeight - 8;
      if (whole.length > 1) {
        // 第一頁從最上緣開始顯示，留白也要算進高度。
        const first = blocks.reduce((top, block) => block.start < top.start ? block : top);
        if (first.end <= room) first.start = 0;
      }
      pages = previewPending ? [{ start: 0, end: length }] : (whole.length > 1 ? pack(room) : whole).map(({ start, end }, index, spreads) => ({
        start: Math.max(0, Math.ceil(spreads[index - 1]?.end ?? 0), Math.floor(start - 4)),
        end: Math.min(Math.floor(spreads[index + 1]?.start ?? length), Math.ceil(end + 4))
      }));
      if (!pages.length) pages = [{ start: 0, end: 0 }];
      if (pages[0].end <= size) pages[0].start = 0;
      spacer.style.height = `${Math.max(0, pages.at(-1).start + size - length, pages.at(-1).end - length)}px`;
      // When a page changes between scrollable and clipped, its rendered height can shift.
      // Preserve the selected page when the number of pages has not changed.
      show(pages.length === oldCount ? oldPage : pageAt(oldStart + 6), oldTop);
      if (keepFocus && !wasScrollable) reveal(document.activeElement);
    }
    function update() {
      if (refresher) return;
      refresher = requestAnimationFrame(() => { refresher = 0; measure(); });
    }
    function reveal(target) {
      // 畫布裡的積木會到處移動，翻頁時以整個畫布的位置為準。
      target = target?.closest?.('[data-program-canvas]') || target;
      if (!target || !content.contains(target)) return false;
      const rect = target.getBoundingClientRect();
      const top = rect.top - content.getBoundingClientRect().top;
      const targetPage = pageAt(top + 4);
      const currentTop = viewport.scrollTop;
      if (targetPage !== page || top < currentTop || top + Math.min(rect.height, size) > currentTop + size + 1) {
        show(targetPage, top - 5);
      }
      return true;
    }
    function turn(amount) {
      if (previewPending) return;
      measure(false);
      if (page + amount < 0 || page + amount >= pages.length) return;
      show(page + amount);
    }
    previous.addEventListener('click', () => turn(-1));
    next.addEventListener('click', () => turn(1));
    below.addEventListener('click', () => { viewport.focus({ preventScroll: true }); turn(1); });
    taskButton.addEventListener('click', () => {
      if (!task) return;
      if (taskButton.textContent.startsWith('←')) showTask(task.target);
      else task.run();
    });
    book.addEventListener('click', event => {
      if (assistant.open && !assistant.contains(event.target)) assistant.open = false;
      if (menu.open && !menu.contains(event.target)) menu.open = false;
    });
    book.addEventListener('keydown', event => {
      if (event.defaultPrevented || assistant.open || menu.open || event.target.closest('button,input,textarea,select,summary,[contenteditable]')) return;
      if (viewport.hasAttribute('data-book-scroll') && viewport.contains(event.target)) return;
      if (event.key !== 'PageDown' && event.key !== 'PageUp') return;
      event.preventDefault();
      turn(event.key === 'PageDown' ? 1 : -1);
    });
    book.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      const opened = event.target.closest('details[open]');
      if (opened !== assistant && opened !== menu) return;
      opened.open = false;
      opened.querySelector('summary').focus();
    });
    // 用鍵盤移過去時，把那一頁翻出來。用滑鼠或手指按下時不能翻：按鈕在放開前移走，這一下就按不到了。
    let pressing = false;
    content.addEventListener('pointerdown', () => { pressing = true; }, true);
    for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { pressing = false; }, true);
    content.addEventListener('focusin', event => { if (!pressing) reveal(event.target); });
    content.addEventListener('lessonbookreveal', event => {
      // A result may have been inserted below the last measured page boundary.
      measure(false);
      if (reveal(event.target)) event.preventDefault();
    });
    viewport.addEventListener('scroll', () => {
      clearTimeout(snapTimer);
      const top = viewport.scrollTop;
      const { start, end } = pages[page];
      if (top >= start - 1 && top <= Math.max(start, end - size) + 1) return;
      if (viewport.hasAttribute('data-book-scroll')) {
        show(page, top);
        return;
      }
      snapTimer = setTimeout(() => {
        const closest = pages.reduce((best, item, index) =>
          Math.abs(item.start - top) < Math.abs(pages[best].start - top) ? index : best, 0);
        show(closest);
      }, 100);
    });
    const resize = new ResizeObserver(update);
    resize.observe(content);
    resize.observe(viewport);
    document.fonts?.ready.then(update);
    content.addEventListener('toggle', update, true);
    content.addEventListener('animationend', update, true);
    assistant.addEventListener('toggle', () => { if (assistant.open) { menu.open = false; wave(); } });
    menu.addEventListener('toggle', () => { if (menu.open) assistant.open = false; });
    more.addEventListener('click', () => {
      hint.hidden = false;
      hint.innerHTML = formatInstruction(tips[revealed++ % tips.length]);
      more.textContent = tips.length > 1 ? '再多一點提示' : '再看一次提示';
      wave();
    });
    return {
      content, assistant, directFlow, reveal, update,
      setPreviewPending(pending) {
        if (previewPending === pending) return;
        previewPending = pending;
        book.toggleAttribute('data-book-preview-required', pending);
        page = 0;
        pages = [{ start: 0, end: 0 }];
        measure(false);
      },
      reset() { menu.open = false; page = 0; pages = [{ start: 0, end: 0 }]; measure(false); wave(); },
      setEnergy([earned, total]) {
        energy.textContent = `⚡ ${earned}／${total}`;
        energy.setAttribute('aria-label', `已收集 ${earned} 格能量，共 ${total} 格`);
      },
      celebrate(message) {
        clearTimeout(toastTimer);
        toast.textContent = message;
        toast.classList.add('is-shown');
        toastTimer = setTimeout(() => { toast.classList.remove('is-shown'); toast.textContent = ''; }, 3600);
      },
      setStep(label) {
        stepLabel.textContent = label;
        stepLabel.hidden = !label;
      },
      // 整個畫面只有一個主要按鈕：要做的事在後面，就先翻頁；在這一頁，就標出位置；達標了才顯示下一步。
      setTask(next) {
        task = next;
        renderTask();
      },
      setHelp(message, hints, hasFlow, instructions) {
        if (helpMessage !== message) {
          helpMessage = message;
          // 積木提示自己標好了重點，照它的標示，不另外標數字和名稱。
          const focus = document.querySelector('[data-program-next][data-focus]')?.getAttribute('data-focus');
          const plain = focus?.replace(/\[\[|\]\]/g, '');
          const prompt = plain && message.endsWith(plain) ? formatPrompt(message.slice(0, -plain.length) + focus) : formatInstruction(message);
          help.innerHTML = prompt;
          helpPrompt = prompt;
          renderTask();
        }
        if (helpDirections !== instructions) {
          helpDirections = instructions;
          directions.hidden = !instructions;
          directions.innerHTML = instructions ? formatInstruction(instructions) : '';
        }
        if (tips !== hints) {
          tips = hints;
          revealed = 0;
          hint.hidden = true;
          more.textContent = '給我一個提示';
        }
        more.hidden = !hints.length;
        flow.hidden = !hasFlow;
        directFlow.hidden = !hasFlow;
      }
    };
  }

  function start(config) {
    window.addEventListener('storage', event => { if (event.key === 'unforte-progress-restored') reloadIfReplaced(); });
    window.addEventListener('pageshow', reloadIfReplaced); // 按瀏覽器的上一頁回來時
    let showAll = demo && teacher.showAll();
    const steps = config.steps.map((step, index) => ({
      ...step, index, regions: [], parts: step.parts?.map(part => ({ ...part, regions: [] }))
    }));
    const key = lessonKey();
    const version = JSON.stringify(steps.map(({ title, anchors, optional }) => [title, anchors, Boolean(optional)]));
    function readSaved() {
      if (demo) return {};
      try {
        const value = JSON.parse(localStorage.getItem(key));
        return value && typeof value === 'object' ? value : {};
      } catch { return {}; }
    }
    function save(patch) {
      if (demo || replaced) return false;
      try {
        localStorage.setItem(key, JSON.stringify({ ...readSaved(), ...patch }));
        return true;
      } catch { return false; }
    }
    const saved = readSaved();
    const secondStart = steps.findIndex(step => step.period === 2);
    const route = config.freeAssembly ? migrateAssemblyRoute(saved.route, steps, secondStart, version) : saved.route;
    const validRoute = route?.version === version && Number.isInteger(route.current) && route.current >= 0 && route.current < steps.length;
    const savedMakeup = validRoute && secondStart > 1 && route.current < secondStart && route.startAt === 1 &&
      route.finished === false && typeof route.makeupFirst?.submitted === 'boolean';
    const resume = validRoute && (route.current > 0 || savedMakeup);
    const programs = { 'block-program': config.program, ...config.extraPrograms };
    function programFlow(step) {
      const anchor = step?.anchors?.find(value => typeof value === 'string' && value.startsWith('#') && Object.hasOwn(programs, value.slice(1)));
      return anchor ? programs[anchor.slice(1)]?.flow : undefined;
    }
    let startAt = resume && secondStart > 1 && route.startAt === secondStart && route.current >= secondStart ? secondStart : 1;
    let makeupFirst = savedMakeup ? { submitted: route.makeupFirst.submitted } : null;
    let previewReady = demo || resume || saved.previewSeen === true || !config.program;
    let entryReady = demo || (resume && startAt === 1 && route.current > 0) || !steps[0].entry?.items;
    let storageAvailable = false;
    let current = 0;
    let viewing = null;
    let currentPart = 0;
    let reviewPart = 0;
    let flowReview = null;
    let finished = false;
    let hintsShown = 0;
    let ticked = [];
    let answer = '';
    const fills = {}; // 填空題每一格的內容，和是否已檢查通過。
    // 已達標的活動，重新整理後仍算完成。
    let credit = validRoute && typeof route.credit === 'string' ? route.credit : '';
    const badges = new Set(Array.isArray(saved.badges) ? saved.badges.filter(id => BADGES[id]) : []);
    const skipped = new Set();
    const answers = {};
    const viewedStep = () => steps[viewing ?? current];
    const partIndex = () => viewing === null ? currentPart : reviewPart;
    const atEnd = () => finished && viewing === null;
    const canMakeUpFirst = () => !demo && finished && secondStart > 1 && startAt === secondStart;
    const viewedPart = () => showAll || atEnd() ? undefined : viewedStep().parts?.[partIndex()];
    const hasNextPart = () => Boolean(viewedPart() && partIndex() + 1 < viewedStep().parts.length);
    const nextPart = () => hasNextPart() ? viewedStep().parts[partIndex() + 1] : null;
    const previousPartButton = '<button type="button" data-action="previous-part">回看前一小步</button>';
    let flowDialog;
    let proofDialog;
    const proofs = window.LessonProofs;

    function availableProofs() {
      if (demo || !config.lesson || !proofs || secondStart < 2) return [];
      const records = [];
      const completedFirst = startAt === 1 && current >= secondStart;
      if (completedFirst) records.push('first');
      if (finished || makeupFirst) records.push('second');
      if (completedFirst && finished) records.push('course');
      return records;
    }

    function renderProofActions() {
      if (demo || !config.lesson || !proofs || flowReview) return '';
      const buttons = availableProofs().map(kind => `<button type="button" data-action="open-proof" data-proof="${kind}" aria-haspopup="dialog">${proofs.headings[kind]}</button>`);
      buttons.push('<button type="button" data-action="combine-proofs" aria-haspopup="dialog">合併兩節完成證明</button>');
      return `<div class="lesson-route__actions lesson-route__proofs">${buttons.join('')}</div>`;
    }

    function openProof(kind = 'merge') {
      if (demo || !proofs || !config.lesson || (kind !== 'merge' && !availableProofs().includes(kind))) return;
      if (!proofDialog) {
        proofDialog = document.createElement('dialog');
        proofDialog.className = 'lesson-proof-dialog';
        proofDialog.setAttribute('aria-labelledby', 'lesson-proof-title');
        document.body.append(proofDialog);
      }
      if (proofDialog.open) return;
      const merging = kind === 'merge';
      const lesson = config.lesson;
      let title = lesson.title;
      let record;
      proofDialog.innerHTML = `
        <form method="dialog" class="lesson-proof-dialog__header">
          <h2 id="lesson-proof-title">${merging ? '合併兩節完成證明' : proofs.headings[kind]}</h2>
          <button type="submit" autofocus>關閉</button>
        </form>
        ${merging ? `
          <p>選擇同一課的兩張原始證明 PNG。第一節和第二節各一張，班級、座號和姓名須一致。</p>
          <label>第一份證明<input type="file" data-proof-file accept="image/png,.png"></label>
          <label>第二份證明<input type="file" data-proof-file accept="image/png,.png"></label>` : `
          <div class="lesson-proof-dialog__record"><strong>${escapeHtml(title)}</strong><span>${proofs.periods[kind]}</span></div>
          <fieldset class="lesson-proof-dialog__identity" aria-label="學生資料">
            <label>班級<input type="text" data-proof-class maxlength="16" autocomplete="off" placeholder="例如 801" required></label>
            <label>座號<input type="text" data-proof-seat maxlength="4" autocomplete="off" inputmode="numeric" placeholder="例如 05" required></label>
            <label>姓名<input type="text" data-proof-name maxlength="32" autocomplete="off" required></label>
          </fieldset>
          ${kind === 'course' ? '' : '<p>兩節證明請填相同資料。保留下載的原始 PNG，才能在其他裝置合併。</p>'}`}
        <p data-proof-status role="status" class="lesson-proof-dialog__status"></p>
        <div class="lesson-proof-dialog__actions">
          ${merging ? '<button type="button" data-proof-check>核對證明</button>' : ''}
          <button type="button" class="lesson-proof-dialog__download" data-proof-download ${merging ? 'disabled' : ''}>${merging ? '下載整課完成證書' : '下載 PNG'}</button>
        </div>
        <p class="lesson-proof-dialog__note">由瀏覽器開立的課程學習紀錄，供教師核對。</p>`;
      const status = proofDialog.querySelector('[data-proof-status]');
      const download = proofDialog.querySelector('[data-proof-download]');
      const classField = proofDialog.querySelector('[data-proof-class]');
      const seatField = proofDialog.querySelector('[data-proof-seat]');
      const nameField = proofDialog.querySelector('[data-proof-name]');
      // 班級、座號、姓名填過一次就先帶出來；進度檔也用同一份。
      if (!merging) {
        try {
          const saved = JSON.parse(localStorage.getItem('unforte-student-v1')) || {};
          for (const [field, key] of [[classField, 'className'], [seatField, 'seat'], [nameField, 'name']]) if (typeof saved[key] === 'string') field.value = saved[key];
        } catch { /* 讀不到就請學生自己填。 */ }
      }
      if (merging) {
        const fields = [...proofDialog.querySelectorAll('[data-proof-file]')];
        const check = proofDialog.querySelector('[data-proof-check]');
        for (const field of fields) field.addEventListener('change', () => {
          record = undefined;
          download.disabled = true;
          status.textContent = '';
        });
        check.addEventListener('click', async () => {
          record = undefined;
          download.disabled = check.disabled = true;
          fields.forEach(field => { field.disabled = true; });
          try {
            record = await proofs.combineFiles(fields.flatMap(field => Array.from(field.files)));
            title = window.LessonAssessments?.[record.lesson]?.title || record.lesson;
            status.textContent = `核對完成｜${title}｜${proofs.describeLearner(record)}。`;
            download.disabled = false;
          } catch (error) {
            status.textContent = error.message;
          } finally {
            check.disabled = false;
            fields.forEach(field => { field.disabled = false; });
          }
        });
      }
      download.addEventListener('click', async () => {
        if (merging && !record) return;
        // 填的姓名和這份紀錄登記的不同：先問清楚，不把別人的進度開成自己的證明。
        const learner = { className: classField?.value, seat: seatField?.value, name: nameField?.value };
        const warning = merging ? '' : window.ProgressFile?.identityWarning(learner);
        if (warning) { status.textContent = warning; return; }
        download.disabled = true;
        try {
          const output = merging ? record : proofs.createRecord(lesson.id, kind, {
            className: classField.value, seatNumber: seatField.value, name: nameField.value
          });
          await proofs.download(output, title);
          if (!merging && !replaced) window.ProgressFile?.register(learner);
          status.textContent = '已產生 PNG。請保留下載的原始檔案。';
        } catch (error) {
          status.textContent = error.message;
          if (!merging) [classField, seatField, nameField].find(field => !field.value.trim())?.focus();
        } finally {
          download.disabled = merging && !record;
        }
      });
      proofDialog.showModal();
    }

    function showFlowHint(content) {
      if (!flowDialog) {
        flowDialog = document.createElement('dialog');
        flowDialog.className = 'lesson-flow-hint';
        flowDialog.setAttribute('aria-labelledby', 'lesson-flow-hint-title');
        flowDialog.setAttribute('aria-describedby', 'lesson-flow-hint-content lesson-flow-hint-note');
        flowDialog.innerHTML = `
          <form method="dialog" class="lesson-flow-hint__header">
            <h2 id="lesson-flow-hint-title">流程圖提示</h2>
            <button type="submit" autofocus>關閉</button>
          </form>
          <div id="lesson-flow-hint-content" data-flow-hint-content></div>
          <p id="lesson-flow-hint-note">慢慢看，看懂了再按「關閉」。看提示不會扣能量，也可以再打開。</p>`;
        document.body.append(flowDialog);
      }
      if (flowDialog.open) return;
      flowDialog.querySelector('[data-flow-hint-content]').innerHTML = content;
      flowDialog.showModal();
      flowDialog.scrollTop = 0;
    }

    function reviewActions() {
      const part = viewedPart();
      const reviewingCompletedSecond = makeupFirst && viewing >= secondStart;
      const followingPart = viewing < current || reviewingCompletedSecond || partIndex() < currentPart ? nextPart() : null;
      const available = steps.slice(viewing + 1, reviewingCompletedSecond ? steps.length : current + 1)
        .filter(step => !skipped.has(step.index));
      const next = available[0];
      const program = available.find(isProgram);
      const resumeLabel = finished ? '回到終點' : '回到目前步驟';
      const stepLabel = step => step.index === current && !finished
        ? step.resumeLabel || `繼續：${step.title}`
        : step.reviewLabel || (isProgram(step) ? '重做積木實作' : `回看：${step.title}`);
      const primary = followingPart
        ? { action: 'next-part', label: part.reviewNextLabel || (isProgram(followingPart) ? '重做積木實作' : `回看：${followingPart.title}`) }
        : next ? { action: 'review-next', label: stepLabel(next) } : { action: 'resume', label: resumeLabel };
      const canShortcut = program && (followingPart ? !isProgram(followingPart) : program !== next);
      return { primary, next, program, shortcut: canShortcut ? stepLabel(program) : '' };
    }

    function energyCount() {
      const reached = finished ? steps.length : current;
      const earned = steps.filter(({ index }) => index > 0 && !skipped.has(index) &&
        ((index >= startAt && index < reached) || (makeupFirst && index >= secondStart))).length;
      return [earned, steps.length - 1];
    }
    const creditKey = () => `${current}.${hasNextPart() && !steps[current].optional ? currentPart : 'end'}`;

    function awardBadges() {
      if (demo) return;
      const earned = {
        firstRun: document.querySelector('.block-program[data-program-successful-runs]:not([data-program-successful-runs="0"])'),
        debugger: document.querySelector('.block-program[data-program-recovered]'),
        challenger: document.querySelector('.block-program[data-program-challenge-passed]'),
        finish: finished
      };
      const fresh = Object.keys(BADGES).filter(id => earned[id] && !badges.has(id));
      if (!fresh.length) return;
      fresh.forEach(id => badges.add(id));
      save({ badges: [...badges] });
      book?.celebrate(`獲得徽章：${fresh.map(id => `${BADGES[id].icon} ${BADGES[id].name}`).join('、')}`);
      renderProgress();
    }

    function saveRoute() {
      const part = steps[current].parts?.[currentPart]?.resume ? currentPart : undefined;
      storageAvailable = save({ energy: energyCount(), route: {
        version, current, part, startAt, finished, ...(credit ? { credit } : {}), skipped: [...skipped], answers, fills, submitted: Boolean(ticked[0]),
        ...(makeupFirst ? { makeupFirst } : {})
      } });
    }

    let teacherRegions = []; // 只有教師示範的「全部展開」才看得到，學生路線不使用。
    function resolve() {
      const anchorsByStep = steps.map(step => (step.anchors || []).map(locator => ({ locator, node: findAnchor(locator) })));
      const extras = (config.teacherOnly || []).map(locator => ({ locator, node: findAnchor(locator) })).filter(item => item.node);
      const stepNodes = anchorsByStep.flat().map(item => item.node).filter(Boolean);
      teacherRegions = extras.map(({ node, locator }) => regionFor(node, locator, [...stepNodes, ...extras.map(item => item.node)]));
      steps.forEach((step, index) => {
        const foreign = [...anchorsByStep.flatMap((list, other) => other === index ? [] : list.map(item => item.node)), ...extras.map(item => item.node)].filter(Boolean);
        const anchors = anchorsByStep[index];
        step.missing = anchors.some(item => !item.node);
        const resolveRegions = (items, excluded = foreign) => items.filter(item => item.node)
          .map(item => regionFor(item.node, item.locator, excluded));
        if (step.parts) {
          let start = 0;
          step.parts.forEach(part => {
            const end = part.anchors ? start : start + (part.anchorCount || 1);
            const items = part.anchors?.map(locator => ({ locator, node: findAnchor(locator) })) || anchors.slice(start, end);
            const otherParts = [...anchors.slice(0, start), ...anchors.slice(end)].map(item => item.node).filter(Boolean);
            part.regions = resolveRegions(items, [...foreign, ...otherParts]);
            if (items.some(item => !item.node)) step.missing = true;
            start = end;
          });
        }
        step.regions = step.parts ? step.parts.flatMap(part => part.regions) : resolveRegions(anchors);
      });
    }

    const viewedRegions = () => flowReview ? [] : viewedPart()?.regions || viewedStep().regions;
    let hiddenBranches = new Set();

    function apply() {
      const visible = showAll ? steps.flatMap(step => step.regions) : atEnd() ? [] : viewedRegions();
      const opening = showAll || (!flowReview && !atEnd() && viewedStep().index === 0);
      preview?.setVisible(opening);
      guideHeading?.toggleAttribute('data-route-locked', !opening);
      if (!opening && conceptVideo?.open) conceptVideo.open = false;
      steps.forEach(step => step.regions.forEach(region => {
        region.toggleAttribute('data-route-locked', !visible.some(active => region.contains(active)));
      }));
      teacherRegions.forEach(region => region.toggleAttribute('data-route-locked', !showAll));
      main.toggleAttribute('data-route-locked', !demo && !visible.some(region => main.contains(region)));
      const branches = new Set();
      function collectBranches(container, active) {
        if (active.includes(container)) return;
        for (const child of container.children) {
          const inside = active.filter(region => child.contains(region));
          if (inside.length) collectBranches(child, inside);
          else branches.add(child);
        }
      }
      const inMain = visible.filter(region => main.contains(region));
      if (!demo && inMain.length) collectBranches(main, inMain);
      for (const branch of hiddenBranches) if (!branches.has(branch)) branch.removeAttribute('data-route-outside-task');
      for (const branch of branches) branch.setAttribute('data-route-outside-task', '');
      hiddenBranches = branches;
      steps.filter(step => step.optional).forEach(step => {
        for (const locator of step.anchors || []) {
          const anchor = findAnchor(locator);
          if (!anchor) continue;
          const heading = anchor.matches('h2,h3,h4,h5') ? anchor : anchor.querySelector('h2,h3,h4,h5');
          if (!heading || heading.querySelector('.lesson-route__activity-tag')) continue;
          const badge = document.createElement('span');
          badge.className = 'lesson-route__activity-tag lesson-route__tag';
          badge.textContent = '選做';
          heading.prepend(badge);
        }
      });
    }

    // Some pages re-render parts of themselves; keep the locks on the fresh nodes.
    let pending = 0;
    new MutationObserver(() => {
      if (pending) return;
      pending = setTimeout(() => {
        pending = 0;
        if (steps.some(step => step.regions.some(region => !region.isConnected) || step.missing) || !panel.isConnected || !completion.isConnected) {
          resolve();
          placeControls();
        }
        apply();
        updateCompletion();
        updateTaskAction();
        awardBadges();
        book?.update();
      }, 300);
    }).observe(document.body, { childList: true, subtree: true, attributeFilter: [
      'data-lesson-activity', 'data-lesson-count', 'data-lesson-challenge', 'data-lesson-cases',
      'data-program-passed', 'data-program-handed', 'data-program-trial', 'data-program-two-runs', 'data-program-three-runs', 'data-program-successful-runs', 'data-program-recovered', 'data-program-challenge-passed',
      'data-task-state', 'data-program-guide', 'data-program-playing', 'data-demo-playing', 'data-need-case'
    ] });

    const panel = document.createElement('section');
    panel.className = 'lesson-route';
    panel.setAttribute('aria-label', '學習路線');
    const completion = document.createElement('section');
    completion.className = 'lesson-route lesson-route--completion';
    completion.setAttribute('aria-label', '完成這一步');
    const main = document.querySelector('[data-lesson-main]');
    main.classList.add('lesson-activity');
    if (window.BlockProgram) {
      for (const [id, task] of Object.entries(programs)) {
        if (!task) continue;
        const simulator = document.createElement('section');
        simulator.id = id;
        simulator.className = 'block-program';
        main.after(simulator);
        const draftKey = id === 'block-program' ? 'program' : id;
        window.BlockProgram.mount(simulator, task, {
          freeAssembly: config.freeAssembly,
          ...(!demo ? { draft: saved[draftKey], onSave: program => save({ [draftKey]: program }) } : {})
        });
      }
    }
    main.after(panel, completion);
    const startButton = document.querySelector('[data-lesson-start]');
    const secondButton = document.querySelector('[data-lesson-second]');
    const status = document.querySelector('.learning-guide__status');
    const guide = document.querySelector('#learning-guide');
    const guideHeading = document.getElementById('learning-guide-heading');
    const missionCard = guideHeading?.querySelector('.learning-guide__card');
    const conceptVideo = missionCard?.querySelector('.learning-guide__video');
    const preview = missionCard && window.LessonPreview?.mount(window.LearningGuide?.page, missionCard, {
      required: !previewReady,
      onComplete() {
        previewReady = true;
        save({ previewSeen: true });
        updateStartControls();
      }
    });
    if (conceptVideo) missionCard.append(conceptVideo);
    const progress = document.createElement('nav');
    progress.className = 'lesson-route lesson-route--progress';
    progress.setAttribute('aria-label', '本課進度');
    (guideHeading || guide || main).before(progress);
    const book = !demo && config.lesson && typeof ResizeObserver === 'function'
      ? mountBook(config.lesson.title, progress, window.LearningGuide?.overview) : null;
    const noHints = [];
    const activeProgram = () => viewedRegions().find(region => region.classList.contains('block-program'));

    const usable = target => Boolean(target?.getClientRects().length) && !target.matches(':disabled');
    // 元件還沒畫出來時回傳 null，等畫好再更新。
    const press = (target, label = target?.textContent.trim(), advance = false) => target ? { label, target, advance, run: () => { target.click(); updateTaskAction(); } } : null;
    const goTo = (target, label) => target ? { label, target, run: () => showTask(target) } : null;
    const isBlank = field => field.type === 'radio' || field.type === 'checkbox'
      ? ![...(field.name ? field.closest('form, fieldset, section, div[id]') || document : document).querySelectorAll(`input[name="${field.name}"]`)].some(item => item.checked)
      : !field.value.trim();

    // 依序找出學生現在該操作的那一個元件。每個畫面都要找得到，順序也只有一種。
    function nextTask() {
      const step = viewedStep();
      const part = viewedPart();
      if (flowReview) {
        const target = panel.querySelector('[data-action="review-flow-start"], [data-action="review-flow-check"]:not(:disabled)');
        if (target) return press(target, undefined, target.dataset.action === 'review-flow-start');
        const card = panel.querySelector('.lesson-flow-review__cards button');
        return card && goTo(card, '依順序點選步驟');
      }
      if (atEnd()) {
        // 前往下一課只有頁尾這一個按鈕；證明和證書留在頁面上。
        const following = panel.querySelector('a[data-course-direction="next"][hidden]');
        if (following) return { label: following.textContent.trim(), advance: true, run: () => following.click(), target: null };
        const target = panel.querySelector('.lesson-route__primary') || [...panel.querySelectorAll('[data-proof]')].at(-1);
        return target && press(target, undefined, true);
      }
      if (viewing !== null) {
        // 回看時隨時都能回到現在的進度，不用先翻到最後一頁。
        const target = completion.querySelector('.lesson-route__primary');
        return target && { ...press(target, undefined, true), target: null };
      }
      const done = completion.querySelector('[data-action="done"]:not(:disabled)');
      if (!completion.hidden && done) return { label: done.textContent.trim(), advance: true, run: () => done.click() };
      if (step.index === 0) {
        if (!previewReady) {
          const target = missionCard?.querySelector('[data-preview-play]');
          if (target?.closest('.is-playing')) return { label: '看完範例', wait: true };
          return usable(target) ? press(target) : null;
        }
        if (finished || !startButton) return null;
        if (startButton.disabled) {
          const warmup = guide?.querySelector('.lesson-route__entry');
          return warmup ? goTo(warmup, '先做暖身') : null;
        }
        return { ...press(startButton, makeupFirst ? '補做第一節' : '開始第一節', true), run: () => startButton.click() };
      }
      const simulator = activeProgram();
      if (simulator?.hasAttribute('data-program-playing')) return { label: '看舞台演完', wait: true };
      const programAction = programActions[simulator?.dataset.programGuide];
      const options = part?.taskActions || step.taskActions || [];
      for (const action of [...options, ...(programAction ? [{ ...programAction, root: simulator }] : [])]) {
        if (action.when && !document.querySelector(action.when)) continue;
        // 活動自己知道下一步要做什麼（例如進階挑戰）：直接問它。
        if (action.next) {
          const item = action.next();
          if (!item || !usable(item.target)) continue;
          return { ...(item.press ? press(item.target) : goTo(item.target, item.label)), say: item.say };
        }
        if (action.wait) return { label: action.label, wait: true };
        if (action.fields) {
          const fields = [...book.content.querySelectorAll(action.fields)].filter(usable);
          const check = book.content.querySelector(action.target);
          if (!fields.length || !usable(check)) continue;
          const choosing = fields[0].matches('select, [type="radio"]');
          const group = field => field.type === 'radio' ? field.closest('fieldset, [role="radiogroup"]') || field.closest('label')?.parentElement || field : field;
          const blank = fields.find(isBlank);
          if (blank) tried.delete(check); // 換了新題，上一題的作答不算「剛剛試過」。
          if (blank) return goTo(group(blank), action.label || (choosing ? '選擇答案' : '填寫答案'));
          // 同樣的答案剛按過檢查還沒通過，下一件事是修改，不是再按一次。
          const values = JSON.stringify(fields.map(field => field.type === 'radio' ? field.checked : field.value));
          if (tried.get(check) === values) return goTo(group(fields[0]), action.retry || (choosing ? '改選答案' : '修改答案'));
          return press(check);
        }
        const target = (action.root || book.content).querySelector(action.target);
        if (!usable(target)) continue;
        const label = action.label || target.getAttribute('data-program-guide') || target.textContent.trim();
        if (!label) continue;
        if (!action.activate) return goTo(target, label);
        return { ...press(target, label), say: action.say, run() { target.click(); updateTaskAction(); if (action.focus) showTask(action.focus); } };
      }
      const checkpoint = (part?.activity || step.activity)?.selector;
      if (step.response && !completion.hidden && (!checkpoint || credit === creditKey() || document.querySelector(checkpoint))) return nextAnswer();
      return null;
    }

    // 作答的順序：填空 → 檢查 → 把說明排完整 → 檢查說明 → 複製 → 繳交確認。
    function nextAnswer() {
      const find = selector => { const target = completion.querySelector(selector); return usable(target) ? target : null; };
      if (steps[current].fill && !fillPassed()) {
        const blanks = [...completion.querySelectorAll('[data-fill]')];
        const at = blanks.findIndex(field => !field.value.trim() || field.hasAttribute('aria-invalid'));
        return at >= 0 ? goTo(blanks[at], `${blanks[at].hasAttribute('aria-invalid') ? '修改' : '填寫'}第 ${at + 1} 格`) : press(find('[data-action="check-fill"]'));
      }
      if (!reviewed()) {
        const check = find('[data-action="explain-check"]'), cards = [...completion.querySelectorAll('[data-explain-card]')];
        if (check) return press(check);
        const placed = cards.filter(card => card.getAttribute('aria-pressed') === 'true');
        return placed.length === 3 ? goTo(completion.querySelector('[data-explain-slot]'), '換掉句子')
          : goTo(cards.find(card => usable(card) && !placed.includes(card)), `選第 ${placed.length + 1} 句`);
      }
      const copy = find('[data-action="copy-fill"]'), submission = find('[data-check]:not(:checked)');
      if (submission && copy && !copiedAnswer) return press(copy);
      if (submission) return goTo(submission, '繳交後勾選確認');
      const response = find('[data-response]');
      return response && goTo(response, '填寫回答');
    }
    let copiedAnswer = false;
    const tried = new Map();

    // 重來、換題、比對這類按鈕，沒輪到以前先鎖住；輪到它，或這一步通過後才開放自由試。
    const laterControls = '[data-program-compare], .adaptive-practice__next, .adaptive-practice__levels button, #spiral-new-case, #mandala-new-case, #poly-new-case, '
      + '[onclick^="setNumericExercise"], [onclick^="choosePracticeSong"], #sim-data-apply, #sim-data-new, #sim-data-demo, #btn-create-data, #btn-draw, .list-goal__again button';
    function updateTaskAction() {
      if (!book) return;
      const task = nextTask();
      const open = !task || task.advance || viewing !== null || atEnd();
      for (const control of book.content.querySelectorAll(laterControls)) {
        const later = !open && control !== task.target;
        if (control.inert !== later) control.inert = later;
        control.toggleAttribute('data-later', later);
      }
      book.setTask(task);
    }
    book?.content.addEventListener('click', event => {
      const check = event.target.closest('button');
      if (!check) return;
      const action = (viewedPart()?.taskActions || viewedStep().taskActions || []).find(item => item.fields && check.matches(item.target) && (!item.when || document.querySelector(item.when)));
      if (action) tried.set(check, JSON.stringify([...book.content.querySelectorAll(action.fields)].filter(usable).map(field => field.type === 'radio' ? field.checked : field.value)));
    }, true);
    // 選了答案、填了空格，要做的事就換成下一個。
    for (const type of ['input', 'change', 'click']) book?.content.addEventListener(type, () => setTimeout(updateTaskAction));

    // 填空題要按「檢查答案」通過；沒有填空設定的題目才看文字。
    // 離堂題填完空格，還要把原因排成一段說明。
    const reviewPage = () => window.ExplainTask?.has(steps[current].explain) ? steps[current].explain : ''; // review 是回看時要做的動作，不能同名
    const reviewed = () => !reviewPage() || window.ExplainTask.settled(fills[current]?.review);
    const fillPassed = () => Boolean(fills[current]?.passed);
    const responded = () => steps[current].fill ? fillPassed() && reviewed()
      : new Set(answer.toLowerCase().match(/[\p{L}\p{N}]/gu)).size >= 4;
    const blanksOf = fill => fill.parts.filter(part => typeof part === 'object');
    function fillMarkup(fill, { values = {}, passed } = {}) {
      let count = 0;
      const line = fill.parts.map(part => {
        if (typeof part === 'string') return `<span>${escapeHtml(part)}</span>`;
        count += 1;
        const value = values[part.id] ?? '';
        const shared = `data-fill="${part.id}" aria-label="第 ${count} 格，${escapeHtml(part.label)}"`;
        return part.number ? `<input type="text" inputmode="decimal" autocomplete="off" maxlength="6" ${shared} value="${escapeHtml(value)}">`
          : `<select ${shared}><option value="">請選擇</option>${part.options.map(option => `<option${option === value ? ' selected' : ''}>${escapeHtml(option)}</option>`).join('')}</select>`;
      }).join('');
      return `${fill.lead ? `<p class="lesson-fill__lead">${escapeHtml(fill.lead)}</p>` : ''}
        <p class="lesson-fill">${line}</p>
        <div class="lesson-fill__actions">
          <button type="button" data-action="check-fill">檢查答案</button>
        </div>
        <p class="lesson-fill__feedback" data-fill-feedback role="status" ${passed ? 'data-ready' : ''}>${passed ? '答對了。' : '每一格都填好，再按「檢查答案」。'}</p>`;
    }
    const fillSentence = () => steps[current].fill.parts.map(part => typeof part === 'string' ? part : fills[current]?.values?.[part.id] ?? '').join('');
    // 複製與回看用的完整答案：填好的句子，加上學生自己的說明。
    function recordFill() {
      const review = fills[current]?.review;
      answer = fillPassed() ? [fillSentence(), reviewPage() && window.ExplainTask.settled(review) ? window.ExplainTask.describe(reviewPage(), window.ExplainTask.restore(review)) : ''].filter(Boolean).join('\n') : '';
      if (answer) answers[current] = answer; else delete answers[current];
    }
    function syncSubmission() {
      const box = completion.querySelector('[data-check]');
      if (!box) return;
      const ready = responded();
      box.disabled = !ready && !demo;
      if (!ready) { box.checked = false; ticked[0] = false; }
      const copy = completion.querySelector('[data-action="copy-fill"]');
      if (copy) copy.disabled = !ready;
    }
    function mountReview() {
      const root = completion.querySelector('[data-lesson-explain]');
      if (!root) return;
      const index = current;
      window.ExplainTask.mount(root, {
        key: reviewPage(), state: window.ExplainTask.restore(fills[index]?.review),
        change(review) {
          // 檢查完成時，學生可能已經換到別的步驟。
          if (current !== index || !root.isConnected) return;
          fills[index] = { ...fills[index], review };
          recordFill();
          syncSubmission();
          saveRoute();
          updateCompletion();
        }
      });
    }
    const fieldValue = field => field.value.trim().replace(/[０-９．]/g, mark => String.fromCharCode(mark.charCodeAt(0) - 65248));
    const readFills = () => Object.fromEntries([...completion.querySelectorAll('[data-fill]')].map(field => [field.dataset.fill, fieldValue(field)]));
    function checkFill() {
      const { fill } = steps[current];
      const values = readFills(), blanks = blanksOf(fill), typed = {};
      let problem;
      blanks.forEach((blank, index) => {
        const value = values[blank.id];
        typed[blank.id] = blank.number ? Number(value) : value;
        if (problem) return;
        if (!value) problem = { at: blank.id, say: `第 ${index + 1} 格還沒填。` };
        else if (blank.number && !(typed[blank.id] >= blank.min && typed[blank.id] <= blank.max)) problem = { at: blank.id, say: `第 ${index + 1} 格請填 ${blank.min} 到 ${blank.max} 的數字。` };
      });
      if (!problem) {
        problem = fill.check(typed) || undefined;
        if (problem) problem = { ...problem, say: `第 ${blanks.findIndex(blank => blank.id === problem.at) + 1} 格再想想：${problem.say}` };
      }
      const passed = !problem;
      fills[current] = { ...fills[current], values, passed };
      recordFill();
      showFill(passed, passed ? '答對了。' : problem.say, problem?.at);
      if (problem) completion.querySelector(`[data-fill="${problem.at}"]`)?.focus();
      saveRoute();
      updateCompletion();
    }
    function showFill(passed, message, wrong) {
      completion.querySelectorAll('[data-fill]').forEach(field => field.toggleAttribute('aria-invalid', field.dataset.fill === wrong));
      const feedback = completion.querySelector('[data-fill-feedback]');
      feedback.textContent = message;
      feedback.toggleAttribute('data-ready', passed);
      const review = completion.querySelector('[data-lesson-explain]');
      if (review) review.hidden = !passed;
      syncSubmission();
    }
    function editFill() {
      fills[current] = { ...fills[current], values: readFills(), passed: false };
      recordFill();
      showFill(false, '每一格都填好，再按「檢查答案」。');
      saveRoute();
      updateCompletion();
    }

    function updateAssistant() {
      if (!book) return;
      const step = viewedStep();
      const part = viewedPart();
      const opening = viewedStep().index === 0 && !flowReview;
      const message = flowReview ? flowReview.feedback || '依照程式執行的順序排列流程圖。' : atEnd()
        ? '本節已完成。你可以下載完成證明，或回看已做過的步驟。' : opening
          ? status?.textContent || (entryReady ? `按「開始第一節」就出發。${secondStart > 1 && !makeupFirst && !finished ? '要上第二節，請翻到本步下一頁。' : ''}` : '先完成登記與找項次的暖身。')
          : completion.querySelector('.lesson-route__msg')?.textContent || part?.reviewTodo || part?.todo || step.todo || '';
      book.setHelp(message, !flowReview && !atEnd() && viewing === null ? part?.hints || step.hints || noHints : noHints,
        !flowReview && !atEnd() && Boolean(part?.flowHint || programFlow(part || step)),
        panel.hasAttribute('data-book-directions-only') ? part?.todo || step.todo : '');
    }

    const completionSlot = () => {
      const part = viewedPart();
      const early = part?.earlyCompletion;
      const anchor = early && viewing === null && !document.querySelector(early.until)
        ? early.anchor : part?.completionAnchor;
      return anchor ? findAnchor(anchor) : null;
    };

    function placeControls() {
      if (flowReview) {
        if (book) {
          if (book.content.firstElementChild !== panel) book.content.prepend(panel);
        } else if (progress.nextElementSibling !== panel) progress.after(panel);
        return;
      }
      const unique = [...new Set(viewedRegions().map(region => main.contains(region) ? main : region))];
      const regions = unique.filter(region => !unique.some(other => other !== region && other.contains(region)))
        .sort((a, b) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1);
      if (!atEnd() && regions.length) {
        // Keep the route controls at the same width as the activity's outer container.
        if (regions[0].previousElementSibling !== panel) regions[0].before(panel);
        const step = viewedStep();
        const checklistOnly = book && viewing === null && !step.optional &&
          (hasNextPart() || (!step.response && !step.submission));
        const slot = checklistOnly ? book.assistant.querySelector('[data-book-checklist]') : completionSlot();
        const last = regions.at(-1);
        if (slot) {
          if (completion.parentElement !== slot) slot.append(completion);
        } else if (last.nextElementSibling !== completion) last.after(completion);
      } else {
        const practice = document.querySelector('#adaptive-practice');
        const anchor = practice || main;
        if (anchor.nextElementSibling !== panel) anchor.after(panel);
        if (panel.nextElementSibling !== completion) panel.after(completion);
      }
    }

    function reveal(target, block = 'nearest') {
      if (!target) return;
      target.focus({ preventScroll: true });
      if (book?.reveal(target)) return;
      const { top, bottom } = target.getBoundingClientRect();
      if (top < 0 || bottom > window.innerHeight - (block === 'start' ? 120 : 0)) {
        target.scrollIntoView({ behavior: 'instant', block });
      }
    }

    function updateStartControls() {
      if (!startButton) return;
      startButton.disabled = !previewReady || (current === 0 && !entryReady);
      book?.setPreviewPending(!previewReady);
      if (secondButton) {
        const secondLocked = current > 0 || secondStart < 2 || Boolean(makeupFirst);
        secondButton.toggleAttribute('data-route-locked', secondLocked);
        secondButton.disabled = !previewReady || secondLocked;
      }
      const question = guide?.querySelector('.lesson-route__entry');
      if (question) question.disabled = !previewReady || entryReady || current > 0;
      const opening = guide?.querySelector('[data-opening-criteria]');
      if (opening) {
        const items = [{ label: '看完「先看程式怎麼做」', done: previewReady }];
        if (steps[0].entry?.items) items.push({ label: '開始第一節前，完成登記與找項次的暖身', done: entryReady });
        items.push({ label: '按「開始第一節」或「開始第二節」', done: current > 0 });
        showCriteria(opening, items);
      }
      if (status && current === 0) status.textContent = previewReady ? '' : preview
        ? '請按「播放範例」，看完各段才能翻頁與開始上課。'
        : '示範未能載入。請重新整理頁面。';
      updateAssistant();
      updateTaskAction();
    }

    function beginLesson(index, button) {
      if (button.disabled || !previewReady || flowReview) return;
      if (current > 0 || finished) { showStep(); return; }
      const first = steps[index];
      if (!first.optional && first.missing && !first.regions.length) {
        if (status) status.textContent = '活動未能載入。請確認網路後重新整理。';
        updateAssistant();
        return;
      }
      if (status) status.textContent = '';
      const flow = !demo && index === secondStart ? programFlow(first.parts?.[0] || first) : undefined;
      if (flow?.length > 1) {
        flowReview = { flow, order: mixedOrder(flow.length), selected: [], feedback: '', passed: false };
        updateView();
        focusStep();
        return;
      }
      guide.querySelector('.lesson-route__entry')?.setAttribute('disabled', '');
      startAt = index;
      enter(index);
    }

    function beginMakeup() {
      if (!canMakeUpFirst()) return;
      makeupFirst = { submitted: Boolean(ticked[0]) };
      startAt = 1;
      finished = false;
      enter(entryReady ? 1 : 0);
    }

    if (startButton) {
      const entry = steps[0].entry;
      if (entry?.items && !demo) {
        const question = document.createElement('fieldset');
        question.className = 'lesson-route__checks lesson-route__entry';
        const latest = entry.items.at(-1);
        const targetPosition = entry.correct + 1;
        question.innerHTML = `<legend class="lesson-question" data-question-label="題目">同一筆資料，<mark class="quiz-keyword">變數和清單</mark>怎麼記？</legend>
          <div class="lesson-route__entry-variable">
            <span>變數「最後登記」</span><strong data-entry-value>${escapeHtml(entry.items.at(-2))}</strong>
          </div>
          <p><strong>清單「登記紀錄」</strong></p>
          <ol class="lesson-route__entry-list" role="list">${entry.items.map((item, i) =>
            `<li${i === entry.items.length - 1 ? ' hidden' : ''}>
              <button type="button" data-entry-position="${i}" disabled>${escapeHtml(item)}</button>
            </li>`).join('')}</ol>
          <p class="lesson-question lesson-question--compact" data-question-label="找一找" data-entry-prompt><mark class="quiz-keyword">登記一筆新資料</mark>，觀察原來的清單。</p>
          <button class="lesson-route__entry-add" type="button" data-entry-add>登記：${escapeHtml(latest)}</button>`;
        const append = question.querySelector('[data-entry-add]');
        const choices = [...question.querySelectorAll('[data-entry-position]')];
        const applyRegistration = () => {
          question.querySelector('[data-entry-value]').textContent = latest;
          choices.at(-1).parentElement.hidden = false;
          choices.forEach(choice => { choice.disabled = false; });
          question.querySelector('[data-entry-prompt]').innerHTML = formatPrompt(`從左到右找，點出還保留在清單中的[[第 ${targetPosition} 筆]]。`);
          append.disabled = true;
        };
        append.addEventListener('click', () => {
          applyRegistration();
          choices[0].focus({ preventScroll: true });
          status.textContent = `變數更新成「${latest}」，清單在末端多了一筆。`;
        });
        question.addEventListener('click', event => {
          const button = event.target.closest('[data-entry-position]');
          if (!button || current !== 0 || !previewReady || entryReady) return;
          const position = Number(button.dataset.entryPosition);
          if (position !== entry.correct) {
            status.textContent = `這是清單的第 ${position + 1} 筆。從最左邊的第 1 筆數過去。`;
            return;
          }
          entryReady = true;
          updateStartControls();
          button.setAttribute('data-correct', '');
          startButton.focus({ preventScroll: true });
          question.disabled = true;
          status.textContent = `變數現在記著「${latest}」，清單第 ${targetPosition} 筆還是「${entry.items[position]}」。`;
        });
        if (entryReady) {
          applyRegistration();
          choices[entry.correct].setAttribute('data-correct', '');
          question.querySelector('[data-entry-prompt]').textContent = `變數更新為最新一筆，清單仍能按位置找回第 ${targetPosition} 筆。`;
        }
        startButton.before(question);
      }
      startButton.addEventListener('click', () => beginLesson(1, startButton));
      secondButton?.addEventListener('click', () => beginLesson(secondStart, secondButton));
      updateStartControls();
    }

    function showStep(index = null, part = 0) {
      viewing = index;
      reviewPart = part;
      if (!atEnd()) viewedStep().review?.(viewing !== null);
      updateView();
      focusStep();
    }

    function focusStep() {
      requestAnimationFrame(() => {
        const simulator = activeProgram();
        if (simulator) {
          const guidance = simulator.getAttribute('data-program-guide');
          const selector = book && (guidance === 'variables' || guidance === 'functions' || guidance === 'palette')
            ? programActions[guidance].target : 'h3';
          reveal(simulator.querySelector(selector), 'start');
          return;
        }
        const taskHeading = book && viewedStep().focusTarget && document.querySelector(viewedStep().focusTarget);
        if (taskHeading) { reveal(taskHeading, 'start'); return; }
        if (book && panel.hasAttribute('data-book-directions-only')) {
          const control = viewedRegions().flatMap(region => [
            ...(region.matches('button, input, select, textarea') ? [region] : []),
            ...region.querySelectorAll('button, input, select, textarea')
          ]).find(element => !element.matches(':disabled') && element.getClientRects().length);
          const region = viewedRegions().find(element => element.getClientRects().length);
          if (control || region) { showTask(control || region); return; }
        }
        const heading = panel.hidden ? (guideHeading || guide)?.querySelector('h1') : panel.querySelector('.lesson-route__title');
        if (panel.hidden) heading?.setAttribute('tabindex', '-1');
        heading?.focus({ preventScroll: true });
        if (!book) progress.scrollIntoView({ behavior: 'instant', block: 'start' });
      });
    }

    function updateView() {
      closeProgramResult();
      apply();
      renderProgress();
      render();
      placeControls();
      book?.reset();
      updateAssistant();
      updateTaskAction();
      window.dispatchEvent(new Event('resize'));
    }

    function enter(index, { focus = true, submitted = false, part = 0 } = {}) {
      current = index;
      currentPart = part;
      viewing = null;
      hintsShown = 0;
      copiedAnswer = false;
      ticked = [submitted];
      answer = answers[index] || '';
      const step = steps[current];
      if (index > 0 || makeupFirst) saveRoute();
      if (startButton) startButton.textContent = index > 0 ? '回到目前步驟' : `${makeupFirst ? '補做第一節' : '開始第一節'}：${steps[1].title}`;
      updateStartControls();
      updateView();
      if (typeof step.enter === 'function') { try { step.enter(); } catch (error) { console.warn('lesson-route enter', error); } }
      if (focus || (book && (activeProgram() || step.focusTarget || panel.hasAttribute('data-book-directions-only')))) focusStep();
    }

    // 每課都是探索、實作、挑戰、離堂四階段，標示方式也相同。
    const stageLabel = (step, lead = '') => step?.stageName ? `${lead}${'①②③④'[step.stage - 1]} ${step.stageName}` : '';
    function renderProgress() {
      const destination = steps.length;
      const reached = finished ? destination : current;
      const displayed = viewing ?? reached;
      book?.setStep(!flowReview && !atEnd() && displayed > 0 ? `第 ${displayed}／${steps.length - 1} 步${stageLabel(steps[displayed], '・')}` : '');
      const nodes = [...steps, { index: destination, title: '完成本課' }].map(step => {
        const { index, title, optional } = step;
        const opensStage = step.stage && step.stage !== steps[index - 1]?.stage;
        const endpoint = index === 0 ? '起點' : index === destination ? '終點' : '';
        const completedSecondStep = makeupFirst && index >= secondStart && index < destination;
        const state = index > 0 && index < startAt ? 'unrecorded' : skipped.has(index) ? 'skipped' :
          index < reached || completedSecondStep ? 'done' : index === reached ? 'current' : 'locked';
        const mark = { unrecorded: '–', skipped: '–', done: '✓' }[state] || (endpoint ? '●' : index);
        const status = { done: '已完成', unrecorded: '第一節未儲存在本站', skipped: '已略過', locked: '尚未開啟', current: '目前進度' }[state];
        const label = demo && state === 'locked' && index !== destination ? '教師示範，可直接開啟' : status;
        const enabled = !flowReview && (index === destination ? finished : demo || state === 'done' || state === 'current');
        return `<li class="is-${state}${endpoint ? ' is-endpoint' : ''}"><button type="button" data-node="${index}" ${enabled ? '' : 'disabled'} ${!flowReview && index === displayed ? 'aria-current="step"' : ''} aria-label="${mark} ${escapeHtml(endpoint || title)}${optional ? '選做' : ''}，${step.stageName ? `${step.stageName}階段，` : ''}${label}"><span class="lesson-route__dot" aria-hidden="true">${mark}</span><span class="lesson-route__node-label" aria-hidden="true">${escapeHtml(endpoint || title)}${optional ? '<small>選做</small>' : ''}</span></button>${opensStage ? `<span class="lesson-route__stage" aria-hidden="true">${stageLabel(step)}</span>` : ''}</li>`;
      }).join('');
      const [earned, total] = energyCount();
      book?.setEnergy([earned, total]);
      progress.style.setProperty('--route-nodes', destination + 1);
      progress.innerHTML = `
        <ol class="lesson-route__nodes" role="list">${nodes}</ol>
        <div class="lesson-route__position">
          ${flowReview ? '<span class="lesson-route__period">第 2 節</span>' : !atEnd() && viewedStep().period ? `<span class="lesson-route__period">第 ${viewedStep().period} 節</span>` : ''}
          <p role="status">${flowReview ? '目前：流程圖排序複習' : atEnd() ? (startAt > 1 ? '已到終點，第二節完成' : '已到終點，本課完成') : viewing !== null ? `回看：${escapeHtml(viewedStep().title)}` : `目前：${escapeHtml(viewedStep().title)}`}</p>
          ${viewing !== null ? `<button type="button" data-action="resume">${finished ? '回到終點' : '回到目前步驟'}</button>` : ''}
        </div>
        ${demo ? '' : `<div class="lesson-route__rewards">
          <p><strong>能量 ${earned}／${total}</strong><span class="lesson-route__energy" aria-hidden="true">${Array.from({ length: total }, (_, index) => `<i${index < earned ? ' class="is-on"' : ''}></i>`).join('')}</span></p>
          <ul role="list">${Object.entries(BADGES).map(([id, { icon, name, how }]) => `<li${badges.has(id) ? ' class="is-earned"' : ''}><span aria-hidden="true">${icon}</span> <strong>${name}</strong> <small>${badges.has(id) ? '已獲得' : how}</small></li>`).join('')}</ul>
          <p class="lesson-route__session-note">每完成一步得 1 格能量。看提示、答錯重試都不扣能量。</p>
        </div>`}
        ${makeupFirst ? '<p class="lesson-route__session-note">正在補做第一節。第二節已完成。</p>' : startAt > 1 && !atEnd()
          ? '<p class="lesson-route__session-note">從第二節開始。完成後可補做第一節。</p>' : ''}
        ${atEnd() ? '' : renderProofActions()}
        ${!demo && current > 0 && storageAvailable ? `<details class="lesson-route__saved">
          <summary>本機進度</summary>
          ${window.ProgressFile && window.LearningGuide?.overview ? `<p>這份紀錄的學生：<strong>${escapeHtml(window.ProgressFile.ownerSummary().student)}</strong>。不是你的話，請到<a href="${escapeHtml(window.LearningGuide.overview)}#progress-file">課程總覽按「換人使用」</a>。</p>` : ''}
          <p>同一瀏覽器可接續步驟、文字答案和積木草稿。已達標的活動會保留，其他做到一半的活動重新開啟後可能要再做一次。</p>
          ${window.LearningGuide?.overview ? `<p>重開機會清除紀錄的電腦，下課前請到<a href="${escapeHtml(window.LearningGuide.overview)}#progress-file">課程總覽下載進度檔</a>。</p>` : ''}
          <button type="button" data-action="restart">清除本課進度與草稿</button>
        </details>` : ''}`;
    }

    function render() {
      panel.removeAttribute('data-book-directions-only');
      if (flowReview) {
        panel.hidden = false;
        completion.hidden = true;
        renderFlowReview();
        return;
      }
      panel.hidden = Boolean(startButton && !demo && viewedStep().index === 0);
      completion.hidden = panel.hidden || atEnd();
      if (atEnd()) {
        if (startButton) startButton.textContent = '查看本課完成結果';
        const next = config.next || (demo ? config.teacherFinish : null);
        const offerMakeup = canMakeUpFirst();
        panel.innerHTML = `
          <div class="lesson-route__bar">
            <span class="lesson-route__count">${startAt > 1 ? '第二節結束' : '本課結束'}</span>
            <h2 class="lesson-route__title" tabindex="-1">${escapeHtml(startAt > 1 ? '本課第二節已完成' : config.finishTitle || '本課學習路線已完成')}</h2>
            <div class="lesson-route__actions">
              ${offerMakeup ? '<button type="button" class="lesson-route__primary" data-action="makeup-first">補做第一節</button>' : ''}
              ${next ? `<a${offerMakeup ? '' : ' class="lesson-route__primary"'}${book && !offerMakeup ? ' hidden' : ''} data-course-direction="next" href="${escapeHtml(next.href)}">${escapeHtml(next.label || '前往下一課')} →</a>` : ''}
            </div>
          </div>
          <div class="lesson-route__body">
            ${renderProofActions()}
            ${offerMakeup && config.lesson && proofs ? '<p class="lesson-route__todo">補做第一節或合併兩節的原始證明 PNG 後，即可取得整課證書。</p>' : ''}
            <p class="lesson-route__todo">${escapeHtml(config.finishText || (book ? '想回去看做過的活動，按「闖關地圖」，再點步驟。' : '可以點上方的步驟，回去看做過的活動。'))}</p>
          </div>`;
        return;
      }
      const step = viewedStep();
      const part = viewedPart();
      const backControl = part?.flowHint || programFlow(part || step)
        ? book ? '' : '<button type="button" data-action="flow-hint" aria-haspopup="dialog">流程圖提示</button>'
        : part && partIndex() > 0 ? previousPartButton : '';
      const choice = part && step.optional;
      const continuesPart = hasNextPart() && !choice;
      const checks = continuesPart ? [] : step.checks || [];
      const hints = !book && viewing === null ? part?.hints || step.hints || [] : [];
      const { before, during, after } = step.questions || {};
      const todo = (viewing !== null && part?.reviewTodo) || part?.todo || step.todo;
      panel.toggleAttribute('data-book-directions-only', Boolean(book && viewing === null && step.index > 0 &&
        viewedRegions().length && !before && !during && !after && !step.evidence?.length && !step.link));
      panel.innerHTML = `
        <div class="lesson-route__bar">
          <span class="lesson-route__count">${viewing !== null ? '回看步驟' : current === 0 ? '起點' : `第 ${current}／${steps.length - 1} 步${stageLabel(step, '・')}`}</span>${demo ? '<span class="lesson-route__teacher">教師示範</span>' : ''}
          <h2 class="lesson-route__title" tabindex="-1">${escapeHtml(part?.title || step.title)}${step.optional ? '<span class="lesson-route__tag">選做</span>' : ''}</h2>
        </div>
        ${demo ? `<div class="lesson-route__demo"><span>教師示範模式，可直接選取上方步驟。</span><button type="button" data-action="show-all">${showAll ? '恢復逐步路線' : '全部展開'}</button><button type="button" data-action="end-demo">結束示範</button><a href="teacher-resources.html">回教師備課</a></div>` : ''}
        <div class="lesson-route__body">
          ${before ? questionBox(before, '操作前先在心裡猜') : ''}
          <p class="lesson-route__todo"><b>要做什麼</b>${formatInstruction(todo || '')}</p>
          ${step.evidence?.length ? `<ul class="evidence-list" role="list">${step.evidence.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
          ${viewing !== null && step.response && !continuesPart ? questionBox(step.response) : ''}
          ${viewing !== null && answers[step.index] ? `<p class="lesson-route__todo"><b>我的紀錄</b>${escapeHtml(answers[step.index])}</p>` : ''}
          ${during ? questionBox(during, '操作中觀察') : ''}
          ${after ? questionBox(after, '做完後想一想') : ''}
          ${step.link ? `<p class="lesson-route__link"><a href="${escapeHtml(step.link.href)}" target="_blank" rel="noopener">${escapeHtml(step.link.label)}</a></p>` : ''}
          ${hints.length ? `<div class="lesson-route__hints">${hints.slice(0, hintsShown).map((hint, i) => /[？?]/.test(hint)
            ? questionBox(hint, `提示 ${i + 1}`, true) : `<p tabindex="-1"><b>提示 ${i + 1}</b>${formatInstruction(hint)}</p>`).join('')}${hintsShown < hints.length ? `<button type="button" data-action="hint">卡住了？給我一個提示 ${hintsShown + 1}／${hints.length}</button>` : ''}</div>` : ''}
        </div>`;
      if (viewing !== null) {
        const { primary, shortcut } = reviewActions();
        completion.innerHTML = `<div class="lesson-route__body"><div class="lesson-route__actions">
          ${backControl}
          ${shortcut ? `<button type="button" data-action="review-program">${escapeHtml(shortcut)}</button>` : ''}
          <button type="button" class="lesson-route__primary" data-action="${primary.action}">${escapeHtml(primary.label)}</button>
        </div></div>`;
        return;
      }
      const next = continuesPart ? nextPart() : steps[current + 1];
      const completesMakeup = makeupFirst && !continuesPart && current + 1 === secondStart;
      const action = completesMakeup ? '完成第一節' : (continuesPart && part.nextLabel) || (next ? next.startLabel || `前往${next.title}` : '完成本課');
      completion.innerHTML = `
        <div class="lesson-route__body">
          <div class="lesson-route__requirements">
            <h3>怎樣算達標</h3>
            <p class="lesson-route__criteria-count" data-route-criteria-count></p>
            <div data-route-criteria></div>
          </div>
          ${step.response && !continuesPart ? `<div class="lesson-route__response" data-book-unit>
            ${step.fill ? `<p class="lesson-question" data-question-label="${step.submission ? '離堂題目' : '題目'}">${formatPrompt(step.response)}</p>${fillMarkup(step.fill, fills[current])}` : `<label for="lesson-route-response" class="lesson-question" data-question-label="${step.submission ? '離堂題目' : '題目'}">${formatPrompt(step.response)}</label>
            ${step.answerFormat ? `<p id="lesson-route-answer-format"><strong>寫法提示</strong> ${escapeHtml(step.answerFormat)}</p>` : ''}
            <textarea id="lesson-route-response" data-response rows="3" maxlength="300" ${step.answerFormat ? 'aria-describedby="lesson-route-answer-format" ' : ''}placeholder="在這裡回答上方題目">${escapeHtml(answer)}</textarea>`}
          </div>
          ${reviewPage() ? `<section class="lesson-route__response lesson-explain" aria-label="把說明排完整" data-lesson-explain data-book-unit ${fillPassed() ? '' : 'hidden'}>${window.ExplainTask.markup(reviewPage(), window.ExplainTask.restore(fills[current]?.review))}</section>` : ''}` : ''}
          ${step.submission && step.fill ? `<div class="lesson-fill__actions" data-book-unit><button type="button" data-action="copy-fill" ${responded() ? '' : 'disabled'}>複製這段答案</button><span data-copy-status role="status">完成說明後，複製答案貼到班級平台。</span></div>` : ''}
          ${step.submission ? `<label class="lesson-route__submit"><input type="checkbox" data-check="0" ${ticked[0] && responded() ? 'checked' : ''} ${step.fill && !responded() && !demo ? 'disabled' : ''}> 已到班級平台繳交</label>` : ''}
          <p class="lesson-route__msg" role="status"></p>
          ${checks.length ? `<details class="lesson-reference"><summary>成果檢查重點</summary>
            <ul class="evidence-list" role="list">${checks.map(check => `<li>${escapeHtml(check)}</li>`).join('')}</ul></details>` : ''}
          <div class="lesson-route__actions">
            ${backControl}
            ${choice && hasNextPart() ? '<button type="button" data-action="next-part">看下一項選做</button>' : ''}
            ${step.optional ? '<button type="button" data-action="skip">略過選做</button>' : ''}
            <button type="button" class="lesson-route__primary" data-action="done">${escapeHtml(action)}</button>
          </div>
        </div>`;
      mountReview();
      updateCompletion();
    }

    function renderFlowReview() {
      const { flow, order, selected, feedback, passed } = flowReview;
      const remaining = order.filter(id => !selected.includes(id));
      const cardButton = (id, placed) => `<button type="button" data-action="review-flow-card" data-card="${id}" ${passed ? 'disabled' : ''}>
        <span class="lesson-flow-review__sr-only">${placed ? '放回待排區：' : '加入流程圖：'}</span>${flowCard(flow[id])}</button>`;
      panel.innerHTML = `
        <div class="lesson-route__bar">
          <h2 class="lesson-route__title" tabindex="-1">第二節｜流程圖排序複習</h2>
        </div>
        <div class="lesson-route__body">
            ${questionBox('[[依執行順序點選步驟]]。要調整時，點「你的流程圖」中已排好的步驟，把它放回待排區。', '排序題')}
          ${stepsMarkup([{ label: `排入所有步驟（${selected.length}／${flow.length}）`, done: remaining.length === 0 },
            { label: '按「檢查答案」並通過檢查', done: passed }, { label: '按「開始積木實作」', done: false }])}
          <div class="lesson-flow-review">
            <section>
              <h3>待排步驟</h3>
              <div class="lesson-flow-review__cards">${remaining.map(id => cardButton(id, false)).join('')}</div>
            </section>
            <section>
              <h3>你的流程圖</h3>
              <div class="lesson-flow-review__cards">
                ${flowNode('開始', 'terminal')}${flowArrow}
                ${selected.map(id => cardButton(id, true) + flowArrow).join('')}${flowNode('結束', 'terminal')}
              </div>
            </section>
          </div>
          <p class="lesson-route__msg" role="status">${escapeHtml(feedback)}</p>
          <div class="lesson-route__actions">
            <button type="button" data-action="review-flow-back">回到課程開頭</button>
            ${passed
              ? '<button type="button" class="lesson-route__primary" data-action="review-flow-start">開始積木實作</button>'
              : `<button type="button" class="lesson-route__primary" data-action="review-flow-check" ${remaining.length ? 'disabled' : ''}>檢查答案</button>`}
          </div>
        </div>`;
    }

    function handleFlowReview({ action, card }) {
      const { selected, order, passed } = flowReview;
      if (action === 'review-flow-back' || (action === 'review-flow-start' && passed)) {
        flowReview = null;
        if (action === 'review-flow-start') {
          startAt = secondStart;
          enter(secondStart);
        } else {
          updateView();
          focusStep();
        }
        return;
      }
      if (passed) return;
      let focus;
      if (action === 'review-flow-card' && order.includes(Number(card))) {
        const id = Number(card);
        const index = selected.indexOf(id);
        if (index < 0) selected.push(id);
        else selected.splice(index, 1);
        flowReview.feedback = '';
        const next = order.find(value => !selected.includes(value));
        focus = next === undefined ? '[data-action="review-flow-check"]' : `[data-card="${index < 0 ? next : id}"]`;
      } else if (action === 'review-flow-check' && selected.length === order.length) {
        const firstError = selected.findIndex((id, index) => id !== index);
        flowReview.passed = firstError === -1;
        flowReview.feedback = flowReview.passed ? '順序正確。可以開始積木實作了。' : `請再想想第 ${firstError + 1} 個步驟。`;
        focus = flowReview.passed ? '[data-action="review-flow-start"]' : `[data-card="${selected[firstError]}"]`;
      } else return;
      renderFlowReview();
      updateAssistant();
      panel.querySelector(focus)?.focus({ preventScroll: true });
    }

    function updateCompletion() {
      if (completion.hidden || viewing !== null) return false;
      const button = completion.querySelector('[data-action="done"]');
      if (!button) return false;
      const step = steps[current];
      const part = viewedPart();
      const continuesPart = hasNextPart() && !step.optional;
      const activity = continuesPart ? part.activity : step.activity;
      if (part?.earlyCompletion) placeControls();
      const boxes = [...completion.querySelectorAll('[data-check]')];
      const hasResponse = responded();
      const wording = text => typeof text === 'function' ? text() : text;
      const criteria = [];
      if (activity) {
        // 積木實作修改後要重新比對；其他活動達標一次就保留。
        const keeps = !activity.selector.includes('data-program');
        const live = Boolean(document.querySelector(activity.selector));
        if (live && keeps && !demo && credit !== creditKey()) { credit = creditKey(); saveRoute(); }
        const passed = live || (keeps && credit === creditKey());
        for (const item of activity.criteria || [{ selector: activity.selector, label: activity.label || activity.pending }]) {
          criteria.push({ label: wording(item.label), done: passed || Boolean(document.querySelector(item.selector)), hint: item.pending || activity.pending });
        }
        if (!passed && criteria.every(item => item.done)) {
          criteria.push({ label: wording(activity.pending), done: false, hint: activity.pending });
        }
      }
      if (!continuesPart && step.response) criteria.push(steps[current].fill
        ? { label: '填好每一格，按「檢查答案」並通過', done: fillPassed(), hint: '把句子的空格填好，再按「檢查答案」。' }
        : { label: '在題目下方填寫回答', done: hasResponse, hint: '請先在本步的回答欄完成題目。' });
      if (!continuesPart && step.response && reviewPage()) criteria.push({ label: '把說明排完整，按「檢查說明」並通過', done: reviewed(),
        hint: '從 6 句裡選 3 句，照「因為、所以、例如」排好，再按「檢查說明」。' });
      if (boxes.length) criteria.push({ label: '到班級平台繳交後，勾選繳交確認', done: boxes.every(box => box.checked),
        hint: '按「複製這段答案」，貼到班級平台繳交，再勾選「已到班級平台繳交」。' });
      const firstPending = criteria.findIndex(item => !item.done);
      const checklist = completion.querySelector('[data-route-criteria]');
      const count = completion.querySelector('[data-route-criteria-count]');
      showCriteria(checklist, criteria.length ? criteria : [{ label: '看完這一步的內容', done: null }]);
      if (count) {
        const summary = criteria.length ? `已完成 ${criteria.filter(item => item.done).length}／${criteria.length} 項` : '';
        if (count.textContent !== summary) count.textContent = summary;
      }
      const blocked = !demo && firstPending >= 0;
      const message = demo ? '教師示範模式可直接繼續。' : blocked
        ? `現在做第 ${firstPending + 1} 項。 ${wording(criteria[firstPending].hint)}`
        : button.textContent?.trim() ? `${criteria.length ? '已達標' : '閱讀完畢後'}，可以按「${button.textContent.trim()}」。` : '';
      const status = completion.querySelector('.lesson-route__msg');
      if (status.textContent !== message) status.textContent = message;
      status.toggleAttribute?.('data-ready', !blocked);
      button.disabled = blocked;
      button.hidden = blocked && Boolean(part?.earlyCompletion);
      updateAssistant();
      updateTaskAction();
      return !blocked;
    }

    function handleClick(event) {
      const node = event.target.closest('[data-node]');
      if (!flowReview && node && !node.disabled) {
        const index = Number(node.dataset.node);
        if (index === steps.length || (!finished && index === current)) showStep();
        else if (demo) { finished = false; enter(index); }
        else showStep(index);
        return;
      }
      const control = event.target.closest('[data-action]');
      const action = control?.dataset.action;
      if (!action) return;
      if (flowReview) { handleFlowReview(control.dataset); return; }
      if (action === 'makeup-first') { beginMakeup(); return; }
      if (action === 'open-proof' || action === 'combine-proofs') { openProof(control.dataset.proof); return; }
      if (action === 'restart' && !demo) {
        if (!window.confirm('重新開始本課？這會刪除這個瀏覽器上的本課進度、答案和積木草稿。')) return;
        try { localStorage.removeItem(key); } catch { return; }
        location.reload();
        return;
      }
      if (action === 'resume') { showStep(); return; }
      if (viewing !== null && (action === 'review-next' || action === 'review-program')) {
        const { next, program } = reviewActions();
        const target = action === 'review-next' ? next : program;
        if (target) showStep(target.index === current && !finished ? null : target.index);
        return;
      }
      if (action === 'show-all') { showAll = !showAll; apply(); render(); window.dispatchEvent(new Event('resize')); return; }
      if (action === 'end-demo') { teacher.end(); return; }
      if (action === 'flow-hint') {
        const part = viewedPart();
        const flow = programFlow(part || viewedStep());
        const content = part?.flowHint?.() || (flow && flowChart(flow));
        if (content) showFlowHint(content);
        return;
      }
      if (action === 'previous-part' && viewing === null && partIndex() > 0 && !viewedStep().optional) {
        showStep(current, partIndex() - 1);
        return;
      }
      if (action === 'previous-part' || action === 'next-part') {
        changePart(partIndex() + (action === 'previous-part' ? -1 : 1));
        return;
      }
      if (action === 'hint') {
        hintsShown += 1;
        render();
        reveal(panel.querySelector('.lesson-route__hints p:last-of-type'));
        return;
      }
      if (action === 'check-fill') { checkFill(); return; }
      if (action === 'copy-fill') {
        copiedAnswer = true;
        updateTaskAction();
        navigator.clipboard.writeText(answer).then(() => '已複製，可以貼到班級平台。', () => '無法自動複製，請自行選取上面的句子。')
          .then(message => { completion.querySelector('[data-copy-status]').textContent = message; });
        return;
      }
      if (action === 'skip' && viewing === null && steps[current].optional) { skipped.add(current); advance(); return; }
      if (action === 'done') {
        if (!updateCompletion()) return;
        const step = viewedStep();
        if (hasNextPart() && !step.optional) {
          changePart(currentPart + 1);
          return;
        }
        skipped.delete(current);
        advance();
        if (!finished) book?.celebrate('⚡ 能量 +1');
      }
    }
    progress.addEventListener('click', handleClick);
    panel.addEventListener('click', handleClick);
    completion.addEventListener('click', handleClick);
    book?.assistant.querySelector('[data-action="flow-hint"]').addEventListener('click', handleClick);
    book?.directFlow.addEventListener('click', handleClick);
    book?.content.addEventListener('lessonbookadvance', () => {
      if (viewing === null && !completion.hidden && updateCompletion()) {
        completion.querySelector('[data-action="done"]')?.click();
      }
    });

    completion.addEventListener('change', event => {
      const box = event.target.closest('[data-check]');
      if (box) {
        ticked[Number(box.dataset.check)] = box.checked;
        saveRoute();
        updateCompletion();
      }
    });
    completion.addEventListener('input', event => {
      if (event.target.matches('[data-fill]')) { editFill(); return; }
      if (event.target.matches('[data-response]')) {
        answer = event.target.value;
        answers[current] = answer;
        saveRoute();
        updateCompletion();
      }
    });

    function changePart(index) {
      if (!viewedPart() || !viewedStep().parts[index]) return;
      if (viewing === current && index >= currentPart) {
        if (index === currentPart) showStep();
        return;
      }
      if (viewing === null) {
        currentPart = index;
        saveRoute();
      } else reviewPart = index;
      hintsShown = 0;
      updateView();
      focusStep();
    }

    function advance() {
      if (makeupFirst && current + 1 === secondStart) {
        const { submitted } = makeupFirst;
        makeupFirst = null;
        finished = true;
        enter(steps.length - 1, { submitted });
        return;
      }
      if (current < steps.length - 1) { enter(current + 1); return; }
      finished = true;
      saveRoute();
      updateView();
      focusStep();
      awardBadges();
    }

    resolve();
    steps.filter(step => step.missing).forEach(step => console.warn(`lesson-route：找不到「${step.title}」的部分頁面區塊。`));
    if (resume) {
      for (const step of steps) {
        const value = route.answers?.[step.index];
        if (step.response && typeof value === 'string') answers[step.index] = value.slice(0, 600);
        const saved = route.fills?.[step.index];
        if (step.fill && saved && typeof saved === 'object') {
          const values = Object.fromEntries(blanksOf(step.fill).map(({ id }) => [id, String(saved.values?.[id] ?? '').slice(0, 20)]));
          fills[step.index] = { values, passed: saved.passed === true, ...(saved.review ? { review: window.ExplainTask?.restore(saved.review) } : {}) };
        }
      }
      if (Array.isArray(route.skipped)) {
        route.skipped.forEach(index => {
          if (Number.isInteger(index) && (index < route.current || (makeupFirst && index >= secondStart)) && steps[index]?.optional) skipped.add(index);
        });
      }
      finished = route.current === steps.length - 1 && route.finished === true;
    }
    const savedPart = resume && steps[route.current].parts?.[route.part]?.resume ? route.part : 0;
    enter(resume ? route.current : 0, { focus: false, submitted: resume && route.submitted === true, part: savedPart });
    if (showAll && location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target) requestAnimationFrame(() => target.scrollIntoView({ block: 'start' }));
    }
  }

  // Wait until the page (including script-built or React parts) shows the anchors we need.
  function startWhenReady(config, timeout = 8000) {
    if (!lessonDomReady) {
      document.addEventListener('DOMContentLoaded', () => startWhenReady(config, timeout), { once: true });
      return;
    }
    const simulatorAnchors = new Set(['#block-program', ...Object.keys(config.extraPrograms || {}).map(id => '#' + id)]);
    const anchors = config.steps.flatMap(step => [
      ...(step.anchors || []), ...(step.parts || []).flatMap(part => part.anchors || [])
    ]);
    const needed = [...anchors, ...(config.teacherOnly || [])].filter(locator => !simulatorAnchors.has(locator));
    const began = Date.now();
    (function poll() {
      if (needed.every(locator => findAnchor(locator)) || Date.now() - began > timeout) start(config);
      else setTimeout(poll, 150);
    })();
  }

  function showTask(target) {
    const element = typeof target === 'string' ? document.querySelector(target) : target;
    if (!element?.getClientRects().length || !document.body.classList.contains('lesson-book-active')) return;
    if (element.tabIndex < 0 && !element.hasAttribute('tabindex')) element.tabIndex = -1;
    element.focus({ preventScroll: true });
    element.dispatchEvent(new Event('lessonbookreveal', { bubbles: true, cancelable: true }));
  }

  let programResult;
  let resultOwner;
  function closeProgramResult() {
    if (!resultOwner) return;
    resultOwner.removeAttribute('data-program-floating');
    resultOwner = null;
    programResult.close();
  }

  function showProgramResult(simulator, title, feedback, content) {
    if (!document.body.classList.contains('lesson-book-active')) return false;
    if (!programResult) {
      const dialog = document.createElement('dialog');
      if (typeof dialog.show !== 'function') return false;
      programResult = dialog;
      programResult.className = 'lesson-program-result';
      programResult.setAttribute('aria-labelledby', 'lesson-program-result-title');
      programResult.innerHTML = `
        <header class="lesson-program-result__header">
          <h2 id="lesson-program-result-title"></h2>
          <button type="button">關閉並回到程式區</button>
        </header>
        <p data-result-previous role="status" hidden>程式或資料已修改。這是上一次的結果，請重新執行確認。</p>
        <p data-result-feedback></p>
        <div class="block-program lesson-program-result__content" data-result-content></div>`;
      const returnToProgram = () => {
        const heading = resultOwner?.querySelector('[data-program-work] h4');
        closeProgramResult();
        showTask(heading);
      };
      programResult.querySelector('button').addEventListener('click', returnToProgram);
      programResult.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        returnToProgram();
      });
      document.querySelector('.lesson-book').append(programResult);
    }
    if (resultOwner !== simulator) closeProgramResult();
    resultOwner = simulator;
    simulator.setAttribute('data-program-floating', '');
    programResult.querySelector('h2').textContent = title;
    programResult.querySelector('[data-result-previous]').hidden = true;
    programResult.querySelector('[data-result-feedback]').innerHTML = formatInstruction(feedback);
    programResult.querySelector('[data-result-content]').replaceChildren(content.cloneNode(true));
    if (!programResult.open) programResult.show();
    if (window.matchMedia('(min-width: 64rem)').matches) showTask(simulator.querySelector('[data-program-work] h4'));
    programResult.scrollTop = 0;
    programResult.querySelector('button').focus({ preventScroll: true });
    return true;
  }

  function markProgramResultPrevious(simulator) {
    if (resultOwner === simulator) programResult.querySelector('[data-result-previous]').hidden = false;
  }

  window.LessonRoute = { activity: activityStore, start: startWhenReady, teacher, showTask, showProgramResult, markProgramResultPrevious };
})();
