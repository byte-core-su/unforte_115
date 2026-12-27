import { lessons, dictionary } from './course-data.js';
import { verificationTests } from './challenge-data.js';
import { retakes } from './retake-data.js';
import { migrateCompletion, earnedStars, awardTier } from './progress.js';
import { STEPS, CHALLENGE, stepOf, stepDone, unitDone, unitsDone, nextStep, nextPlace } from './unit-path.js';
import { explainError, timeoutGuide } from './error-guide.js';
import { compareOutput, visible } from './compare-output.js';
import { errors, extensions } from './helper-data.js';
import { characterInfo, parseCodePoint } from './encoding.js';
import { createLearningClock, formatDuration, normalizeStudent, validStudent, certificateRecord } from './learning-record.js';
import { mainAction, isBlank } from './operation-guide.js';
import { mountChromeSync } from './chrome-sync-client.js';
import { applySummary, positionOf, summaryOf } from './chrome-sync-extension/progress-core.js';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const localStorageKey = 'pythonlab-v1';
const syncStorageKey = 'pythonlab-chrome-v1';
let storageKey = localStorageKey;
const emptyState = () => ({ drafts: {}, completed: {}, reflections: {}, timings: {}, certificates: {}, student: {}, steps: {}, recent: null, localImported: false });
function readStoredState(key) {
  const state = emptyState();
  const saved = JSON.parse(localStorage.getItem(key) || 'null');
  for (const key of ['drafts', 'completed', 'reflections', 'timings', 'certificates', 'student', 'steps', 'recent']) {
    if (saved?.[key] && typeof saved[key] === 'object' && !Array.isArray(saved[key])) state[key] = saved[key];
  }
  state.localImported = saved?.localImported === true;
  state.completed = migrateCompletion(state.completed);
  return state;
}
// 教師示範從空白開始，紀錄只留在這一頁，不會讀到或改到這臺電腦上學生的紀錄。
const teacher = window.TeacherDemo.isOn();
let state = emptyState();
let canSave = true;
let chromeSync = null;
if (!teacher) try {
  if (localStorage.getItem('pythonlab-storage-mode') === 'chrome') storageKey = syncStorageKey;
  state = readStoredState(storageKey);
} catch { canSave = false; }
let learningClock = createLearningClock(state.timings);
let certificateLesson = null;
let certificateReturnFocus;
let currentLesson;
let currentStep = 'learn';
let worker;
let ready = false;
let busy = false;
let pending;
let loadTimer;
let runTimer;
let sequence = 0;
let runtimeMessage = 'Python 準備中…';
let runtimeState = 'loading';
let trace = null; // 逐行執行：{ steps, at, output, error, truncated, code }
let traceTimer;
const main = $('#main');
const attempts = new Map(); // 每一步最近一次執行和驗證的結果
const pad = id => String(id).padStart(2, '0');

/* ----- 進度與草稿 ----- */
const saveText = () => teacher ? '示範中，不會存檔' : canSave ? '已自動儲存' : '無法自動儲存，請下載程式';
let replaced = false; // 紀錄剛被進度檔取代：重新載入前不能再把舊的存回去
function save() {
  if (replaced) return;
  learningClock.checkpoint();
  if (!teacher) try { localStorage.setItem(storageKey, JSON.stringify(state)); canSave = true; }
  catch { canSave = false; }
  if (canSave) chromeSync?.schedule(state);
  const label = $('#save-state');
  if (label) label.textContent = saveText();
}
const steps = (id = currentLesson.id) => state.steps[id] ||= {};
const isPractice = key => !['learn', 'exit'].includes(key);
const draftKey = () => `${currentLesson.id}-${stepOf(currentStep).stage}`;
const baseActivity = () => currentLesson.activities[stepOf(currentStep).stage];
function getDraft() {
  const activity = baseActivity(), draft = state.drafts[draftKey()];
  return draft && typeof draft.code === 'string' ? draft : { code: activity.starter, input: activity.input };
}
const inRetake = () => currentStep === 'star1' && Boolean(getDraft().retake);
// 目前要做的題目：看過初階解答的學生改做換過條件的題目。
function currentActivity() {
  const base = baseActivity();
  return inRetake() ? { ...base, ...retakes[currentLesson.id], tier: 1 } : base;
}
const usesInput = activity => /\binput\s*\(/.test(activity.solution || '');
function patchDraft(patch) { state.drafts[draftKey()] = { ...getDraft(), ...patch }; save(); }
function capture() {
  if (!currentLesson || !$('#code')) return;
  const previous = getDraft(), code = $('#code').value, input = $('#stdin').value;
  if (previous.code === code && previous.input === input && state.drafts[draftKey()]) return;
  if (previous.code !== code || previous.input !== input) $('#feedback').hidden = true;
  state.drafts[draftKey()] = { ...previous, code, input };
  save();
}
const remember = patch => attempts.set(draftKey(), { ...attempts.get(draftKey()), ...patch });

/* ----- Python 執行環境 ----- */
const timeoutMessage = 'timeout';
function clearTimers() { clearTimeout(loadTimer); clearTimeout(runTimer); }
function cancelExecution(message = '已停止執行。草稿仍保留，可修改後重新執行。', restart = true) {
  clearTimers();
  worker?.terminate();
  worker = null;
  ready = false;
  busy = false;
  if (pending) { pending.reject(new Error(message)); pending = null; }
  if (restart && currentLesson) startWorker();
  else { runtimeState = 'idle'; runtimeMessage = '開啟單元後準備執行環境'; }
  updateRuntime();
}
function updateRuntime() {
  if (!$('#run')) return;
  $('#runtime-text').textContent = runtimeMessage;
  $('#runtime-text').dataset.state = runtimeState;
  $('#stop').hidden = !busy;
  $('#code').readOnly = busy;
  $('#stdin').readOnly = busy;
  for (const element of document.querySelectorAll('#reset-code, #use-input')) element.disabled = busy;
  updateGuide();
}
function startWorker() {
  if (worker) return;
  runtimeState = 'loading'; runtimeMessage = 'Python 準備中…';
  updateRuntime();
  try {
    const localWorker = new Worker(new URL('./python-worker.js', import.meta.url), { type: 'module' });
    worker = localWorker;
    const failLoad = message => {
      if (worker !== localWorker) return;
      clearTimers(); localWorker.terminate(); worker = null; ready = false; busy = false;
      runtimeState = 'error'; runtimeMessage = message;
      if (pending) { pending.reject(new Error(message)); pending = null; }
      updateRuntime();
    };
    loadTimer = setTimeout(() => failLoad('Python 載入逾時，請檢查網路後重試。草稿仍保留。'), 90000);
    localWorker.onmessage = ({ data }) => {
      if (worker !== localWorker) return;
      if (data.type === 'ready') {
        clearTimeout(loadTimer); ready = true;
        runtimeState = 'ready'; runtimeMessage = 'Python 可以用了'; updateRuntime();
      } else if (data.type === 'load-error') {
        failLoad('Python 尚未載入，請檢查網路後重試。');
      } else if (pending && data.id === pending.id) {
        clearTimeout(runTimer); busy = false;
        runtimeState = 'ready'; runtimeMessage = 'Python 可以用了';
        const request = pending; pending = null; updateRuntime();
        if (data.type === 'result') request.resolve(data.result);
        else {
          localWorker.terminate(); worker = null; ready = false;
          runtimeState = 'error'; runtimeMessage = '執行環境發生錯誤，請重新載入後再試。'; updateRuntime();
          request.reject(new Error(runtimeMessage));
        }
      }
    };
    localWorker.onerror = () => failLoad('執行環境無法載入，請從網站網址開啟並檢查網路後重試。');
  } catch { runtimeState = 'error'; runtimeMessage = '此瀏覽器無法啟動 Python，請使用新版 Chrome、Edge 或 Firefox。'; updateRuntime(); }
}
function execute(action, code, input, tests = []) {
  if (!ready || busy) return Promise.reject(new Error('請稍候，Python 尚未準備完成。'));
  busy = true; runtimeMessage = action === 'check' ? '正在用多組資料驗證…' : '程式執行中…'; updateRuntime();
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending = { id, resolve, reject };
    runTimer = setTimeout(() => cancelExecution(timeoutMessage), 8000);
    worker.postMessage({ id, action, code, input, tests });
  });
}

