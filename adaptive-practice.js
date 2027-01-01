// 進階挑戰的畫面和關卡規則。題目由 practice-questions.js 產生，只在學生的瀏覽器執行，不送出作答。
(() => {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const { createQuestion, kinds, kindsByLevel, labels } = node ? require('./practice-questions.js') : window.PracticeQuestions;
  const { escapeHtml, formatPrompt } = node ? require('./course-scenarios.js') : window.CourseScenarios;
  const lessonPages = /^1150[78]0[1-6]\.html$/;
  const GOAL = 3; // 每輪要通過的題型數

  // 一輪的紀錄。done：已達標的題型；kind：現在這一題的題型；wrong：這一題錯了幾次；retry：答對以後還要再做一題同題型的新題。
  const newRound = (level = 1, recent = []) => ({ level, done: [], recent, kind: '', wrong: 0, retry: false, resolved: false });

  // 下一題的題型：同一輪不重複；到最後一題還沒動手改過程式，就一定出動手題；上一輪沒做過的比較容易抽到。
  function nextKind(round, random = Math.random) {
    if (round.retry) return round.kind;
    const left = kindsByLevel[round.level].filter(kind => !round.done.includes(kind));
    const needHands = round.done.length >= GOAL - 1 && !round.done.some(kind => kinds[kind].hands);
    const allowed = needHands ? left.filter(kind => kinds[kind].hands) : left;
    const others = allowed.filter(kind => kind !== round.kind), choices = others.length ? others : allowed;
    const pool = choices.flatMap(kind => Array(round.recent.includes(kind) ? 1 : 3).fill(kind));
    return pool[Math.floor(random() * pool.length)];
  }

  // 作答後的變化：第一次就對才算達標，並升一級；錯過就先修正，再做一題同題型的新題；三層提示都用完還錯，看完說明後降一級。
  function grade(round, ok) {
    if (round.resolved) return round;
    if (ok && !round.wrong) return { ...round, resolved: true, retry: false, done: [...round.done, round.kind], level: Math.min(3, round.level + 1) };
    if (ok) return { ...round, resolved: true, retry: true };
    const wrong = round.wrong + 1;
    return wrong > 3 ? { ...round, wrong, resolved: true, retry: true, level: downTo(round) } : { ...round, wrong, retry: true };
  }
  // 降級時，那一級也要有同一種題型；沒有就留在原來的難度。
  const downTo = ({ level, kind }) => level > 1 && kindsByLevel[level - 1].includes(kind) ? level - 1 : level;
  const passed = round => round.done.length >= GOAL;

  // 題目由種子決定：重新整理後用同一個種子出題，回到同一題、同一層提示，不能靠重新整理跳過指定的補測。
  const seeded = seed => () => (seed = seed * 48271 % 2147483647) / 2147483647;
  const newSeed = (random = Math.random) => 1 + Math.floor(random() * 2147483645);
  // 讀回上次存的進度；內容不對的欄位用預設值。
  function restoreRound(saved) {
    const list = value => Array.isArray(value) ? value.filter(kind => Object.hasOwn(kinds, kind)) : [];
    const level = [1, 2, 3].includes(saved?.level) ? saved.level : 1, done = [...new Set(list(saved?.done))].slice(0, GOAL), now = saved?.now;
    const round = { ...newRound(level, list(saved?.recent)), done };
    if (done.length >= GOAL || !now || !kindsByLevel[level].includes(now.kind)) return { round, seed: 0 };
    const retry = now.retry === true, resolved = now.resolved === true, wrong = [1, 2, 3].includes(now.wrong) ? now.wrong : 0;
    const same = !resolved && Number.isInteger(now.seed) && now.seed > 0 && now.seed < 2147483647;
    return { round: { ...round, kind: now.kind, retry: retry || !resolved && !same, wrong: same ? wrong : 0 }, seed: same ? now.seed : 0, avoid: typeof now.avoid === 'string' ? now.avoid : '' };
  }

  // Measure the whole absence on return: background timers may be throttled.
  function createFocusMode({ now = () => performance.now(), canReplace, replace }) {
    let enabled = false;
    let awaySince = null;
    return {
      setEnabled(value) { enabled = Boolean(value); awaySince = null; },
      reset() { awaySince = null; },
      update(away) {
        if (!enabled) { awaySince = null; return; }
        if (away) {
          if (awaySince === null) awaySince = now();
          return;
        }
        const elapsed = awaySince === null ? 0 : now() - awaySince;
        awaySince = null;
        if (elapsed >= 3000 && canReplace()) replace();
      }
    };
  }

  // ---- 題目畫面 ----
  const controlFor = (item, slot) => {
    const value = item.slots[slot], options = item.options[slot], name = `第 ${slot + 1} 個可以修改的地方`;
    return options ? `<select data-answer data-slot="${slot}" aria-label="${name}">${value ? '' : '<option value="">請選擇積木</option>'}${options.map(option => `<option${option === value ? ' selected' : ''}>${escapeHtml(option)}</option>`).join('')}</select><span class="practice-block__full" data-full="${slot}" aria-hidden="true">${value.length > 14 ? escapeHtml(value) : ''}</span>`
      : `<input type="text" inputmode="text" autocomplete="off" maxlength="6" data-answer data-slot="${slot}" aria-label="${name}" value="${escapeHtml(value)}">`;
  };
  function programMarkup(item, panel, index = 0) {
    const [from, to] = panel.move || [];
    const rows = panel.cells.map((cell, at) => {
      const text = cell.parts.map(part => typeof part === 'string' ? `<span>${escapeHtml(part)}</span>` : controlFor(item, part.slot)).join('');
      const hat = /^(當|定義)/.test(cell.parts[0]) && at > 0 ? ' practice-block--hat' : '';
      const block = `practice-block practice-block--${cell.category}${hat}${cell.differs ? ' practice-block--differs' : ''}`, style = `style="--depth:${cell.depth}"`;
      if (panel.pick) return `<li class="${block}" ${style}><label><input type="radio" name="practice-answer" value="${at}" data-answer>${text}</label></li>`;
      const movable = panel.move && at >= from && at <= to;
      return `<li class="${block}" ${style} data-line="${at}">${text}${movable ? `<span class="practice-block__move"><button type="button" data-move="-1" aria-label="往上移">▲</button><button type="button" data-move="1" aria-label="往下移">▼</button></span>` : ''}</li>`;
    });
    return `<div class="practice-program"${index ? ' data-second' : ''}>${panel.title ? `<h3>${panel.title}</h3>` : ''}<ol>${rows.join('')}</ol>${index ? '<p class="practice-program__same">其他積木和程式 A 相同。</p>' : ''}</div>`;
  }
  const answerMarkup = item => item.input === 'choice' ? item.choices.map((choice, index) => `<label class="practice-choice">
      <input type="radio" name="practice-answer" value="${escapeHtml(choice)}" data-answer>
      <span class="adaptive-practice__choice-letter">${'ABCD'[index]}.</span><span>${escapeHtml(choice)}</span></label>`).join('')
    : item.input === 'number' ? '<label class="practice-number">我的答案 <input type="text" inputmode="text" autocomplete="off" maxlength="8" data-answer></label>' : '';

  if (node) module.exports = { createQuestion, kinds, kindsByLevel, labels, newRound, nextKind, grade, passed, seeded, restoreRound, createFocusMode, programMarkup, answerMarkup, GOAL };
  if (typeof document === 'undefined') return;
  const page = window.location.pathname.split('/').pop();
  if (!lessonPages.test(page)) return;
  const main = document.querySelector('[data-lesson-main]');
  if (!main) return;
  const checkLabels = { edit: '執行檢查', pick: '檢查答案', choice: '檢查答案', number: window.LessonLabels.checkPrediction };
  const section = document.createElement('section');
  section.id = 'adaptive-practice';
  section.className = 'adaptive-practice';
  section.setAttribute('aria-label', '本課進階挑戰');
  section.innerHTML = `<div class="adaptive-practice__card">
   <div data-book-unit>
    <div class="adaptive-practice__head">
      <h2>進階挑戰：三種題型各過一關</h2>
      <p class="adaptive-practice__extra" hidden></p>
      <ol class="adaptive-practice__status" aria-label="本輪達標的題型"></ol>
    </div>
    <div class="adaptive-practice__exercise">
      <div class="adaptive-practice__question lesson-question">
        <span class="adaptive-practice__question-label"></span>
        <span class="adaptive-practice__prompt"></span>
      </div>
      <div class="adaptive-practice__work">
        <div class="adaptive-practice__programs"></div>
        <div class="adaptive-practice__side">
          <div class="adaptive-practice__choices"></div>
          <div class="adaptive-practice__actions">
            <button type="button" class="adaptive-practice__check"></button>
            <button type="button" class="adaptive-practice__next" hidden>下一題</button>
          </div>
          <p class="adaptive-practice__feedback" role="status" aria-live="polite"></p>
          <div class="practice-stage" hidden></div>
        </div>
      </div>
    </div>
   </div>
    <p class="adaptive-practice__done" hidden></p>
    <div class="adaptive-practice__toolbar" hidden>
      <p>想多練習，可以選一個難度加練，不影響本課達標：</p>
      <div class="adaptive-practice__levels" role="group" aria-label="選擇加練的難度">
        ${labels.map((label, index) => `<button type="button" data-level="${index + 1}">${label}</button>`).join('')}
      </div>
    </div>
    <p class="adaptive-practice__instructions">每輪三種題型，至少一題要動手改程式。第一次就答對，這種題型就達標；答錯會有三層提示，改對以後再做一題同題型的新題。達標的題型會記在這臺電腦的本課紀錄裡，作答內容不保存。</p>
  </div>`;
  main.parentNode.insertBefore(section, main.nextSibling);

  const focusControls = document.createElement('div');
  focusControls.className = 'adaptive-practice__focus';
  focusControls.innerHTML = `<label class="adaptive-practice__focus-toggle"><input type="checkbox" class="adaptive-practice__focus-enabled" aria-describedby="adaptive-focus-help"><span>專注作答模式（預設關閉）</span></label><p id="adaptive-focus-help">開啟後，離開分頁或切換視窗滿 3 秒，返回時會換掉還沒檢查過的題目，題型和達標紀錄不變。需要切到 Scratch 或查資料時，請先關閉。這不是可靠的防作弊機制。</p><p class="adaptive-practice__focus-notice" role="status" aria-live="polite">專注作答模式已關閉，可自由切換視窗。</p>`;
  section.querySelector('.adaptive-practice__card').append(focusControls);

  const find = selector => section.querySelector(selector);
  const [status, label, prompt, programs, choices, check, next, feedback, stage, toolbar] = ['status', 'question-label', 'prompt', 'programs', 'choices', 'check', 'next', 'feedback', '', 'toolbar']
    .map(name => find(name ? `.adaptive-practice__${name}` : '.practice-stage'));
  const focusEnabled = focusControls.querySelector('.adaptive-practice__focus-enabled'), focusNotice = focusControls.querySelector('.adaptive-practice__focus-notice');
  const store = () => window.LessonRoute?.activity;
  const exercise = find('.adaptive-practice__exercise'), doneNote = find('.adaptive-practice__done');
  let round = newRound(), current, order, lastTry, seen = {}, seed = 0, avoid = '', stored = false;
  let cleared = false, extra = false; // cleared：本課已達標；extra：正在加練，或剛完成加練

  const fields = () => [...section.querySelectorAll('[data-answer]')];
  // 用全形數字或全形負號輸入也算數；整塊積木的文字不能轉換。
  const typed = field => field.value.trim().replace(/[０-９．－]/g, mark => mark === '－' ? '-' : String.fromCharCode(mark.charCodeAt(0) - 65248));
  function response() {
    if (current.input === 'edit') return { values: current.slots.map((_, slot) => { const field = find(`[data-slot="${slot}"]`); return current.options[slot] ? field.value : typed(field); }), order };
    if (current.input === 'number') return typed(find('.practice-number input'));
    return find('[data-answer]:checked')?.value ?? '';
  }
  // 只存難度、題型、出題種子和是否已達標，不存題目和作答內容。
  const save = () => {
    stored = true;
    const now = { kind: round.kind, seed, avoid, wrong: round.wrong, retry: round.retry, resolved: round.resolved };
    store()?.write('practice', { level: round.level, done: round.done, recent: round.recent, seen, now, cleared, extra });
  };

  function showStatus() {
    const now = round.done.length;
    find('.adaptive-practice__extra').hidden = !cleared;
    find('.adaptive-practice__extra').textContent = extra ? `本課已達標｜加練 ${now}／${GOAL}` : '本課已達標';
    status.setAttribute('aria-label', extra ? '加練完成的題型' : '本輪達標的題型');
    status.hidden = cleared && extra && exercise.hidden;
    doneNote.textContent = extra ? '這一輪加練完成！本課已經達標，可以按「下一步」繼續上課。' : '三種題型都達標，挑戰通過！可以按「下一步」繼續上課。';
    status.innerHTML = Array.from({ length: GOAL }, (_, index) => {
      const kind = round.done[index], active = index === now && !round.resolved || index === now && round.retry;
      return `<li${kind ? ' data-done' : active ? ' aria-current="step"' : ''}>${kind ? `✓ ${kinds[kind].name}` : active ? kinds[round.kind].name : `第 ${index + 1} 種`}</li>`;
    }).join('');
  }
  function showStage(title, content) {
    stage.hidden = !content;
    stage.innerHTML = content ? `<h3>${title}</h3>${content}` : '';
  }

  function newQuestion(wanted) {
    const kind = typeof wanted === 'string' ? wanted : nextKind(round), key = current?.key;
    let item;
    avoid = seen[kind] || '';
    for (let turn = 0; turn < 15; turn++) {
      seed = newSeed();
      item = createQuestion(page, round.level, seeded(seed), undefined, kind, { avoid: [avoid].filter(Boolean) });
      if (item && item.key !== key) break;
    }
    seen = { ...seen, [kind]: item.model };
    round = { ...round, kind, wrong: 0, retry: false, resolved: false };
    showQuestion(item);
    if (stored) save();
  }
  // 選單要選積木，空格要填數字：依還沒完成的格子說明要做什麼。
  const gaps = open => {
    const menus = open.filter(slot => current.options[slot]).length, numbers = open.length - menus;
    return [menus && `在 ${menus} 個選單裡選積木`, numbers && `在 ${numbers} 個空格填數字`].filter(Boolean).join('，並');
  };
  // 直接在還沒完成的格子旁邊標示，學生改了就拿掉。
  function markOpen(targets, note) {
    clearOpen();
    for (const field of targets) {
      field.setAttribute('aria-invalid', 'true');
      const tip = document.createElement('span');
      tip.className = 'adaptive-practice__open';
      tip.textContent = note(field);
      (field.nextElementSibling?.matches('.practice-block__full') ? field.nextElementSibling : field).after(tip);
    }
  }
  function clearOpen(field) {
    for (const item of field ? [field] : fields()) {
      item.removeAttribute('aria-invalid');
      item.parentElement.querySelectorAll('.adaptive-practice__open').forEach(tip => tip.remove());
    }
  }
  for (const type of ['input', 'change']) section.addEventListener(type, event => { if (event.target.getAttribute?.('aria-invalid')) clearOpen(event.target); });

  function showQuestion(item) {
    const { kind } = round;
    current = item;
    order = item.input === 'edit' ? item.panels[0].cells.map((_, at) => at).slice(0, item.program.right.length) : null;
    lastTry = item.input === 'edit' && !item.slots.includes('') ? JSON.stringify(response0(item)) : null;
    focusMode.reset();
    section.setAttribute('data-kind', kind);
    section.toggleAttribute('data-pair', item.panels.length > 1);
    label.textContent = `題目｜${kinds[kind].name}・${labels[round.level - 1]}`;
    prompt.innerHTML = item.promptHtml;
    programs.innerHTML = item.panels.map((panel, index) => programMarkup(item, panel, index)).join('');
    choices.innerHTML = answerMarkup(item);
    check.textContent = checkLabels[item.input];
    check.disabled = check.hidden = false;
    next.hidden = true;
    feedback.textContent = round.wrong ? '' : { edit: item.panels[0].move ? '移動積木，排好後按「執行檢查」。' : item.slots?.includes('') ? `${gaps(item.slots.flatMap((value, slot) => value === '' ? [slot] : []))}，再按「執行檢查」。` : '先找出寫錯的積木，改好再按「執行檢查」。', pick: '點選寫錯的那一塊積木。', number: `想好答案再填，然後按「${checkLabels.number}」。`, choice: '選一個答案，再按「檢查答案」。' }[item.input];
    feedback.removeAttribute('data-result');
    if (round.wrong) showHint();
    showStage('現在的執行結果', item.start);
    arrows();
    showStatus();
  }
  // 重新整理前已經答錯過：接著顯示同一層提示。
  function showHint(note = '') {
    feedback.innerHTML = `<strong>還不對。提示 ${round.wrong}／3</strong> ${note ? `${escapeHtml(note)} ` : ''}${formatPrompt(current.hints[round.wrong - 1])}`;
    feedback.setAttribute('data-result', 'hint');
  }
  const response0 = item => ({ values: item.slots.map(String), order });

  // ▲▼：只有同一層、題目開放的積木可以移動。
  function arrows() {
    const buttons = [...programs.querySelectorAll('[data-move]')];
    buttons.forEach((button, index) => { button.disabled = round.resolved || index === 0 || index === buttons.length - 1; });
  }
  programs.addEventListener('click', event => {
    const button = event.target.closest?.('[data-move]');
    if (!button || button.disabled) return;
    const row = button.closest('li'), other = button.dataset.move === '-1' ? row.previousElementSibling : row.nextElementSibling;
    if (button.dataset.move === '-1') other.before(row); else other.after(row);
    order = [...programs.querySelectorAll('li')].map(item => Number(item.dataset.line));
    arrows();
    (button.disabled ? row.querySelector('[data-move]:not(:disabled)') : button)?.focus({ preventScroll: true });
  });

  // 選單太窄時，把選到的積木完整寫在下面。
  programs.addEventListener('change', event => {
    const full = event.target.dataset?.slot && programs.querySelector(`[data-full="${event.target.dataset.slot}"]`);
    if (full) full.textContent = event.target.value.length > 14 ? event.target.value : '';
  });

  function lock() {
    for (const field of [...fields(), ...programs.querySelectorAll('[data-move]')]) field.disabled = true;
    check.disabled = check.hidden = true; // 做完的題目不留按不下去的按鈕
    next.hidden = passed(round);
    next.textContent = round.retry ? `再做一題「${kinds[round.kind].name}」` : '下一種題型';
  }

  check.addEventListener('click', () => {
    if (round.resolved) return;
    const reply = response(), result = current.check(reply);
    // 手機上要看的地方可能在畫面下方：等分頁重新排好，再帶到眼前。學生已經開始填別格時不搶游標，免得數字打進錯的格子。
    const pressed = document.activeElement;
    const bring = target => requestAnimationFrame(() => requestAnimationFrame(() => {
      const now = document.activeElement;
      if (now !== pressed && now !== target && now?.matches('input, select')) return;
      window.LessonRoute?.showTask?.(target);
    }));
    const say = (html, state) => {
      feedback.innerHTML = html;
      feedback.setAttribute('data-result', state);
      bring(feedback);
    };
    clearOpen();
    if (result.blank) {
      const open = current.input === 'edit' ? result.open.map(slot => find(`[data-slot="${slot}"]`)) : current.input === 'number' ? [find('.practice-number input')] : [];
      const digits = '可以是一位數、兩位數或更大的數；負數前面加「-」。';
      markOpen(open, field => field.tagName === 'SELECT' ? '← 還沒選' : result.whole ? '← 要填整數' : field.value.trim() ? '← 只能填數字' : '← 還沒填');
      say(formatPrompt(result.whole ? '標示的地方要填[[整數]]，不能有小數。改好再檢查，這次不算答錯。'
        : current.input === 'edit' ? `還有 [[${open.length} 個地方]]沒完成，已經標出來了：請${gaps(result.open)}。${result.open.every(slot => current.options[slot]) ? '' : `數字${digits}`}`
        : current.input === 'number' ? `答案請填[[數字]]，${digits}` : current.input === 'pick' ? '還沒選。先點選[[寫錯的那一塊積木]]，再檢查。' : '還沒選。先[[選一個答案]]，再檢查。'), 'blank');
      if (open[0]) bring(open[0]); // 帶到第一個還沒完成的地方
      return;
    }
    if (JSON.stringify(reply) === lastTry) { say(formatPrompt(current.input === 'edit' ? '程式[[還沒有改變]]。先改一個地方，再執行檢查。' : '答案和剛才一樣。先看提示，[[換一個答案]]再檢查。'), 'blank'); return; }
    lastTry = JSON.stringify(reply);
    round = grade(round, result.ok);
    if (result.ok) {
      const done = !round.retry;
      say(`<strong>${done ? extra ? '第一次就答對！' : '第一次就答對，達標！' : '改對了！'}</strong> ${escapeHtml(current.explain(true))}${done ? passed(round) ? extra ? ' 三種題型都答對，這一輪加練完成！' : ' 三種題型都達標，挑戰通過！' : '' : ` 再做一題同題型的新題，第一次就答對才算${extra ? '完成' : '達標'}。`}`, 'ok');
      showStage(current.sides ? '兩個程式的執行結果' : current.input === 'edit' && result.test > 1 ? `執行結果（${result.test} 組資料都通過）` : '執行結果', result.stage);
    } else if (round.resolved) {
      say(`<strong>一起看這一題怎麼做。</strong> ${escapeHtml(current.explain(false))} 看懂以後，再做一題同題型的新題。`, 'shown');
      showStage(current.sides ? '兩個程式的執行結果' : '正確的執行結果', current.reviewStage());
    } else {
      showHint(result.note);
      say(feedback.innerHTML, 'hint');
      if (result.stage) showStage('你的程式執行結果', result.stage);
    }
    if (round.resolved) lock();
    if (passed(round)) finish();
    save();
    showStatus();
  });
  // 換新題時先看題目，不直接跳到作答區。
  next.addEventListener('click', () => { newQuestion(); window.LessonRoute?.showTask?.(find('.adaptive-practice__question')); });

  function finish() {
    cleared = true;
    toolbar.hidden = false;
    section.setAttribute('data-lesson-activity', '');
  }
  // 重新整理後已經通過：只留結果和再練習的選擇，不放一題不能作答的題目。
  function showDone(finished) {
    exercise.hidden = finished;
    doneNote.hidden = !finished;
    section.toggleAttribute('data-round-done', finished);
  }
  find('.adaptive-practice__levels').addEventListener('click', event => {
    const level = Number(event.target.dataset.level);
    if (![1, 2, 3].includes(level)) return;
    round = { ...newRound(level, round.done.length ? round.done : round.recent), kind: round.kind };
    extra = true;
    toolbar.hidden = true;
    showDone(false);
    newQuestion();
    save();
    window.LessonRoute?.showTask?.(find('.adaptive-practice__question')); // 難度按鈕在最下面，選好後帶回題目
  });

  const focusMode = createFocusMode({
    canReplace: () => !round.resolved && round.wrong === 0,
    replace: () => {
      round = { ...round, retry: true };
      newQuestion();
      focusNotice.textContent = '離開已滿 3 秒，已換掉還沒檢查過的題目；題型和達標紀錄不變。';
    }
  });
  let pageFocused = document.hasFocus();
  const updateFocus = () => focusMode.update(document.hidden || !pageFocused);
  focusEnabled.addEventListener('change', () => {
    focusMode.setEnabled(focusEnabled.checked);
    focusNotice.textContent = focusEnabled.checked
      ? '專注作答模式已開啟。需要切到 Scratch 或查資料時，請先關閉。'
      : '專注作答模式已關閉，可自由切換視窗。';
    pageFocused = document.hasFocus();
    updateFocus();
  });
  window.addEventListener('blur', () => { pageFocused = false; updateFocus(); });
  window.addEventListener('focus', () => { pageFocused = true; updateFocus(); });
  document.addEventListener('visibilitychange', () => {
    pageFocused = document.hasFocus();
    updateFocus();
  });

  const says = {
    predict: '照積木的順序走一遍，把最後的結果填進去。', debug: '目標和程式對一對，點選寫錯的那一塊積木。', fix: '把寫錯的地方改好，再執行看看。',
    reverse: '結果已經知道了，把空格的數字推回來。', transfer: '把新情境的數字和條件，放進對的積木。', compare: '兩個程式各走一遍，選出能達成目標的。'
  };
  // 頁尾「現在要做」：依作答狀態指出下一個動作，畫面上永遠只有一件事要做。
  window.AdaptivePractice = {
    // 直接顯示指定難度和題型的新題；版面巡檢用來看遍每一種題目。
    show(level, kind) { round = newRound(level); newQuestion(kind); },
    task() {
      if (!stored) save(); // 學生走到這一步，看到題目就先記下來，重新整理不會換掉
      if (cleared) return null; // 已達標：頁尾只指向「下一步」，加練由學生自己決定
      if (round.resolved) return next.hidden ? null : { target: next, press: true, say: '看完說明，再做下一題。' };
      const say = round.wrong ? '看清楚提示，改一個地方，再檢查一次。' : says[current.kind];
      const all = fields(), reply = response(), blank = current.input === 'pick' || current.input === 'choice' ? reply === '' && all[0] : all.find(field => !field.value.trim());
      if (blank) return { say, target: current.input === 'pick' ? programs.querySelector('ol') : blank.closest('.practice-choice') ? choices : blank, label: { pick: '點選寫錯的積木', choice: '選擇答案', number: '填寫答案', edit: blank.tagName === 'SELECT' ? '選一塊積木' : '填數字' }[current.input] };
      if (JSON.stringify(reply) === lastTry) return { say, target: current.input === 'edit' ? programs.querySelector('[data-answer], [data-move]:not(:disabled)') : current.input === 'pick' ? programs.querySelector('ol') : all[0].closest('.practice-choice') ? choices : all[0], label: current.input !== 'edit' ? '改選答案' : current.panels[0].move ? '移動積木' : '修改程式' };
      return { target: check, press: true, say };
    }
  };

  newQuestion();
  // 本課紀錄由 lesson-route.js 保管，等它載入後再接著上次的進度。
  document.addEventListener('DOMContentLoaded', () => {
    const saved = store()?.read('practice');
    if (!saved || !Array.isArray(saved.done)) return;
    const back = restoreRound(saved);
    round = back.round;
    seen = saved.seen && typeof saved.seen === 'object' ? saved.seen : {};
    stored = true;
    extra = saved.extra === true;
    // 加練到一半重新整理：本課仍然是已達標。
    if (saved.cleared === true || store().finished?.('#adaptive-practice')) {
      cleared = true;
      section.setAttribute('data-lesson-activity', '');
      if (!passed(round)) extra = true;
    }
    if (passed(round)) { round = { ...round, resolved: true }; finish(); showDone(true); showStatus(); return; }
    const item = back.seed ? createQuestion(page, round.level, seeded(back.seed), undefined, round.kind, { avoid: [back.avoid].filter(Boolean) }) : null;
    if (!item) { newQuestion(); return; }
    ({ seed, avoid } = back);
    showQuestion(item);
  });
})();
