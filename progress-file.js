'use strict';

// 進度檔：把目前這位學生在 12 課、CodeGame 和 Python Lab 的紀錄存成一個檔案，下次再讀回。
// 檔案只存一個人的資料，並記下班級、座號、姓名；讀回前先讓學生確認是不是自己的。
// 課程總覽和 Python Lab 的「設定」共用。資料只在這臺電腦和檔案裡，不會傳到網路。
(() => {
  const prefix = 'unforte:lesson:v1:';
  const lessonFile = /^1150[78]0[1-6]\.html$/;
  const allLessons = ['7', '8'].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));
  const maxFileSize = 2000000;
  // 以這支程式的位置為準，從 pythonlab/ 裡開啟時也找得到各課的紀錄。
  const folder = new URL('.', document.currentScript.src).pathname;
  const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const parse = text => { try { const value = JSON.parse(text); return isRecord(value) ? value : null; } catch { return null; } };
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const readLesson = file => { try { return parse(localStorage.getItem(prefix + folder + file)); } catch { return null; } };

  // 學生身分：三個地方都可能填過，以最近在進度檔或完成證明填的為準。
  const studentKey = 'unforte-student-v1';
  const limits = { className: 16, seat: 4, name: 32 };
  const cleanStudent = value => Object.fromEntries(Object.entries(limits).map(([key, max]) => [key, String(value?.[key] ?? '').normalize('NFKC').trim().slice(0, max)]));
  const isComplete = student => Object.values(student).every(Boolean);
  const plainName = value => String(value ?? '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const seatNumber = value => value.replace(/^0+(?=\d)/, '');
  const samePerson = (a, b) => plainName(a.className) === plainName(b.className) && seatNumber(a.seat) === seatNumber(b.seat) && plainName(a.name) === plainName(b.name);
  const describe = student => isComplete(student) ? `${student.className} 班 ${student.seat} 號 ${student.name}`.replace(/班 班/, '班') : '還沒登記姓名';
  // 畫面上只讓本人認得出來：中間的字換成○，下一位使用的人看不到完整姓名。
  const hideName = value => { const letters = [...String(value ?? '').trim()]; return letters.length < 2 ? letters.join('') : letters.length === 2 ? `${letters[0]}○` : `${letters[0]}${'○'.repeat(Math.min(letters.length - 2, 3))}${letters.at(-1)}`; };
  const hint = student => describe({ ...student, name: hideName(student.name) });
  const registered = () => { const student = cleanStudent(parse(read(studentKey))); return isComplete(student) ? student : null; };
  // 填的資料和這臺電腦登記的不是同一位：先說明，同一份資料再按一次才繼續。回傳要給學生看的話，沒有問題時是空字串。
  let warned = '';
  function identityWarning(value) {
    const student = cleanStudent(value), before = registered();
    if (!before || samePerson(before, student) || warned === describe(student)) return '';
    warned = describe(student);
    return `這臺電腦的紀錄登記的是 ${hint(before)}。如果只是資料打錯，再按一次。如果那不是你，這不是你的紀錄，請到課程總覽按「換人使用」。`;
  }
  function register(value) {
    const student = cleanStudent(value);
    if (isComplete(student)) try { localStorage.setItem(studentKey, JSON.stringify(student)); } catch { /* 下次再填一次。 */ }
  }
  function knownStudent() {
    const saved = registered();
    if (saved) return saved;
    const python = readPython()?.student, game = readGame()?.student;
    return cleanStudent(isRecord(python) && python.name ? python : { className: game?.className, name: game?.name });
  }

  // CodeGame 依「班級＋學號」分開存每位學生；只拿目前這一位的，不帶走其他同學的紀錄。
  const gameStudentKey = 'codegame.student.v1', gameRecordKey = student => 'codegame.codehour.v1:' + JSON.stringify([student.className, student.studentId]);
  const isGameStudent = value => ['name', 'studentId', 'className'].every(key => typeof value?.[key] === 'string' && value[key].trim());
  // 還沒填資料就開始玩的紀錄，存在 CodeGame 的訪客代號（codegame/game.js 的 guest）。
  const guestKey = gameRecordKey({ className: '11501', studentId: '1510100' });
  const hasPlayed = record => Object.values(isRecord(record?.levels) ? record.levels : {}).some(level => level?.completed === true || level?.attempts > 0);
  function gameFrom(get) {
    const student = parse(get(gameStudentKey));
    if (!isGameStudent(student)) return hasPlayed(parse(get(guestKey))) ? { student: { name: '', className: '' }, entries: { [guestKey]: get(guestKey) } } : null;
    const key = gameRecordKey(student), text = get(key);
    return parse(text) ? { student, entries: { [gameStudentKey]: JSON.stringify(student), [key]: text } } : null;
  }
  const readGame = () => gameFrom(read);

  // Python Lab：開過頁面就會存一份空紀錄，有寫過東西才算。
  const pythonParts = ['drafts', 'completed', 'reflections', 'timings', 'certificates', 'student', 'steps', 'recent'];
  const usesChromeSync = () => localStorage.getItem('pythonlab-storage-mode') === 'chrome';
  const hasWork = record => ['drafts', 'completed', 'reflections', 'certificates', 'steps'].some(part => Object.values(isRecord(record?.[part]) ? record[part] : {}).some(value => isRecord(value) ? Object.keys(value).length > 0 : Boolean(value)));
  const single = ['reflections', 'student', 'recent']; // 其他部分都是「單元 → 物件」，壞掉的單元直接略過
  const cleanPython = record => Object.fromEntries(pythonParts.filter(part => isRecord(record?.[part])).map(part => [part,
    single.includes(part) ? record[part] : Object.fromEntries(Object.entries(record[part]).filter(([, value]) => isRecord(value)))]));
  function readPython() {
    try {
      const record = cleanPython(parse(localStorage.getItem(usesChromeSync() ? 'pythonlab-chrome-v1' : 'pythonlab-v1')));
      return hasWork(record) ? record : null;
    } catch { return null; }
  }

  const listing = (lessons, game, python) => [lessons && `${lessons} 課的進度`, game && 'CodeGame 紀錄', python && 'Python Lab 紀錄'].filter(Boolean).join('、');
  const readLessons = () => Object.fromEntries(allLessons.flatMap(file => { const record = readLesson(file); return record ? [[file, record]] : []; }));

  // 整理要存的內容。別人的 CodeGame 或 Python Lab 紀錄不放進來，並說明原因。
  function collect(student) {
    const lessons = readLessons(), left = [];
    const pick = (label, record, owner) => {
      if (!record) return null;
      if (!plainName(owner) || plainName(owner) === plainName(student.name)) return record;
      left.push(`${label} 目前是「${hideName(owner)}」的紀錄，沒有放進來。`);
      return null;
    };
    const saved = readGame(), work = readPython();
    const game = pick('CodeGame', saved, saved?.student.name), python = pick('Python Lab', work, work?.student?.name);
    return { lessons, game, python, left: left.join(''), summary: listing(Object.keys(lessons).length, game, python) };
  }
  const nothingYet = '目前還沒有紀錄可以下載。先完成一個步驟再來。';
  const hasAny = () => Boolean(Object.keys(readLessons()).length || readGame() || readPython());

  // 存檔：回傳要給學生看的一句話。
  function save(value) {
    const student = cleanStudent(value), { lessons, game, python, left, summary } = collect(student);
    if (!summary) return left || nothingYet;
    const now = new Date();
    const blob = new Blob([JSON.stringify({ type: 'unforte-progress', version: 1, savedAt: now.toISOString(), student, lessons, game: game?.entries || {}, ...(python ? { python } : {}) })], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, '0')).join('');
    const label = [student.className, student.seat].map(part => part.replace(/[^\p{L}\p{N}]/gu, '')).filter(Boolean).join('-');
    link.download = `${['unforte-progress', label, stamp].filter(Boolean).join('-')}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    register(student);
    return `已下載 ${describe(student)} 的紀錄：${summary}。請存到隨身碟或自己的雲端硬碟。${left}`;
  }

  // 檢查檔案，整理成可以先給學生看的內容；檔案不對時丟出說明。
  function inspect(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('讀不懂這個檔案，請選「unforte-progress」開頭的檔案。'); }
    if (data?.type !== 'unforte-progress' || data.version !== 1 || !isRecord(data.lessons)) throw new Error('這不是闖關進度檔，請重新選擇。');
    const lessons = Object.entries(data.lessons).filter(([name, record]) => lessonFile.test(name) && isRecord(record));
    // 舊版檔案可能混有其他同學的 CodeGame 紀錄，只取檔案登記的那一位。
    const game = gameFrom(key => isRecord(data.game) && Object.hasOwn(data.game, key) && typeof data.game[key] === 'string' ? data.game[key] : null);
    const inFile = hasWork(cleanPython(data.python)) ? cleanPython(data.python) : null;
    // 已用 Chrome 同步的電腦以同步區為準，不用檔案蓋掉。
    const python = inFile && !usesChromeSync() ? inFile : null;
    const skipped = inFile && !python ? 'Python Lab 正在使用 Chrome 同步，沒有取代。' : '';
    const summary = listing(lessons.length, game, python);
    if (!summary) throw new Error(skipped || '檔案裡沒有課程紀錄。');
    const student = cleanStudent(data.student), time = new Date(data.savedAt);
    const known = isComplete(student) ? student : null, current = registered();
    const finished = lessons.filter(([, record]) => record.route?.finished === true).length;
    // 兩邊都登記過，而且是同一位，才接著原本的紀錄；認不出是誰的就整份換掉，不讓兩個人的混在一起。
    const other = !(known && current && samePerson(known, current));
    const replaces = other ? hasAny() : lessons.some(([name]) => readLesson(name)) || Boolean(python && readPython()) || Boolean(game && Object.keys(game.entries).some(key => key !== gameStudentKey && read(key)));
    return { lessons, game, python, skipped, summary, student: known, current, other, replaces, finished,
      owner: known ? describe(known) : game?.student.name || inFile?.student?.name || '沒有記錄姓名（舊版的檔案）',
      savedAt: Number.isNaN(time.getTime()) ? '' : time.toLocaleString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) };
  }
  // 清掉目前這位學生的紀錄，包含他的 CodeGame 關卡。CodeGame 依學號分開存，其他同學的不動。
  function clearStudent() {
    const player = parse(read(gameStudentKey));
    if (isGameStudent(player)) localStorage.removeItem(gameRecordKey(player));
    for (const name of allLessons) localStorage.removeItem(prefix + folder + name);
    if (!usesChromeSync()) localStorage.removeItem('pythonlab-v1');
    localStorage.removeItem(gameStudentKey);
    localStorage.removeItem(guestKey);
    localStorage.removeItem(studentKey);
    localStorage.removeItem(activeKey);
  }
  // 通知其他分頁裡的課程、CodeGame、Python Lab 重新載入，才不會又存回舊的紀錄。
  const announce = () => localStorage.setItem('unforte-progress-restored', String(Date.now()));

  // 讀回。不能確定是同一位學生，就把原本的課程進度整個換掉，不讓兩個人的混在一起。
  function apply({ lessons, game, python, skipped, summary, student, other }) {
    if (other) clearStudent();
    for (const [name, record] of lessons) localStorage.setItem(prefix + folder + name, JSON.stringify(record));
    if (game) for (const [key, value] of Object.entries(game.entries)) localStorage.setItem(key, value);
    if (python) localStorage.setItem('pythonlab-v1', JSON.stringify(python));
    if (student) localStorage.setItem(studentKey, JSON.stringify(student));
    announce();
    claim();
    return `已讀回 ${summary}，可以繼續闖關。${skipped}`;
  }

  /* ----- 這份紀錄是誰的：開新分頁，或電腦閒置一段時間後，先確認是同一位學生才能繼續 ----- */
  const activeKey = 'unforte-last-active-v1', ownerKey = 'unforte-owner-ok', idleLimit = 8 * 60 * 1000;
  const lastActive = () => Number(read(activeKey)) || 0;
  let touched = 0;
  function touch() {
    if (Date.now() - touched < 5000) return;
    touched = Date.now();
    try { localStorage.setItem(activeKey, String(touched)); } catch { /* 無法儲存時沒有紀錄可以混用。 */ }
  }
  const claimed = () => { try { return sessionStorage.getItem(ownerKey) === '1'; } catch { return true; } };
  function claim() { touched = 0; touch(); try { sessionStorage.setItem(ownerKey, '1'); } catch { /* 同上。 */ } }
  const teaching = () => { try { return /[?&](teacher=1|route=all)\b/.test(location.search) || sessionStorage.getItem('unforte115:teacher-demo') === '1'; } catch { return false; } };
  // 要不要先問：有紀錄，而且這個分頁還沒確認過，或已經閒置太久。
  const shouldAsk = () => hasAny() && (!claimed() || Date.now() - lastActive() > idleLimit);

  /* ----- 對話框：下載前確認是誰的，讀回前確認內容 ----- */
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const style = `.progress-dialog { width: min(30rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; box-sizing: border-box; margin: auto; padding: 1.25rem; border: 0; border-radius: 1rem; background: #fff; color: #172033; font: inherit; line-height: 1.6; box-shadow: 0 1.5rem 4rem #17203355; }
.progress-dialog::backdrop { background: #17203370; }
.progress-dialog[data-private]::backdrop { background: #172033; }
.progress-dialog h2 { margin: 0 0 .5rem; font-size: 1.3rem; font-weight: 800; }
.progress-dialog p { margin: .5rem 0; }
.progress-dialog label { display: grid; gap: .25rem; margin: .65rem 0; font-weight: 700; }
.progress-dialog input { box-sizing: border-box; width: 100%; min-height: 2.75rem; padding: .5rem .65rem; border: 1px solid #94a3b8; border-radius: .5rem; background: #fff; color: inherit; font: inherit; }
.progress-dialog .progress-dialog__check { display: flex; align-items: center; gap: .6rem; min-height: 2.75rem; } .progress-dialog .progress-dialog__check input { flex: none; width: 1.3rem; min-height: 1.3rem; }
.progress-dialog dl { display: grid; grid-template-columns: auto 1fr; gap: .35rem .9rem; margin: .75rem 0; padding: .8rem 1rem; border-radius: .7rem; background: #eef6f8; }
.progress-dialog dt { color: #475569; } .progress-dialog dd { margin: 0; font-weight: 700; overflow-wrap: anywhere; }
.progress-dialog__warn { padding: .6rem .8rem; border-radius: .6rem; background: #fff4d6; color: #78350f; font-weight: 700; } .progress-dialog__warn:empty { display: none; }
.progress-dialog__actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .6rem; margin-top: 1rem; }
.progress-dialog button { min-height: 2.75rem; padding: .45rem 1rem; border: 1px solid #0e6677; border-radius: .6rem; background: #fff; color: #0e6677; font: inherit; font-weight: 700; cursor: pointer; }
.progress-dialog button[value="ok"] { background: #0e6677; color: #fff; }`;
  // required：一定要選一個按鈕，按 Esc 不會關掉。hide：還不確定是不是本人，後面的畫面先遮住。
  function ask(content, accept, { required = false, hide = required } = {}) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'progress-dialog';
      dialog.setAttribute('aria-labelledby', 'progress-dialog-title');
      dialog.toggleAttribute('data-private', hide);
      dialog.innerHTML = `<style>${style}</style><form method="dialog" novalidate>${content}</form>`;
      dialog.querySelector('form').addEventListener('submit', event => { if (event.submitter?.value === 'ok' && !accept(dialog)) event.preventDefault(); });
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close('cancel')); // 不是送出鈕，按 Enter 才不會變成取消
      if (required) dialog.addEventListener('cancel', event => event.preventDefault());
      dialog.addEventListener('close', () => {
        if (required && !dialog.returnValue) { dialog.showModal(); return; } // 連按兩次 Esc 時，瀏覽器會直接關掉
        dialog.remove();
        resolve(dialog.returnValue === 'ok');
      });
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  const actions = label => `<div class="progress-dialog__actions"><button type="button" data-cancel>取消</button><button type="submit" value="ok">${label}</button></div>`;

  async function download() {
    if (!hasAny()) return nothingYet;
    const known = knownStudent();
    const field = (key, label, extra) => `<label>${label}<input type="text" data-student="${key}" value="${escape(known[key])}" maxlength="${limits[key]}" autocomplete="off" required ${extra}></label>`;
    let student;
    warned = '';
    const agreed = await ask(`<h2 id="progress-dialog-title">這是誰的進度？</h2>
      <p>確認是你自己的資料，再按「下載」。</p>
      ${field('className', '班級', 'placeholder="例如 801"')}${field('seat', '座號', 'inputmode="numeric" placeholder="例如 05"')}${field('name', '姓名', '')}
      <p class="progress-dialog__warn" role="alert"></p>${actions('下載')}`, dialog => {
      student = cleanStudent(Object.fromEntries([...dialog.querySelectorAll('[data-student]')].map(input => [input.dataset.student, input.value])));
      const empty = [...dialog.querySelectorAll('[data-student]')].find(input => !student[input.dataset.student]);
      const warn = dialog.querySelector('.progress-dialog__warn');
      if (empty) { warn.textContent = '班級、座號、姓名都要填。'; empty.focus(); return false; }
      // 和上次登記的人不同：可能是打錯，也可能拿到別人的紀錄，再確認一次。
      const message = identityWarning(student);
      if (message) warn.textContent = message;
      return !message;
    });
    return agreed ? save(student) : '已取消，沒有下載。';
  }

  // 讀回：回傳 { done, message }；檔案不對或取消時，不會改動原本的紀錄。
  async function restore(file) {
    try {
      if (file.size > maxFileSize) throw new Error('檔案太大，請選「unforte-progress」開頭的檔案。');
      const found = inspect(await file.text());
      const row = (label, value) => value ? `<dt>${label}</dt><dd>${escape(value)}</dd>` : '';
      const warning = found.other ? found.replaces || found.current ? `這臺電腦現在是${found.current ? ` ${hint(found.current)} 的紀錄` : '一份還沒登記姓名的紀錄'}。讀回後會整份換成檔案裡的，原本的課程進度會消失。${found.replaces ? '需要保留的話，先取消，再下載一份。' : ''}` : ''
        : found.replaces ? '這臺電腦已經有這些紀錄，讀回後會換成檔案裡的內容。' : '';
      const agreed = await ask(`<h2 id="progress-dialog-title">這是你的進度檔嗎？</h2>
        <dl>${row('學生', found.owner)}${row('儲存時間', found.savedAt)}${row('內容', found.summary)}${row('完成', found.finished ? `${found.finished} 課` : '')}</dl>
        <p class="progress-dialog__warn">${escape(warning)}</p>${actions('讀回')}`, () => true);
      return agreed ? { done: true, message: apply(found) } : { done: false, message: '已取消，原本的紀錄沒有改變。' };
    } catch (error) {
      return { done: false, message: error.name === 'Error' ? error.message : '無法寫入紀錄，請確認瀏覽器允許儲存資料。' };
    }
  }

  // 換人使用：共用電腦沒有還原卡時，下一位從空白開始。回傳 { done, message }。
  // 這裡不提供下載：存檔要由本人在離開前做。stranger 是剛回答「不是我」的人。
  async function switchStudent({ stranger = false } = {}) {
    const known = registered();
    if (!hasAny() && !known) return { done: false, message: '這臺電腦沒有上一位的紀錄，可以直接開始。' };
    const synced = usesChromeSync(), work = synced ? null : readPython();
    const summary = listing(Object.keys(readLessons()).length, readGame(), work);
    const row = (label, value) => value ? `<dt>${label}</dt><dd>${escape(value)}</dd>` : '';
    const agreed = await ask(`<h2 id="progress-dialog-title">換下一位使用？</h2>
      <dl>${row('目前是', known ? hint(known) : '還沒登記姓名的紀錄')}${row('會清除', summary || '登記的姓名')}</dl>
      <p class="progress-dialog__warn">清除後找不回來。${stranger ? '不確定上一位有沒有存檔時，先請老師來看。' : '是你的紀錄，而且還沒存檔，就先按「取消」，再按「下載進度檔」。'}</p>
      <label class="progress-dialog__check"><input type="checkbox" data-saved> ${stranger ? '上一位已經存檔，或老師說可以清除' : '已經存檔，或不需要這份紀錄'}</label>
      <p class="progress-dialog__warn" role="alert" data-alert></p>${actions('清除，換我使用')}`, dialog => {
      const box = dialog.querySelector('[data-saved]');
      if (box.checked) return true;
      dialog.querySelector('[data-alert]').textContent = '先確認紀錄已經存檔，再勾選。';
      box.focus();
      return false;
    }, { hide: stranger });
    if (!agreed) return { done: false, message: '已取消，原本的紀錄沒有改變。' };
    try { clearStudent(); announce(); claim(); } catch { return { done: false, message: '無法清除紀錄，請確認瀏覽器允許儲存資料。' }; }
    return { done: true, message: `已清除上一位的紀錄，可以從第一課開始，或讀回你的進度檔。${synced ? 'Python Lab 正在使用 Chrome 同步，請先登出上一位的 Chrome 帳號。' : ''}` };
  }

  // 目前的紀錄是誰的、做過哪些課、上次什麼時候用：讓學生認得出是不是自己的。
  function ownerSummary() {
    const files = Object.keys(readLessons()), done = [['7', '七'], ['8', '八']].flatMap(([grade, name]) => {
      const numbers = files.filter(file => file[4] === grade).map(file => Number(file.slice(5, 7)));
      return numbers.length ? `${name}年級第 ${numbers.join('、')} 課` : [];
    });
    const content = [...done, readGame() && 'CodeGame', readPython() && 'Python Lab'].filter(Boolean).join('；');
    const time = lastActive();
    return { student: registered() ? hint(registered()) : hideName(knownStudent().name) || '還沒登記姓名', content, time: time ? new Date(time).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '' };
  }

  let asking = false;
  async function confirmOwner() {
    if (asking || !shouldAsk()) return;
    asking = true;
    const row = (label, value) => value ? `<dt>${label}</dt><dd>${escape(value)}</dd>` : '';
    try {
      for (;;) {
        const { student, content, time } = ownerSummary();
        const mine = await ask(`<h2 id="progress-dialog-title">這是你的紀錄嗎？</h2>
          <dl>${row('學生', student)}${row('做過', content)}${row('上次使用', time)}</dl>
          <p>選「不是我」，就會清除這份紀錄，從空白開始。</p>
          <div class="progress-dialog__actions"><button type="button" data-cancel>不是我，換我使用</button><button type="submit" value="ok">是我的，繼續</button></div>`, () => true, { required: true });
        if (mine) { claim(); return; }
        const { done } = await switchStudent({ stranger: true });
        if (!done) continue;
        // 這一頁還留著上一位的內容：每一頁都會聽這個通知，不再存回去並重新載入。
        window.dispatchEvent(new StorageEvent('storage', { key: 'unforte-progress-restored' }));
        return;
      }
    } finally { asking = false; }
  }
  // 沒有紀錄時直接開始；教師示範和嵌在別頁裡的畫面不問。
  function watchOwner() {
    if (teaching() || window.top !== window) return;
    if (!hasAny()) claim();
    confirmOwner();
    const active = () => { if (asking) return; if (shouldAsk()) confirmOwner(); else touch(); };
    for (const type of ['pointerdown', 'keydown', 'wheel']) document.addEventListener(type, active, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && shouldAsk()) confirmOwner(); });
    setInterval(() => { if (!document.hidden && shouldAsk()) confirmOwner(); }, 15000);
  }
  if (typeof document.addEventListener === 'function') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watchOwner);
    else watchOwner();
  }

  window.ProgressFile = { download, restore, switchStudent, readLesson, save, inspect, apply, clearStudent, identityWarning, register, ownerSummary, shouldAsk, claim };
})();