/* ----- 執行與驗證 ----- */
function setFeedback(html, kind = '') {
  const panel = $('#feedback');
  panel.className = `feedback ${kind}`; panel.innerHTML = html; panel.hidden = false;
}
function showOutput(text, empty = '（沒有輸出）') {
  $('#output').textContent = text || empty;
  $('#output').toggleAttribute('data-empty', !text);
}
function errorCard(guide) {
  const at = guide.mark ? guide.source.indexOf(guide.mark) : -1;
  const line = at < 0 ? escape(guide.source) : `${escape(guide.source.slice(0, at))}<mark>${escape(guide.mark)}</mark>${escape(guide.source.slice(at + guide.mark.length))}`;
  return `<div class="error-card"><strong>${guide.line ? `第 ${guide.line} 行：` : ''}${escape(guide.title)}</strong>${guide.source.trim() ? `<pre class="error-line"><span>${guide.line}</span>${line}</pre>` : ''}<p>${escape(guide.fix)}</p><details><summary>Python 原本的英文訊息</summary><code>${escape(guide.original)}</code></details></div>`;
}
function countTry(code) {
  const draft = getDraft();
  if (draft.lastFailed === code) return;
  patchDraft({ tries: (draft.tries || 0) + 1, lastFailed: code });
  renderHints();
}
async function perform(action, tests = []) {
  capture(); closeTrace();
  const lesson = currentLesson, step = currentStep, code = $('#code').value, input = $('#stdin').value;
  $('#feedback').hidden = true; markError(null);
  showOutput('', action === 'check' ? '正在驗證…' : '正在執行…');
  showView('result');
  try {
    const result = await execute(action, code, input, tests);
    return currentLesson === lesson && currentStep === step ? { result, code, input } : null;
  } catch (error) {
    if (currentLesson !== lesson || currentStep !== step || !$('#code')) return null;
    showOutput('', '（已停止）');
    if (error.message === timeoutMessage) { setFeedback(errorCard(timeoutGuide), 'error'); countTry(code); }
    else setFeedback(`<p>${escape(error.message)}</p>`, 'error');
    remember({ run: { code, input, ok: false, line: null }, check: null });
    updateGuide();
    return null;
  }
}
async function runCode() {
  const done = await perform('run');
  if (!done) return;
  const { result, code, input } = done;
  const blank = isBlank(code);
  remember({ run: { code, input, ok: !result.error && !blank, line: result.error?.line || null } });
  showOutput(result.output);
  if (blank) setFeedback('<p>程式區是空的，沒有東西可以執行。</p>', 'error');
  else if (result.error) { const guide = explainError(result.error, code); setFeedback(errorCard(guide), 'error'); markError(guide.line); countTry(code); }
  else if (currentStep === 'demo') finishDemoRun(result.output, code, input);
  else setFeedback('<p>程式執行完成，沒有錯誤。對不對還要再驗證。</p>');
  renderTaskList();
  updateGuide();
}
// 示範：先猜幾行 → 執行 → 逐行執行 → 改一處，讓結果不同。
function finishDemoRun(output, code, input) {
  const demo = steps().demo ||= {};
  const lines = output.replace(/\n$/, '').split('\n').length;
  if (!demo.ran) {
    demo.ran = true; demo.output = output;
    const guess = Number(demo.guess);
    setFeedback(`<p><strong>${guess === lines ? `猜對了，真的是 ${lines} 行！` : `你猜 ${guess} 行，實際是 ${lines} 行。`}</strong>${guess === lines ? '' : '等一下逐行看，找找差在哪裡。'}</p>`, guess === lines ? 'success' : '');
  } else if (demo.traced && !demo.changed) {
    demo.same = output === demo.output;
    if (demo.same) setFeedback('<p>結果和原本一樣，再改別的地方試試。</p>');
    else { demo.changed = true; setFeedback('<p><strong>結果不一樣了！</strong>你改的地方影響了輸出。</p>', 'success'); }
  } else setFeedback('<p>執行完成。</p>');
  save(); renderSteps();
}
async function checkCode() {
  const activity = currentActivity(), lesson = currentLesson;
  const tests = inRetake() ? activity.tests.slice() : verificationTests(lesson, activity);
  const done = await perform('check', tests);
  if (!done) return;
  const { result, code } = done, results = result.results;
  const passed = results.filter(item => item.passed).length, ok = results.length > 0 && passed === results.length;
  remember({ check: { code, ok } });
  showOutput('', ok ? '每一組資料都對了。' : '下面是第一組不對的資料。');
  if (!ok) {
    const at = results.findIndex(item => !item.passed);
    setFeedback(failureCard(results, at, tests[at], code), 'error');
    if (results[at].error) markError(results[at].error.line);
    countTry(code);
  } else if (currentStep === 'star1' && getDraft().solutionSeen && !inRetake() && !stepDone(state, lesson.id, 'star1')) {
    // 看過解答：原題通過還不給星，換條件再做一次。
    patchDraft({ retake: { from: code }, input: retakes[lesson.id].input, tries: 0, lastFailed: '' });
    attempts.delete(draftKey());
    renderLesson();
    setFeedback('<p><strong>原題通過了！</strong>因為看過參考解答，再完成換過條件的這一題，就能拿到一星。</p>', 'success');
    showView('task');
    return;
  } else completeStep(activity, code, results.length);
  updateGuide();
}
function completeStep(activity, code, total) {
  const id = currentLesson.id, before = earnedStars(state.completed[id]);
  if (currentStep === 'guided') steps().guided = true;
  if (activity.tier) {
    const previous = state.completed[id]?.levels?.[activity.tier], verifiedAt = Date.now();
    state.completed[id] = awardTier(state.completed[id], activity.tier, { assisted: Boolean(getDraft().solutionSeen), code, verifiedAt,
      achievedAt: previous?.achievedAt || previous?.verifiedAt || verifiedAt,
      elapsedMs: previous ? previous.elapsedMs : learningClock.elapsed(),
      timingPartial: previous ? previous.timingPartial : Boolean(state.timings[id]?.partial) });
  }
  if (inRetake()) patchDraft({ retake: null, retakeDone: true });
  save();
  const star = activity.tier && earnedStars(state.completed[id]) > before;
  setFeedback(`<p><strong>${star ? `${'★'.repeat(activity.tier)} 拿到${['', '一', '二', '三'][activity.tier]}星了！` : '通過了！'}</strong>${total} 組資料全部正確。</p>`, 'success');
  renderSteps(); renderHints();
}
const structures = { For: 'for 迴圈', While: 'while 迴圈', Break: 'break', FunctionDef: 'def 函式', List: '清單', Dict: '字典' };
// 只展開第一組不對的資料，一次改一個地方。
function failureCard(results, at, test, code) {
  const item = results[at], passed = results.filter(result => result.passed).length;
  let detail;
  if (item.error) detail = errorCard(explainError(item.error, code));
  else if (item.missing.length) detail = `<p>輸出之外，這題還要用到：<strong>${item.missing.map(name => escape(structures[name] || name)).join('、')}</strong>。</p>`;
  else {
    const diff = compareOutput(item.expected, item.output, { numeric: Boolean(test.numeric) });
    detail = diff.first ? diffTable(diff) : (item.callResults || []).filter(call => !call.passed).slice(0, 1).map(call => `<p>直接呼叫 <code>${escape(call.function)}(${call.args.map(value => escape(JSON.stringify(value))).join(', ')})</code>，應該回傳 <code>${escape(call.expected)}</code>，你的是 <code>${escape(call.actual)}</code>。</p>`).join('');
    if (test.probe) detail += '<p class="small-note">這組資料除了執行程式，也會另外呼叫你寫的函式。</p>';
  }
  return `<p><strong>通過 ${passed}／${results.length} 組。先改這一組：${escape(item.name)}</strong></p>${item.input ? `<p class="small-note">這組的輸入：</p><pre class="case-input">${escape(item.input.length > 160 ? `${item.input.slice(0, 160)}…` : item.input)}</pre>` : ''}${detail}<ul class="case-list" aria-label="各組結果">${results.map(result => `<li ${result.passed ? 'data-ok' : ''}>${result.passed ? '✓' : '✕'} ${escape(result.name)}</li>`).join('')}</ul>`;
}
function diffTable({ rows, first }) {
  const from = Math.max(0, first.line - 2), shown = rows.slice(from, from + 6);
  const cell = (text, row) => {
    if (text === undefined) return '<i>（沒有這一行）</i>';
    if (text === '') return '<i>（空行）</i>';
    if (row.same) return escape(text);
    const space = /空格/.test(row.note), show = space ? visible(text) : text;
    return row.at < show.length ? `${escape(show.slice(0, row.at))}<mark>${escape(show[row.at])}</mark>${escape(show.slice(row.at + 1))}` : `${escape(show)}<mark>&nbsp;</mark>`;
  };
  return `<p><strong>第 ${first.line} 行：${escape(first.note)}</strong></p><table class="diff"><thead><tr><th>行</th><th>應該是</th><th>你的</th></tr></thead><tbody>${shown.map(row => `<tr ${row.same ? '' : 'data-diff'}><th>${row.line}</th><td>${cell(row.expected, row)}</td><td>${cell(row.actual, row)}</td></tr>`).join('')}</tbody></table>${/空格/.test(first.note) ? '<p class="small-note">␣ 代表一個空格。</p>' : ''}`;
}

