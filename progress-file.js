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
  const studentKey = 'unforte-student-v1', aiKey = 'unforte:ai:v1';
  const limits = { className: 16, seat: 4, name: 32 };
  const cleanStudent = value => Object.fromEntries(Object.entries(limits).map(([key, max]) => [key, String(value?.[key] ?? '').normalize('NFKC').trim().slice(0, max)]));
  const isComplete = student => Object.values(student).every(Boolean);
  const plainName = value => String(value ?? '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const seatNumber = value => value.replace(/^0+(?=\d)/, '');
  const samePerson = (a, b) => plainName(a.className) === plainName(b.className) && seatNumber(a.seat) === seatNumber(b.seat) && plainName(a.name) === plainName(b.name);
  const describe = student => `${student.className} 班 ${student.seat} 號 ${student.name}`.replace(/班 班/, '班');
  const registered = () => { const student = cleanStudent(parse(read(studentKey))); return isComplete(student) ? student : null; };
  function knownStudent() {
    const saved = registered();
    if (saved) return saved;
    const python = readPython()?.student, game = readGame()?.student;
    return cleanStudent(isRecord(python) && python.name ? python : { className: game?.className, name: game?.name });
  }

  // CodeGame 依「班級＋學號」分開存每位學生；只拿目前這一位的，不帶走其他同學的紀錄。
  const gameStudentKey = 'codegame.student.v1', gameRecordKey = student => 'codegame.codehour.v1:' + JSON.stringify([student.className, student.studentId]);
  const isGameStudent = value => ['name', 'studentId', 'className'].every(key => typeof value?.[key] === 'string' && value[key].trim());
  // 還沒填資料就開始玩的紀錄，存在 CodeGame 的訪客代號（codegame/lightbot.js 的 guest）。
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
      left.push(`${label} 目前是「${owner}」的紀錄，沒有放進來。`);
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
    link.download = `unforte-progress-${label}-${stamp}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    try { localStorage.setItem(studentKey, JSON.stringify(student)); } catch { /* 下次再填一次。 */ }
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
    const other = Boolean(known && current && !samePerson(known, current));
    const replaces = other ? hasAny() : lessons.some(([name]) => readLesson(name)) || Boolean(python && readPython()) || Boolean(game && Object.keys(game.entries).some(key => key !== gameStudentKey && read(key)));
    return { lessons, game, python, skipped, summary, student: known, current, other, replaces, finished,
      owner: known ? describe(known) : game?.student.name || inFile?.student?.name || '沒有記錄姓名（舊版的檔案）',
      savedAt: Number.isNaN(time.getTime()) ? '' : time.toLocaleString('zh-TW', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) };
  }
  // 清掉目前這位學生的紀錄。CodeGame 依學號分開存，只登出，不刪除已登記同學的紀錄。
  function clearStudent() {
    for (const name of allLessons) localStorage.removeItem(prefix + folder + name);
    if (!usesChromeSync()) localStorage.removeItem('pythonlab-v1');
    localStorage.removeItem(gameStudentKey);
    localStorage.removeItem(guestKey);
    localStorage.removeItem(studentKey);
    // AI 判讀只留班級通行碼；匿名代號換一組，才不會和上一位算成同一個人。
    const ai = parse(read(aiKey));
    if (ai) localStorage.setItem(aiKey, JSON.stringify(ai.code ? { code: ai.code } : {}));
  }
  // 通知其他分頁裡的課程、CodeGame、Python Lab 重新載入，才不會又存回舊的紀錄。
  const announce = () => localStorage.setItem('unforte-progress-restored', String(Date.now()));

  // 讀回。檔案是另一位學生的，就把上一位的課程進度整個換掉，不讓兩個人的混在一起。
  function apply({ lessons, game, python, skipped, summary, student, other }) {
    if (other) clearStudent();
    for (const [name, record] of lessons) localStorage.setItem(prefix + folder + name, JSON.stringify(record));
    if (game) for (const [key, value] of Object.entries(game.entries)) localStorage.setItem(key, value);
    if (python) localStorage.setItem('pythonlab-v1', JSON.stringify(python));
    if (student) localStorage.setItem(studentKey, JSON.stringify(student));
    announce();
    return `已讀回 ${summary}，可以繼續闖關。${skipped}`;
  }

  /* ----- 對話框：下載前確認是誰的，讀回前確認內容 ----- */
  const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const style = `.progress-dialog { width: min(30rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); overflow: auto; box-sizing: border-box; margin: auto; padding: 1.25rem; border: 0; border-radius: 1rem; background: #fff; color: #172033; font: inherit; line-height: 1.6; box-shadow: 0 1.5rem 4rem #17203355; }
.progress-dialog::backdrop { background: #17203370; }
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
  function ask(content, accept) {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'progress-dialog';
      dialog.setAttribute('aria-labelledby', 'progress-dialog-title');
      dialog.innerHTML = `<style>${style}</style><form method="dialog" novalidate>${content}</form>`;
      dialog.querySelector('form').addEventListener('submit', event => { if (event.submitter?.value === 'ok' && !accept(dialog)) event.preventDefault(); });
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close('cancel')); // 不是送出鈕，按 Enter 才不會變成取消
      dialog.addEventListener('close', () => { dialog.remove(); resolve(dialog.returnValue === 'ok'); });
      document.body.append(dialog);
      dialog.showModal();
    });
  }
  const actions = label => `<div class="progress-dialog__actions"><button type="button" data-cancel>取消</button><button type="submit" value="ok">${label}</button></div>`;

  async function download() {
    if (!hasAny()) return nothingYet;
    const known = knownStudent(), before = registered();
    const field = (key, label, extra) => `<label>${label}<input type="text" data-student="${key}" value="${escape(known[key])}" maxlength="${limits[key]}" autocomplete="off" required ${extra}></label>`;
    let warned = '', student;
    const agreed = await ask(`<h2 id="progress-dialog-title">這是誰的進度？</h2>
      <p>確認是你自己的資料，再按「下載」。</p>
      ${field('className', '班級', 'placeholder="例如 801"')}${field('seat', '座號', 'inputmode="numeric" placeholder="例如 05"')}${field('name', '姓名', '')}
      <p class="progress-dialog__warn" role="alert"></p>${actions('下載')}`, dialog => {
      student = cleanStudent(Object.fromEntries([...dialog.querySelectorAll('[data-student]')].map(input => [input.dataset.student, input.value])));
      const empty = [...dialog.querySelectorAll('[data-student]')].find(input => !student[input.dataset.student]);
      const warn = dialog.querySelector('.progress-dialog__warn');
      if (empty) { warn.textContent = '班級、座號、姓名都要填。'; empty.focus(); return false; }
      // 和上次登記的人不同：可能是打錯，也可能拿到別人的紀錄，再確認一次。
      if (before && !samePerson(before, student) && warned !== describe(student)) {
        warned = describe(student);
        warn.textContent = `這臺電腦的紀錄登記的是 ${describe(before)}。如果只是資料打錯，再按一次「下載」。如果那不是你，請按「取消」。`;
        return false;
      }
      return true;
    });
    return agreed ? save(student) : '已取消，沒有下載。';
  }

  // 讀回：回傳 { done, message }；檔案不對或取消時，不會改動原本的紀錄。
  async function restore(file) {
    try {
      if (file.size > maxFileSize) throw new Error('檔案太大，請選「unforte-progress」開頭的檔案。');
      const found = inspect(await file.text());
      const row = (label, value) => value ? `<dt>${label}</dt><dd>${escape(value)}</dd>` : '';
      const warning = found.other ? `這臺電腦現在是 ${describe(found.current)} 的紀錄。讀回後會換成檔案裡的這一位，原本的課程進度會消失。${found.replaces ? '需要保留的話，先取消，再下載一份。' : ''}`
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
  async function switchStudent() {
    const known = registered();
    if (!hasAny() && !known) return { done: false, message: '這臺電腦沒有上一位的紀錄，可以直接開始。' };
    const synced = usesChromeSync(), work = synced ? null : readPython();
    const summary = listing(Object.keys(readLessons()).length, readGame(), work);
    const row = (label, value) => value ? `<dt>${label}</dt><dd>${escape(value)}</dd>` : '';
    const agreed = await ask(`<h2 id="progress-dialog-title">換下一位使用？</h2>
      <dl>${row('目前是', known ? describe(known) : '還沒登記姓名的紀錄')}${row('會清除', summary || '登記的姓名')}</dl>
      <p class="progress-dialog__warn">清除後找不回來。上一位還沒下載的話，先按「取消」，再按「下載進度檔」。</p>
      <label class="progress-dialog__check"><input type="checkbox" data-saved> 上一位已經下載，或不需要這份紀錄</label>
      <p class="progress-dialog__warn" role="alert" data-alert></p>${actions('清除，換我使用')}`, dialog => {
      const box = dialog.querySelector('[data-saved]');
      if (box.checked) return true;
      dialog.querySelector('[data-alert]').textContent = '先確認上一位的紀錄，再勾選。';
      box.focus();
      return false;
    });
    if (!agreed) return { done: false, message: '已取消，原本的紀錄沒有改變。' };
    try { clearStudent(); announce(); } catch { return { done: false, message: '無法清除紀錄，請確認瀏覽器允許儲存資料。' }; }
    return { done: true, message: `已清除上一位的紀錄，可以從第一課開始，或讀回你的進度檔。${synced ? 'Python Lab 正在使用 Chrome 同步，請先登出上一位的 Chrome 帳號。' : ''}` };
  }

  window.ProgressFile = { download, restore, switchStudent, readLesson, save, inspect, apply, clearStudent };
})();
