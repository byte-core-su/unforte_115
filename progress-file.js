'use strict';

// 進度檔：把這個瀏覽器裡 12 課、CodeGame 和 Python Lab 的紀錄存成一個檔案，下次再讀回。
// 課程總覽和 Python Lab 的「設定」共用。
(() => {
  const prefix = 'unforte:lesson:v1:';
  const lessonFile = /^1150[78]0[1-6]\.html$/;
  const allLessons = ['7', '8'].flatMap(grade => [1, 2, 3, 4, 5, 6].map(lesson => `1150${grade}0${lesson}.html`));
  const maxFileSize = 2000000;
  // 以這支程式的位置為準，從 pythonlab/ 裡開啟時也找得到各課的紀錄。
  const folder = new URL('.', document.currentScript.src).pathname;
  const isRecord = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const parse = text => { try { const value = JSON.parse(text); return isRecord(value) ? value : null; } catch { return null; } };
  const readLesson = file => { try { return parse(localStorage.getItem(prefix + folder + file)); } catch { return null; } };

  // CodeGame：讀回時只收這兩類鍵，內容由 CodeGame 自己再驗證。
  const gameKey = key => key === 'codegame.student.v1' || key.startsWith('codegame.codehour.v1:');
  function readGame() {
    try { return Object.fromEntries(Object.keys(localStorage).filter(gameKey).map(key => [key, localStorage.getItem(key)])); } catch { return {}; }
  }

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

  // 下載：回傳要給學生看的一句話。
  function download() {
    const lessons = Object.fromEntries(allLessons.flatMap(file => { const record = readLesson(file); return record ? [[file, record]] : []; }));
    const count = Object.keys(lessons).length, game = readGame(), python = readPython();
    if (!count && !Object.keys(game).length && !python) return '目前還沒有紀錄可以下載。先完成一個步驟再來。';
    const blob = new Blob([JSON.stringify({ type: 'unforte-progress', version: 1, savedAt: new Date().toISOString(), lessons, game, ...(python ? { python } : {}) })], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    const now = new Date();
    const stamp = [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()].map(part => String(part).padStart(2, '0')).join('');
    link.download = `unforte-progress-${stamp}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return `已下載 ${listing(count, Object.keys(game).length, python)}。請存到隨身碟或自己的雲端硬碟。`;
  }

  // 讀回：回傳 { done, message }；檔案不對時不會改動原本的紀錄。
  async function restore(file) {
    try {
      if (file.size > maxFileSize) throw new Error('檔案太大，請選「unforte-progress」開頭的檔案。');
      let data;
      try { data = JSON.parse(await file.text()); } catch { throw new Error('讀不懂這個檔案，請選「unforte-progress」開頭的檔案。'); }
      if (data?.type !== 'unforte-progress' || data.version !== 1 || !isRecord(data.lessons)) throw new Error('這不是闖關進度檔，請重新選擇。');
      const lessons = Object.entries(data.lessons).filter(([name, record]) => lessonFile.test(name) && isRecord(record));
      const game = Object.entries(isRecord(data.game) ? data.game : {}).filter(([key, value]) => gameKey(key) && typeof value === 'string');
      const inFile = hasWork(cleanPython(data.python)) ? cleanPython(data.python) : null;
      // 已用 Chrome 同步的電腦以同步區為準，不用檔案蓋掉。
      const python = inFile && !usesChromeSync() ? inFile : null;
      const skipped = inFile && !python ? 'Python Lab 正在使用 Chrome 同步，沒有取代。' : '';
      if (!lessons.length && !game.length && !python) throw new Error(skipped || '檔案裡沒有課程紀錄。');
      const current = readGame();
      const replaced = lessons.some(([name]) => readLesson(name)) || game.some(([key]) => Object.hasOwn(current, key)) || Boolean(python && readPython());
      if (replaced && !window.confirm('這臺電腦已經有闖關紀錄，要用進度檔取代嗎？')) return { done: false, message: '已取消，原本的紀錄沒有改變。' };
      for (const [name, record] of lessons) localStorage.setItem(prefix + folder + name, JSON.stringify(record));
      for (const [key, value] of game) localStorage.setItem(key, value);
      if (python) localStorage.setItem('pythonlab-v1', JSON.stringify(python));
      // 通知其他分頁裡的 CodeGame、Python Lab 重新載入，才不會又存回舊的紀錄。
      localStorage.setItem('unforte-progress-restored', String(Date.now()));
      return { done: true, message: `已讀回 ${listing(lessons.length, game.length, python)}，可以繼續闖關。${skipped}` };
    } catch (error) {
      return { done: false, message: error.name === 'Error' ? error.message : '無法寫入紀錄，請確認瀏覽器允許儲存資料。' };
    }
  }

  window.ProgressFile = { download, restore, readLesson };
})();