/* ----- 逐行執行 ----- */
async function startTrace() {
  const done = await perform('trace');
  if (!done) return;
  const { result, code } = done;
  if (!result.steps?.length) {
    showOutput(result.output);
    if (result.error) { const guide = explainError(result.error, code); setFeedback(errorCard(guide), 'error'); markError(guide.line); remember({ run: { code, input: done.input, ok: false, line: guide.line } }); }
    else setFeedback('<p>沒有可以逐行執行的程式。</p>', 'error');
    updateGuide();
    return;
  }
  trace = { steps: result.steps, at: 0, output: result.output, error: result.error, truncated: result.truncated, code };
  $('#trace').hidden = false; $('#editor').hidden = true;
  $('#trace-code').innerHTML = code.split('\n').map((line, index) => `<li data-line="${index + 1}"><code>${escape(line) || ' '}</code></li>`).join('');
  showView('code');
  renderTrace();
}
function renderTrace() {
  if (!trace) return;
  const { steps: list, at } = trace, now = list[at], before = list[at - 1], end = at === list.length - 1;
  for (const row of $('#trace-code').children) row.toggleAttribute('data-now', Number(row.dataset.line) === now.line);
  $('#trace-code [data-now]')?.scrollIntoView({ block: 'nearest' });
  const names = Object.entries(now.vars), old = before && before.scope === now.scope ? before.vars : {};
  $('#trace-title').textContent = `剛執行完第 ${now.line} 行`;
  $('#trace-where').textContent = now.call ? `接著進入函式 ${now.call}()` : now.back ? `函式 ${now.back}() 做完，回到這一行` : now.scope ? `在函式 ${now.scope}() 裡面` : '';
  $('#trace-vars').innerHTML = names.length ? names.map(([name, value]) => `<tr ${old[name] !== value ? 'data-changed' : ''}><th>${escape(name)}</th><td>${escape(value)}</td></tr>`).join('') : '<tr><td colspan="2">還沒有變數</td></tr>';
  $('#trace-prev').disabled = at === 0;
  $('#trace-next').disabled = end;
  $('#trace-play').disabled = end;
  $('#trace-play').textContent = traceTimer ? '暫停' : '自動播放';
  showOutput(trace.output.slice(0, now.out), '（還沒有輸出）');
  $('#trace-output').textContent = trace.output.slice(0, now.out) || '（還沒有輸出）';
  if (end) {
    clearInterval(traceTimer); traceTimer = null; $('#trace-play').textContent = '自動播放';
    if (trace.error) { const guide = explainError(trace.error, trace.code); setFeedback(errorCard(guide), 'error'); }
    if (trace.truncated) $('#trace-where').textContent = '步驟太多，只記錄前 300 步。迴圈可能停不下來。';
    if (currentStep === 'demo' && steps().demo?.ran && !steps().demo.traced) { steps().demo.traced = true; save(); renderTaskList(); }
  }
  updateGuide();
}
function moveTrace(offset) {
  if (!trace) return;
  trace.at = Math.min(trace.steps.length - 1, Math.max(0, trace.at + offset));
  renderTrace();
}
function playTrace() {
  if (traceTimer) { clearInterval(traceTimer); traceTimer = null; renderTrace(); return; }
  traceTimer = setInterval(() => moveTrace(1), 900);
  renderTrace();
}
function closeTrace() {
  clearInterval(traceTimer); traceTimer = null;
  if (!trace) return;
  trace = null;
  $('#trace').hidden = true; $('#editor').hidden = false;
}

/* ----- 唯一的主要按鈕 ----- */
function exitStatus() {
  const saved = steps().exit, last = unitsDone(state) === lessons.length;
  if (stepDone(state, currentLesson.id, 'exit')) return { settled: true, last };
  const send = $('#exit [data-action="ai-review"]'), field = $('#exit [data-ai-answer]'), row = $('#exit [data-ai-code-row]');
  if (!field) return { canSend: false };
  return { online: Boolean(row), sending: field.readOnly, canSend: !send.disabled, failed: saved?.status === 'retry', stuck: saved?.status !== 'retry' && $('#exit [data-action="ai-later"]')?.hidden === false,
    needsCode: Boolean(row) && !row.hidden && !$('#exit [data-ai-code]').value.trim(), advice: $('#exit [data-ai-feedback]').textContent };
}
function guideNow() {
  if (!isPractice(currentStep)) {
    // 可以先寫離堂題：前面還有步驟沒做，就先回去做，還不能領證書。
    if (currentStep === 'exit' && stepDone(state, currentLesson.id, 'exit') && !unitDone(state, currentLesson.id)) {
      return { kind: 'next', action: 'go-missing', label: `回去做「${stepOf(nextStep(state, currentLesson.id)).name}」`, text: '離堂題寫好了。這個單元還有步驟沒做。' };
    }
    if (currentStep === 'exit' && stepDone(state, currentLesson.id, 'exit') && state.certificates[currentLesson.id]) {
      const place = nextPlace(state, currentLesson.id);
      return place ? { kind: 'next', action: 'go-next', label: place.step === 'star3' ? '開始進階挑戰' : `前往第 ${place.unit} 單元`, text: '這個單元完成了！' }
        : { kind: 'next', action: 'home', label: '回課程總覽', text: '全部完成了！' };
    }
    return mainAction({ step: currentStep, exit: currentStep === 'exit' ? exitStatus() : null });
  }
  const recent = attempts.get(draftKey()) || {};
  return mainAction({ step: currentStep, activity: currentActivity(), code: $('#code').value, input: $('#stdin').value, demo: steps().demo,
    passed: stepDone(state, currentLesson.id, currentStep), run: recent.run, check: recent.check,
    trace: trace && { at: trace.at, last: trace.steps.length - 1 }, ready, busy, runtimeState, retake: inRetake() && { from: getDraft().retake.from } });
}
const targets = { run: '#run', check: '#check', trace: '#trace-run', edit: '#editor', guess: '#guess', 'load-input': '#use-input', reset: '#reset-code', 'trace-next': '#trace-next', 'exit-focus': '#exit [data-ai-answer]', 'exit-code': '#exit [data-ai-code]', 'exit-send': '#exit [data-action="ai-review"]', 'exit-later': '#exit [data-action="ai-later"]' };
let guide = null;
function updateGuide() {
  if (!currentLesson || !$('#main-action')) return;
  guide = guideNow();
  const button = $('#main-action');
  button.textContent = `${{ do: '現在要做', wait: '請稍等', next: '下一步' }[guide.kind]}｜${guide.label}`;
  button.dataset.kind = guide.kind;
  button.disabled = guide.kind === 'wait';
  $('#guide-text').textContent = guide.text;
  document.querySelectorAll('[data-now-do]').forEach(element => element.removeAttribute('data-now-do'));
  $(targets[guide.action])?.setAttribute('data-now-do', '');
  if (!isPractice(currentStep)) return;
  // 沒輪到的按鈕先鎖住；這一步通過後就能自由試。
  const free = teacher || guide.kind === 'next', edited = !busy && ready && !trace;
  $('#run').inert = !(edited && (free || !['guess', 'trace', 'load-input', 'reset'].includes(guide.action)));
  $('#check').inert = !(edited && (free || guide.action === 'check'));
  $('#trace-run').inert = !(edited && (free || currentStep !== 'demo' || guide.action === 'trace' || steps().demo?.traced));
}
function runGuide() {
  if (!guide || guide.kind === 'wait') return;
  const action = guide.action;
  if (action === 'learned') { steps().learn = true; save(); goStep('demo'); }
  if (action === 'next-step') goStep(followingStep());
  if (action === 'finish') openCertificate(currentLesson);
  if (action === 'go-missing') goStep(nextStep(state, currentLesson.id));
  if (action === 'go-next') { const place = nextPlace(state, currentLesson.id); location.hash = `unit=${place.unit}&step=${place.step}`; }
  if (action === 'home') location.hash = '';
  if (action === 'retry') { worker?.terminate(); worker = null; startWorker(); }
  if (action === 'run' || action === 'check' || action === 'trace') { if (ready && !busy) ({ run: runCode, check: checkCode, trace: startTrace })[action](); }
  if (action === 'trace-next') moveTrace(1);
  if (action === 'trace-close') { closeTrace(); updateGuide(); }
  if (action === 'load-input' || action === 'reset') { showView('code'); $(targets[action]).click(); }
  if (action === 'edit') { showView('code'); focusEditor(guide.line); }
  if (action === 'guess') { showView('task'); focusOn('#guess'); }
  if (action === 'exit-focus' || action === 'exit-code') focusOn(targets[action]);
  if (action === 'exit-send') $('#exit [data-action="ai-review"]').click();
  if (action === 'exit-later') $('#exit [data-action="ai-later"]').click();
}
function followingStep() {
  if (currentStep === 'star3') { const place = nextPlace(state, currentLesson.id); return place ? { unit: place.unit, step: place.step } : null; }
  return STEPS[STEPS.findIndex(step => step.key === currentStep) + 1].key;
}
function goStep(step) {
  if (!step) { location.hash = ''; return; }
  location.hash = typeof step === 'string' ? `unit=${currentLesson.id}&step=${step}` : `unit=${step.unit}&step=${step.step}`;
}
function focusOn(selector) {
  const target = $(selector);
  if (!target) return;
  target.scrollIntoView({ block: 'nearest' }); target.focus({ preventScroll: true });
}
function focusEditor(line) {
  const code = $('#code');
  code.focus({ preventScroll: true });
  $('#editor').scrollIntoView({ block: 'nearest' });
  if (!line) return;
  const rows = code.value.split('\n'), start = rows.slice(0, line - 1).reduce((sum, row) => sum + row.length + 1, 0);
  code.setSelectionRange(start + (rows[line - 1] || '').length, start + (rows[line - 1] || '').length);
  code.scrollTop = Math.max(0, (line - 4) * 24);
}
// 手機一次只看一區；電腦三區同時顯示。
function showView(view) {
  const page = $('.unit-page');
  if (!page) return;
  page.dataset.view = view;
  for (const tab of page.querySelectorAll('[data-view-tab]')) tab.setAttribute('aria-pressed', String(tab.dataset.viewTab === view));
}

/* ----- 計時與證書 ----- */
function syncLearningClock() {
  learningClock.setRunning(Boolean(currentLesson) && !document.hidden && !$('#certificate-dialog').open);
  updateLearningClock();
}
function updateLearningClock() {
  if ($('#learning-time')) $('#learning-time').textContent = formatDuration(learningClock.elapsed());
  $('#timer-toggle').disabled = !currentLesson;
  $('#timer-toggle').textContent = learningClock.isPaused() ? '繼續計時' : '暫停計時';
  $('#timer-toggle').setAttribute('aria-pressed', String(learningClock.isPaused()));
  $('#timer-state').textContent = !currentLesson ? '進入單元後開始計時' : learningClock.isRunning() ? '計時中' : '已暫停';
}
function openCertificate(lesson) {
  if (!certificateRecord(state.completed[lesson.id])) return;
  certificateReturnFocus = document.activeElement;
  certificateLesson = lesson;
  let known = {};
  if (!teacher) try { known = JSON.parse(localStorage.getItem('unforte-student-v1')) || {}; } catch { /* 沒有登記過就留白。 */ }
  const student = normalizeStudent(state.certificates[lesson.id] || (state.student?.name ? state.student : known));
  $('#certificate-class').value = student.className;
  $('#certificate-seat').value = student.seat;
  $('#certificate-name').value = student.name;
  for (const input of $('#certificate-form').querySelectorAll('input')) input.setCustomValidity('');
  $('#certificate-dialog-title').textContent = `第 ${lesson.id} 單元・通關證書`;
  $('#certificate-intro').textContent = '填寫資料，就能顯示證書並擷取畫面。資料只保存在這台電腦的瀏覽器。';
  $('#certificate-form').hidden = false;
  $('#certificate-view').hidden = $('#certificate-edit').hidden = $('#certificate-continue').hidden = true;
  $('#certificate-dialog').showModal();
  syncLearningClock(); save();
  if (state.certificates[lesson.id]) renderCertificate(); else $('#certificate-class').focus();
}
function renderCertificate() {
  const lesson = certificateLesson;
  const record = certificateRecord(state.completed[lesson.id]);
  const student = normalizeStudent(state.certificates[lesson.id]);
  const date = record.achievedAt ? new Date(record.achievedAt).toLocaleString('zh-TW', { hour12: false }) : '未記錄';
  const level = ['', '初階通關', '單元完成', '進階挑戰完成'][record.stars];
  $('#certificate-view').innerHTML = `<article class="certificate-sheet" aria-label="通關證書"><div class="certificate-brand"><span class="brand-mark" aria-hidden="true">Py</span><span>Python Lab<span class="certificate-kicker">從積木，走向程式碼</span></span></div><p class="certificate-kicker">每一次修改，都是一次成長</p><h3>通關證書</h3><div class="certificate-stars" aria-label="${record.stars} 星">${'★'.repeat(record.stars)}<span>${'☆'.repeat(3 - record.stars)}</span></div><p class="certificate-level">${level} · ${record.stars} / 3 星</p><p class="certificate-student">${escape(student.name)}</p><p class="certificate-class">${escape(student.className)}　${escape(student.seat)} 號</p><div class="certificate-unit"><span>UNIT ${pad(lesson.id)}</span><h4>${escape(lesson.title)}</h4></div><dl class="certificate-facts"><div><dt>累計學習時間</dt><dd>${record.elapsedMs === null ? '未記錄' : formatDuration(record.elapsedMs)}</dd></div><div><dt>取得星級時間</dt><dd>${escape(date)}</dd></div></dl><p class="certificate-footnote">${record.elapsedMs === null ? '此星級於加入計時前取得，沒有完整計時紀錄。' : record.partial ? '計時自功能啟用起累計，不含更早的練習時間。' : '時間累計至取得本星級；不含暫停、背景分頁與查看證書。'}<br>此證書為本站學習紀錄，並非正式成績。</p></article>`;
  $('#certificate-view').hidden = $('#certificate-edit').hidden = $('#certificate-continue').hidden = false;
  $('#certificate-form').hidden = true;
  $('#certificate-intro').textContent = '可以擷取下方畫面了。';
  $('#certificate-continue').textContent = nextPlace(state, lesson.id) && !teacher ? '完成，繼續下一個 →' : '回到課程';
  $('#certificate-view').scrollIntoView({ block: 'nearest' });
  $('#certificate-continue').focus({ preventScroll: true });
}
$('#certificate-form').addEventListener('submit', event => {
  event.preventDefault();
  const student = normalizeStudent({ className: $('#certificate-class').value, seat: $('#certificate-seat').value, name: $('#certificate-name').value });
  $('#certificate-seat').setCustomValidity(Number(student.seat) >= 1 ? '' : '座號請填 1～999。');
  if (!validStudent(student)) { $('#certificate-form').reportValidity(); return; }
  // 填的姓名和這臺電腦登記的不同：先問清楚，不把別人的紀錄開成自己的證書。
  const warning = window.ProgressFile?.identityWarning(student);
  if (warning) { $('#certificate-intro').textContent = warning; return; }
  state.student = student;
  state.certificates[certificateLesson.id] = { ...student };
  save(); renderCertificate(); updateGuide();
});
$('#certificate-form').addEventListener('input', event => event.target.setCustomValidity(''));
$('#certificate-edit').addEventListener('click', () => {
  $('#certificate-form').hidden = false; $('#certificate-view').hidden = $('#certificate-edit').hidden = $('#certificate-continue').hidden = true; $('#certificate-name').focus();
});
$('#close-certificate').addEventListener('click', () => $('#certificate-dialog').close());
$('#certificate-continue').addEventListener('click', () => {
  const place = nextPlace(state, certificateLesson.id);
  $('#certificate-dialog').close();
  if (place && !teacher) location.hash = `unit=${place.unit}&step=${place.step}`;
});
$('#certificate-dialog').addEventListener('close', () => {
  if (certificateReturnFocus?.isConnected) certificateReturnFocus.focus();
  certificateLesson = null; syncLearningClock(); save(); updateGuide();
});

/* ----- 首頁 ----- */
const starText = id => { const stars = earnedStars(state.completed[id]); return '★'.repeat(stars) + '☆'.repeat(3 - stars); };
function renderHome() {
  const place = nextPlace(state, state.recent?.unit >= 1 && state.recent.unit <= lessons.length ? state.recent.unit : 1), done = unitsDone(state), started = done > 0 || place?.step !== 'learn';
  const label = !place ? '全部完成了' : place.step === 'star3' ? `進階挑戰：第 ${place.unit} 單元` : `${started ? '繼續' : '開始'}第 ${place.unit} 單元・${stepOf(place.step).name}`;
  main.innerHTML = `<section class="hero"><div><p class="eyebrow">Python 互動課程</p><h1>從積木思考，<br>走向你的<span>第一行程式。</span></h1><p class="description">12 個單元，每單元 6 步。程式都先放好了，從改一個地方開始。</p>${place ? `<a class="button primary" href="#unit=${place.unit}&step=${place.step}">${escape(label)} <span aria-hidden="true">→</span></a>` : `<p class="hero-done">${label}！可以回看任何一個單元。</p>`}</div><div class="hero-code"><div class="window-bar"><span class="dots" aria-hidden="true">●●●</span><span>my_first_python.py</span></div><pre><span class="code-comment"># 從改一句話開始</span>\nname = <span class="code-string">"小安"</span>\nprint(<span class="code-string">"哈囉"</span>, name)</pre><div class="hero-console">&gt; 哈囉 小安</div></div></section><div class="home-content"><div class="section-heading"><h2>12 個單元，全部開放</h2><div class="progress-summary">已完成 <strong>${done} / ${lessons.length}</strong> 單元</div></div><section class="lesson-grid" aria-label="課程單元">${lessons.map(lesson => {
    const complete = unitDone(state, lesson.id), current = place?.unit === lesson.id;
    const step = complete ? 'learn' : nextStep(state, lesson.id);
    const inner = `<div class="card-top"><span class="unit-number">${pad(lesson.id)}</span><span class="star-score" aria-label="${earnedStars(state.completed[lesson.id])} 星">${starText(lesson.id)}</span></div><h3>${escape(lesson.title)}</h3><p>${escape(lesson.subtitle)}</p><p class="card-state">${complete ? '✓ 已完成，可以回看' : step === 'learn' && !stepDone(state, lesson.id, 'exit') ? '還沒開始' : `接著做：${stepOf(step).name}`}</p>`;
    return `<div class="lesson-card${current ? ' is-current' : ''}"><a href="#unit=${lesson.id}&step=${step}">${inner}</a>${complete || state.certificates[lesson.id] ? `<button type="button" class="card-certificate" data-certificate="${lesson.id}">通關證書</button>` : ''}</div>`;
  }).join('')}</section><p class="home-note">可以從任何一個單元開始；第一次學，建議從第 1 單元依序做。進度是練習紀錄，並非正式成績。</p></div>`;
  document.title = 'Python Lab｜Python 互動學習';
  chromeSync?.refresh();
}

/* ----- 單元 ----- */
function renderSteps() {
  const id = currentLesson.id;
  $('#unit-steps').innerHTML = [...STEPS, CHALLENGE].map((step, index) => {
    const done = stepDone(state, id, step.key);
    return `<li><button type="button" data-step="${step.key}" ${step.key === currentStep ? 'aria-current="step"' : ''} ${done ? 'data-done' : ''}><span aria-hidden="true">${done ? '✓' : index + 1}</span>${step.name}</button></li>`;
  }).join('');
  $('#unit-steps [aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function renderLesson() {
  const lesson = currentLesson, step = stepOf(currentStep);
  trace = null; clearInterval(traceTimer); traceTimer = null;
  const page = currentStep === 'learn' ? learnPage(lesson) : currentStep === 'exit' ? exitPage(lesson) : practicePage(lesson);
  main.innerHTML = `<div class="unit"><header class="unit-bar"><h1><small>第 ${lesson.id} 單元</small>${escape(lesson.title)}</h1><ol id="unit-steps" class="unit-steps" aria-label="單元步驟"></ol><span class="unit-time" title="本單元累計學習時間">⏱ <span id="learning-time">${formatDuration(learningClock.elapsed())}</span></span></header>${page}<footer class="unit-foot"><p id="guide-text" role="status"></p><button type="button" id="main-action"></button></footer></div>`;
  document.title = `第 ${lesson.id} 單元 ${step.name}｜Python Lab`;
  document.body.classList.add('in-unit');
  renderSteps();
  if (currentStep === 'exit') mountExit();
  if (isPractice(currentStep)) { renderTaskList(); renderHints(); updateLines(); bindPractice(); updateRuntime(); }
  startWorker();
  updateLearningClock(); updateGuide();
}
function learnPage(lesson) {
  return `<section class="unit-page unit-learn"><p class="eyebrow">這一單元要學會</p><h2>${escape(lesson.goal)}</h2><p class="bridge">${escape(lesson.bridge)}</p><ol class="concepts">${lesson.concepts.map(([title, text]) => `<li><strong>${escape(title)}</strong><p>${escape(text)}</p></li>`).join('')}</ol></section>`;
}
function practicePage(lesson) {
  const activity = currentActivity(), draft = getDraft(), input = usesInput(activity);
  const title = activity.title.replace(/^(觀察|引導|初階|進階|終極)：/, '');
  return `<section class="unit-page unit-practice" data-view="task"><div class="view-tabs" role="group" aria-label="切換畫面"><button type="button" data-view-tab="task" aria-pressed="true">任務</button><button type="button" data-view-tab="code" aria-pressed="false">程式</button><button type="button" data-view-tab="result" aria-pressed="false">結果</button></div>
<div class="unit-task" data-pane="task"><p class="eyebrow">${inRetake() ? '初階・換條件' : { demo: '示範・先看懂', guided: '引導・動手改', star1: '初階・一星', star2: '進階・二星', star3: '進階挑戰・三星' }[currentStep]}</p><h2>${escape(title)}</h2>${currentStep === 'demo' ? `<pre class="demo-code" aria-label="示範程式">${escape(activity.starter)}</pre>` : `<p class="task">${escape(activity.task)}</p>${inRetake() ? '<p class="retake-note">看過參考解答，所以多做這一題。完成就有一星。</p>' : ''}`}<ol id="task-list" class="task-list"></ol><div id="hints" class="hints"></div></div>
<div class="unit-code" data-pane="code"><div id="editor" class="editor-panel"><div class="editor-toolbar"><span class="file-name">unit_${pad(lesson.id)}.py</span><span id="runtime-text" role="status"></span><span id="save-state">${saveText()}</span></div><div class="editor-wrap"><div id="line-numbers" class="line-numbers" aria-hidden="true"></div><textarea id="code" class="code-editor" aria-label="程式區" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off">${escape(draft.code)}</textarea></div><div class="editor-actions"><button type="button" id="run" class="button primary">▶ 執行程式</button><button type="button" id="trace-run" class="button">逐行執行</button>${activity.tests.length ? '<button type="button" id="check" class="button blue">✓ 驗證任務</button>' : '<button type="button" id="check" hidden></button>'}<button type="button" id="stop" class="button" hidden>■ 停止</button><span class="editor-more"><button type="button" id="reset-code">還原</button><button type="button" id="download">下載 .py</button></span></div></div>
<div id="trace" class="trace" hidden><div class="trace-heading"><strong id="trace-title" role="status"></strong><span id="trace-where"></span></div><div class="trace-body"><ol id="trace-code" class="trace-code"></ol><div class="trace-side"><table><caption>變數現在的值</caption><tbody id="trace-vars"></tbody></table><p class="trace-out-title">目前的輸出</p><pre id="trace-output"></pre></div></div><div class="trace-actions"><button type="button" id="trace-prev" class="button">上一行</button><button type="button" id="trace-next" class="button primary">下一行</button><button type="button" id="trace-play" class="button">自動播放</button><button type="button" id="trace-close" class="button">關閉</button></div></div>
<div class="input-panel" ${input ? '' : 'hidden'}><div class="input-heading"><label for="stdin">輸入資料：一行對應一次 input()</label><button type="button" id="use-input">放入範例</button></div><textarea id="stdin" rows="3" spellcheck="false">${escape(draft.input ?? activity.input)}</textarea></div></div>
<div class="unit-result" data-pane="result"><h3>執行結果</h3><pre id="output" class="output" tabindex="-1" data-empty>執行後會顯示在這裡。</pre><div id="feedback" class="feedback" role="status" tabindex="-1" hidden></div></div></section>`;
}
function renderTaskList() {
  const list = $('#task-list');
  if (!list || currentStep !== 'demo') { list?.remove(); return; }
  const demo = steps().demo ||= {}, input = usesInput(baseActivity());
  const items = [[Boolean(demo.guess), `先猜：結果會有幾行？ <input id="guess" type="number" inputmode="numeric" min="0" max="99" aria-label="我猜幾行" value="${escape(demo.guess || '')}" ${demo.ran ? 'disabled' : ''}>`], [demo.ran, '執行程式，對照你猜的行數'], [demo.traced, '逐行執行到最後，看程式怎麼跑'], [demo.changed, `改${input ? '輸入資料或' : ''}程式的一個地方再執行，讓結果不一樣`]];
  const focused = document.activeElement?.id === 'guess', now = items.findIndex(([done]) => !done);
  if (focused && demo.guess && !demo.ran) { list.querySelectorAll('li').forEach((li, i) => { li.toggleAttribute('data-done', Boolean(items[i][0])); li.toggleAttribute('data-current', i === now); }); return; }
  list.innerHTML = items.map(([done, text], index) => `<li ${done ? 'data-done' : ''} ${index === now ? 'data-current' : ''}>${text}</li>`).join('');
}
// 提示一次開一層：先給想法，試過沒過再給語法，最後才是解答。
function renderHints() {
  const box = $('#hints');
  if (!box) return;
  if (currentStep === 'demo') { box.remove(); return; }
  const activity = currentActivity(), tries = teacher ? 99 : getDraft().tries || 0, done = stepDone(state, currentLesson.id, currentStep);
  const open = new Set([...box.querySelectorAll('details[open]')].map(item => item.dataset.hint));
  const layers = activity.hints.map((hint, index) => ({ id: `h${index}`, name: `提示 ${index + 1}`, need: index, html: `<p>${escape(hint)}</p>` }));
  if (!inRetake() && ((activity.tier || 0) < 2 || teacher)) layers.push({ id: 'solution', name: '參考解答', need: 3, html: `${activity.tier === 1 && !done ? '<p>看完可以對照，但要再完成一題換過條件的題目，才會拿到一星。</p>' : ''}<pre class="solution-code">${escape(activity.solution)}</pre>` });
  box.innerHTML = `<h3>卡住了嗎？</h3>${layers.map(layer => done || tries >= layer.need ? `<details data-hint="${layer.id}" ${open.has(layer.id) ? 'open' : ''}><summary>${layer.name}</summary>${layer.html}</details>` : `<p class="hint-locked">🔒 ${layer.name}：再試 ${layer.need - tries} 次後開放</p>`).join('')}`;
  box.querySelector('[data-hint="solution"]')?.addEventListener('toggle', event => { if (event.target.open && !getDraft().solutionSeen) patchDraft({ solutionSeen: true }); });
}
function bindPractice() {
  $('#run').addEventListener('click', runCode);
  $('#check').addEventListener('click', checkCode);
  $('#trace-run').addEventListener('click', startTrace);
  $('#stop').addEventListener('click', () => cancelExecution('已停止。程式還在，可以修改後再執行。'));
  $('#trace-prev').addEventListener('click', () => moveTrace(-1));
  $('#trace-next').addEventListener('click', () => moveTrace(1));
  $('#trace-play').addEventListener('click', playTrace);
  $('#trace-close').addEventListener('click', () => { closeTrace(); updateGuide(); });
  $('#code').addEventListener('input', () => { updateLines(); markError(null); capture(); updateGuide(); });
  $('#code').addEventListener('scroll', () => { $('#line-numbers').scrollTop = $('#code').scrollTop; });
  $('#code').addEventListener('keydown', editorKeys);
  $('#stdin').addEventListener('input', () => { capture(); updateGuide(); });
  $('#task-list')?.addEventListener('input', event => {
    if (event.target.id !== 'guess') return;
    const demo = steps().demo ||= {};
    demo.guess = /^\d{1,2}$/.test(event.target.value) ? event.target.value : '';
    save(); renderTaskList(); updateGuide();
  });
  $('#use-input').addEventListener('click', () => { $('#stdin').value = currentActivity().input; capture(); updateGuide(); });
  $('#reset-code').addEventListener('click', () => {
    const activity = currentActivity(), restore = () => {
      closeTrace(); $('#code').value = inRetake() ? getDraft().retake.from : activity.starter; $('#stdin').value = activity.input;
      updateLines(); markError(null); capture(); showOutput('', '已還原。'); updateGuide();
    };
    if (isBlank($('#code').value)) restore(); else confirmAction('還原起始程式', '這一步目前的程式會換回一開始的樣子，其他步驟不受影響。', restore);
  });
  $('#download').addEventListener('click', () => {
    capture(); const url = URL.createObjectURL(new Blob([$('#code').value], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a'); link.href = url; link.download = `pythonlab-unit-${pad(currentLesson.id)}-${currentStep}.py`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

/* ----- 離堂題 ----- */
const aiPage = () => `python-${pad(currentLesson.id)}.html`;
function exitPage(lesson) {
  // 隱藏的課文只用來比對有沒有照抄。
  const source = [lesson.goal, lesson.bridge, ...lesson.concepts.flat(), ...lesson.activities.flatMap(activity => [activity.task, ...activity.hints])].join('\n');
  return `<section class="unit-page unit-exit"><p class="eyebrow">離堂題</p><h2>用自己的話說說看</h2><div id="exit" class="lesson-ai" data-lesson-ai></div><p hidden>${escape(source)}</p></section>`;
}
function mountExit() {
  const root = $('#exit'), ai = window.AiReview, page = aiPage(), lesson = currentLesson;
  const change = next => { steps(lesson.id).exit = next; save(); renderSteps(); setTimeout(updateGuide); };
  if (ai?.active(page)) {
    const saved = ai.restore(steps().exit);
    root.innerHTML = ai.markup(page, saved);
    root.querySelector('.lesson-ai__note a').href = '../ai-setup.html#privacy';
    ai.mount(root, { page, state: saved, sentence: () => '', change });
    root.addEventListener('input', updateGuide);
    root.addEventListener('click', () => setTimeout(updateGuide));
    return;
  }
  // 單獨部署、沒有 AI 後端時：寫完整一句話，交給老師看。
  const text = steps().exit?.text || '';
  root.innerHTML = `<label class="lesson-question" for="exit-answer">${escape(lesson.exit)}</label><textarea id="exit-answer" data-ai-answer rows="3" maxlength="200" placeholder="寫一句完整的話。不要寫姓名、座號或電話。">${escape(text)}</textarea><p class="lesson-fill__feedback" data-ai-feedback role="status"></p><button type="button" class="button blue" data-action="ai-review">交給老師看</button>`;
  const field = $('#exit-answer'), button = root.querySelector('button'), note = root.querySelector('[data-ai-feedback]');
  const show = () => { button.disabled = new Set(field.value.match(/\p{Script=Han}/gu) || []).size < 8; note.textContent = button.disabled ? '用自己的話寫一句完整的話，至少 10 個字。' : '可以交出去了。'; updateGuide(); };
  field.addEventListener('input', show);
  button.addEventListener('click', () => change({ text: field.value.trim(), status: 'later' }));
  show();
}

/* ----- 編輯器 ----- */
let errorLine = null;
function markError(line) { errorLine = line; if ($('#line-numbers')) updateLines(); }
function updateLines() {
  $('#line-numbers').innerHTML = Array.from({ length: $('#code').value.split('\n').length }, (_, i) => `<span ${i + 1 === errorLine ? 'data-error' : ''}>${i + 1}</span>`).join('');
  $('#line-numbers').scrollTop = $('#code').scrollTop;
}
let tabMayLeave = false;
function editorKeys(event) {
  const code = event.currentTarget;
  if (event.key === 'Escape') { tabMayLeave = true; return; }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); const run = $('#run'); if (!run.closest('[inert]')) run.click(); return; }
  if (busy) return;
  if (event.key === 'Tab') {
    if (tabMayLeave) { tabMayLeave = false; return; }
    event.preventDefault();
    const start = code.selectionStart;
    if (event.shiftKey) {
      const lineStart = code.value.lastIndexOf('\n', start - 1) + 1;
      const spaces = Math.min(4, (code.value.slice(lineStart).match(/^ */) || [''])[0].length);
      code.setRangeText('', lineStart, lineStart + spaces, 'preserve');
    } else code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end');
    updateLines(); capture();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    const before = code.value.slice(0, code.selectionStart).split('\n').pop();
    const indent = before.match(/^ */)[0] + (before.trimEnd().endsWith(':') ? '    ' : '');
    code.setRangeText(`\n${indent}`, code.selectionStart, code.selectionEnd, 'end'); updateLines(); capture();
  } else tabMayLeave = false;
}
function confirmAction(title, message, action) {
  const dialog = document.createElement('dialog'); dialog.className = 'reset-dialog';
  dialog.innerHTML = `<h2>${escape(title)}</h2><p>${escape(message)}</p><div class="editor-tools"><button type="button" class="button" data-cancel>保留目前內容</button><button type="button" class="button" data-confirm>確認重設</button></div>`;
  document.body.append(dialog); dialog.showModal();
  dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
  dialog.querySelector('[data-confirm]').addEventListener('click', () => { action(); dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
}

/* ----- 參考小幫手與操作說明 ----- */
let operationReturnFocus;
function openDialog(id, focus) { operationReturnFocus = document.activeElement; $(id).showModal(); $(focus).focus(); }
for (const [dialog, close] of [['#operation-dialog', '#close-operation'], ['#settings-dialog', '#close-settings']]) {
  $(close).addEventListener('click', () => $(dialog).close());
  $(dialog).addEventListener('close', () => { if (operationReturnFocus?.isConnected) operationReturnFocus.focus(); });
}
let helperSection = 'lesson';
let helperReturnFocus;
const helperSections = [['lesson', '本課語法'], ['syntax', '語法字典'], ['scratch', 'Scratch 對照'], ['errors', '常見錯誤'], ['encoding', '編碼工具'], ['extensions', '延伸概念']];
function renderDictionary(query = '') {
  const text = query.toLocaleLowerCase().trim();
  const matches = entry => Object.values(entry).filter(value => typeof value === 'string').join(' ').toLocaleLowerCase().includes(text);
  $('#helper-nav').innerHTML = helperSections.map(([id, name]) => `<button type="button" data-helper-section="${id}" aria-pressed="${helperSection === id}">${name}</button>`).join('');
  $('#helper-context').textContent = helperSection === 'lesson' ? (currentLesson ? `第 ${currentLesson.id} 課・${currentLesson.title}：先查這幾個就夠了。搜尋會查全部語法。` : '先從第一課的語法開始；也可以查詢其他分類。') : '資料已整理在本站。查完按「回到練習」，接著寫原本的程式。';
  $('#dictionary-search').hidden = helperSection === 'encoding';
  $('label[for="dictionary-search"]').hidden = helperSection === 'encoding';
  const container = $('#dictionary-results');
  if (helperSection === 'encoding') {
    container.innerHTML = `<article class="dictionary-entry"><h3>字元與數字，原來可以互相轉換</h3><p>ASCII 使用 0～127；中文字與表情符號使用更大的 Unicode 碼位。十進位、十六進位與二進位是同一個數字的不同寫法。</p><div class="encoding-controls"><div><label for="encoding-char">一個字元（空格也算）</label><input id="encoding-char" value="A" autocomplete="off"></div><div><label for="encoding-number">碼位：十進位 / 0x / 0b</label><input id="encoding-number" value="65" autocomplete="off" spellcheck="false"></div></div><div id="encoding-result" role="status" aria-live="polite"></div><p class="mistake">Unicode 碼位是字元編號；UTF-8 位元組是儲存時的編碼。ord("中") 的結果不能當成一個 UTF-8 位元組。</p></article>`;
    updateEncoding('char');
    return;
  }
  if (helperSection === 'errors' || helperSection === 'extensions') {
    const entries = (helperSection === 'errors' ? errors : extensions).filter(matches);
    container.innerHTML = entries.map(entry => `<article class="dictionary-entry"><h3>${escape(entry.name)}</h3><p>${escape(entry.desc)}</p>${entry.bad ? `<h4>先找找哪裡不對</h4><pre>${escape(entry.bad)}</pre><h4>修正方式</h4><pre>${escape(entry.good)}</pre>` : ''}${entry.code ? `<h4>參考範例</h4><pre>${escape(entry.code)}</pre>` : ''}${entry.output ? `<h4>預期輸出</h4><pre>${escape(entry.output)}</pre>` : ''}<p class="mistake">${escape(entry.tip)}</p>${entry.demo ? '<div class="event-demo"><p id="event-label" aria-live="polite">準備好了</p><button class="button" type="button" id="event-greet">打招呼</button><button class="button quiet" type="button" id="event-reset">重設示意</button><p class="scratch">這是網頁事件示意，並非在瀏覽器執行 Tkinter。</p></div>' : ''}</article>`).join('');
  } else {
    const ids = currentLesson ? [...currentLesson.syntax, ...(currentLesson.activities[stepOf(currentStep).stage].syntax || [])] : lessons[0].syntax;
    const entries = dictionary.filter(entry => matches(entry) && (helperSection !== 'lesson' || text || ids.includes(entry.id)));
    container.innerHTML = entries.map(entry => `<article class="dictionary-entry"><h3>${escape(entry.name)}</h3><p class="scratch">Scratch 對照：${escape(entry.scratch)}</p><p>${escape(entry.desc)}</p><h4>${helperSection === 'scratch' ? '對應的 Python 寫法' : '語法格式'}</h4><pre>${escape(entry.format)}</pre><h4>短範例${entry.input ? `（輸入：${escape(entry.input)}）` : ''}</h4><pre>${escape(entry.example)}</pre><h4>預期輸出</h4><pre>${escape(entry.output)}</pre><p class="mistake">常見提醒：${escape(entry.mistake)}</p><p class="scratch">相關單元：${lessons.filter(lesson => lesson.syntax.includes(entry.id) || lesson.activities.some(activity => activity.syntax?.includes(entry.id))).map(lesson => `第 ${lesson.id} 單元`).join(' · ') || '選讀延伸'}</p></article>`).join('');
  }
  if (!container.innerHTML) container.innerHTML = '<p class="empty-state">這個分類沒有相符內容，試試其他關鍵字或分類。</p>';
}
function updateEncoding(source) {
  try {
    const info = source === 'char' ? characterInfo($('#encoding-char').value) : parseCodePoint($('#encoding-number').value);
    if (source === 'char') $('#encoding-number').value = info.decimal;
    else $('#encoding-char').value = info.character;
    $('#encoding-result').innerHTML = `<dl class="encoding-values">${[['字元', info.control ? '控制字元（不直接顯示）' : JSON.stringify(info.character)], ['十進位・ord()', info.decimal], ['十六進位・hex()', info.hex], ['二進位・bin()', info.binary], ['Unicode 碼位', info.unicode], ['ASCII 範圍', info.ascii ? '是（0～127）' : '否，這是 Unicode 字元'], ['UTF-8 位元組（十進位）', info.bytes.join(' · ')]].map(([label, value]) => `<div><dt>${label}</dt><dd>${escape(value)}</dd></div>`).join('')}</dl><h4>在 Python 裡試試看</h4><pre>${escape(`print(ord(${JSON.stringify(info.character)}))\nprint(chr(${info.decimal}))\nprint(hex(${info.decimal}))\nprint(bin(${info.decimal}))`)}</pre>`;
  } catch (error) { $('#encoding-result').innerHTML = `<p class="mistake">${escape(error.message)}</p>`; }
}
function openDictionary(id) {
  helperReturnFocus = document.activeElement;
  const entry = dictionary.find(item => item.id === id);
  helperSection = entry ? 'syntax' : 'lesson';
  $('#dictionary-search').value = entry ? entry.name : '';
  renderDictionary($('#dictionary-search').value);
  $('#dictionary-dialog').showModal(); $('#dictionary-dialog').scrollTop = 0;
  $('#close-dictionary').focus();
}
document.addEventListener('click', event => {
  if (event.target.closest('[data-operation-help]')) { $('#settings-dialog').close(); openDialog('#operation-dialog', '#close-operation'); }
  if (event.target.closest('[data-settings]')) { updateLearningClock(); openDialog('#settings-dialog', '#close-settings'); }
  if (event.target.closest('#main-action')) runGuide();
  const step = event.target.closest('[data-step]');
  if (step) goStep(step.dataset.step);
  const view = event.target.closest('[data-view-tab]');
  if (view) showView(view.dataset.viewTab);
  const certificate = event.target.closest('[data-certificate]');
  if (certificate) openCertificate(lessons[certificate.dataset.certificate - 1]);
  if (event.target.closest('[data-dictionary]')) openDictionary();
  const section = event.target.closest('[data-helper-section]');
  if (section) { $('#dictionary-search').value = ''; helperSection = section.dataset.helperSection; renderDictionary($('#dictionary-search').value); $('#helper-nav').querySelector(`[data-helper-section="${helperSection}"]`).focus(); }
  if (event.target.closest('#event-greet')) $('#event-label').textContent = '哈囉，小安！';
  if (event.target.closest('#event-reset')) $('#event-label').textContent = '準備好了';
});
$('#timer-toggle').addEventListener('click', () => { learningClock.setPaused(!learningClock.isPaused()); syncLearningClock(); save(); });
$('#reset-progress').addEventListener('click', () => {
  if (storageKey === syncStorageKey) { void chromeSync?.syncNow(); return; }
  confirmAction('重設學習紀錄', '會清除這個瀏覽器裡的程式、離堂說明、星星、計時與證書資料。需要的作品請先下載。', () => {
    state = emptyState(); attempts.clear(); learningClock = createLearningClock(state.timings); save();
    if (location.hash.length > 1) location.hash = ''; else renderHome();
  });
});
$('#close-dictionary').addEventListener('click', () => $('#dictionary-dialog').close());
$('#dictionary-search').addEventListener('input', event => renderDictionary(event.target.value));
$('#dictionary-results').addEventListener('input', event => {
  if (event.target.id === 'encoding-char') updateEncoding('char');
  if (event.target.id === 'encoding-number') updateEncoding('number');
});
$('#dictionary-dialog').addEventListener('close', () => { if (helperReturnFocus?.isConnected) helperReturnFocus.focus(); });
$('.skip-link').addEventListener('click', event => { event.preventDefault(); main.scrollIntoView(); main.focus({ preventScroll: true }); });

/* ----- 切換頁面 ----- */
function route() {
  capture();
  if (busy) cancelExecution('已切換步驟，本次執行已停止。', false);
  for (const dialog of ['#certificate-dialog', '#operation-dialog', '#settings-dialog']) if ($(dialog).open) $(dialog).close();
  const params = new URLSearchParams(location.hash.slice(1)), id = Number(params.get('unit'));
  const lesson = lessons.find(item => item.id === id);
  let step = params.get('step');
  if (lesson && !stepOf(step)) step = nextStep(state, id) || 'learn'; // 舊網址用 stage，直接帶到目前進度。
  currentLesson = lesson;
  currentStep = lesson ? step : 'learn';
  errorLine = null;
  learningClock.select(lesson?.id ?? null);
  if (lesson && state.timings[lesson.id].partial === undefined) state.timings[lesson.id].partial = earnedStars(state.completed[lesson.id]) > 0;
  syncLearningClock();
  rememberPosition();
  tabMayLeave = false;
  document.body.classList.toggle('in-unit', Boolean(lesson));
  if (lesson) renderLesson(); else { renderHome(); updateLearningClock(); }
  window.scrollTo({ top: 0, behavior: 'instant' });
  main.focus({ preventScroll: true });
}
window.addEventListener('hashchange', route);
if (teacher) {
  const badge = document.createElement('div'); badge.className = 'teacher-demo-badge'; badge.setAttribute('role', 'status');
  badge.innerHTML = '教師示範模式：不會存檔 <button type="button">結束示範</button>';
  badge.querySelector('button').addEventListener('click', window.TeacherDemo.end);
  document.body.append(badge);
}
document.addEventListener('visibilitychange', () => { syncLearningClock(); save(); });
window.addEventListener('pagehide', () => { capture(); learningClock.setRunning(false); save(); });
window.addEventListener('pageshow', syncLearningClock);
setInterval(updateLearningClock, 1000);
setInterval(() => { if (learningClock.isRunning()) save(); }, 5000);
// AI 判讀和 12 課共用；單獨部署時沒有這個檔案，離堂題改交給老師看。
await new Promise(resolve => {
  const script = document.createElement('script');
  script.src = new URL('../ai-review.js', import.meta.url).href;
  script.onload = script.onerror = resolve;
  document.head.append(script);
});
// 進度檔和課程總覽共用；單獨部署時沒有這個檔案，設定裡就不顯示。
{
  const script = document.createElement('script');
  script.src = new URL('../progress-file.js', import.meta.url).href;
  script.onload = () => { $('#progress-file').hidden = teacher || !window.ProgressFile; };
  document.head.append(script);
}
const reloadProgress = () => { replaced = true; location.reload(); };
const recordStamp = () => { try { return localStorage.getItem('unforte-progress-restored'); } catch { return null; } };
const openedWith = recordStamp();
const reloadIfReplaced = () => { if (!replaced && recordStamp() !== openedWith) reloadProgress(); };
window.addEventListener('storage', event => { if (event.key === 'unforte-progress-restored') reloadIfReplaced(); });
window.addEventListener('pageshow', reloadIfReplaced); // 按瀏覽器的上一頁回來時
$('#progress-download').addEventListener('click', async () => { snapshotState(); $('#progress-file-status').textContent = await window.ProgressFile.download(); });
$('#progress-upload').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  snapshotState();
  const { done, message } = await window.ProgressFile.restore(file);
  event.target.value = '';
  $('#progress-file-status').textContent = done ? `${message}正在重新載入…` : message;
  if (done) { replaced = true; setTimeout(reloadProgress, 1500); }
});
route();

function rememberPosition() {
  if (currentLesson) { state.recent = { unit: currentLesson.id, stage: stepOf(currentStep).stage, updatedAt: Date.now() }; save(); }
}
function snapshotState() {
  if ($('#code')) capture();
  save();
  return JSON.parse(JSON.stringify(state));
}
function showSyncedState(next) {
  const before = currentLesson && JSON.stringify([state.drafts[draftKey()], state.steps[currentLesson.id], state.completed[currentLesson.id]]);
  learningClock.setRunning(false);
  state = next;
  learningClock = createLearningClock(state.timings);
  learningClock.select(currentLesson?.id ?? null);
  syncLearningClock();
  if (!replaced) try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { canSave = false; }
  if (!currentLesson) renderHome();
  else if (!busy && !trace && before !== JSON.stringify([state.drafts[draftKey()], state.steps[currentLesson.id], state.completed[currentLesson.id]])) renderLesson();
  else { renderSteps(); updateGuide(); }
  chromeSync?.refresh();
}
function localProgressAvailable() {
  try {
    const local = readStoredState(localStorageKey);
    return Boolean(positionOf(local.recent)) || ['drafts', 'completed', 'reflections', 'timings', 'certificates', 'student', 'steps']
      .some(key => Object.keys(local[key]).length > 0);
  } catch { return false; }
}
if (teacher) for (const row of [$('#chrome-progress'), $('#reset-progress').closest('section')]) row.hidden = true; // 這些設定會動到學生的紀錄。
else chromeSync = mountChromeSync({ readState: snapshotState, replaceState: showSyncedState,
  isSyncStorage: () => storageKey === syncStorageKey,
  localProgressAvailable,
  localAlreadyImported: () => state.localImported,
  switchStorage() {
    snapshotState();
    const cached = readStoredState(syncStorageKey);
    if (currentLesson) cached.recent = { unit: currentLesson.id, stage: stepOf(currentStep).stage, updatedAt: Date.now() };
    localStorage.setItem('pythonlab-storage-mode', 'chrome');
    storageKey = syncStorageKey;
    showSyncedState(cached);
  },
  importLocalProgress() {
    const current = snapshotState();
    if (current.localImported) return;
    const original = readStoredState(localStorageKey);
    const next = applySummary(current, summaryOf(original), summaryOf());
    for (const key of ['drafts', 'reflections', 'certificates', 'student', 'steps']) next[key] = { ...original[key], ...current[key] };
    for (const [unit, record] of Object.entries(original.completed)) {
      for (const [tier, evidence] of Object.entries(record.levels)) {
        const merged = next.completed[unit]?.levels[tier];
        if (merged && typeof merged.code !== 'string' && typeof evidence.code === 'string') merged.code = evidence.code;
      }
    }
    for (const [unit, timing] of Object.entries(original.timings)) {
      if (next.timings[unit] && current.timings[unit]?.paused === undefined && timing.paused !== undefined) {
        next.timings[unit].paused = timing.paused;
      }
    }
    next.localImported = true;
    showSyncedState(next);
  }
});
