// 決定學生「現在要做」的唯一一件事。頁尾的主要按鈕只由這裡決定，畫面上其他按鈕沒輪到就先鎖住。
// kind：do 現在要做｜wait 請稍等｜next 前往下一步。
const act = (action, label, text, extra = {}) => ({ kind: 'do', action, label, text, ...extra });
const next = (action, label, text) => ({ kind: 'next', action, label, text });
export const isBlank = code => !String(code).split('\n').some(line => line.replace(/#.*/, '').trim());

export function mainAction({ step, activity, code, input, demo = {}, passed = false, run = null, check = null, trace = null, ready, busy, runtimeState, retake = false, exit = null }) {
  if (step === 'learn') return next('learned', '看示範', '讀完這一頁的重點，再看示範程式怎麼做。');
  if (step === 'exit') return exitAction(exit);
  if (busy) return { kind: 'wait', label: '程式執行中', text: '停不下來時，按程式區的「停止」。' };
  if (runtimeState === 'error') return act('retry', '重新載入 Python', 'Python 沒有載入成功。請確認網路，再試一次。你的程式還在。');
  if (!ready) return { kind: 'wait', label: 'Python 準備中', text: '第一次要下載，請稍等。先讀任務說明。' };
  if (isBlank(code)) return act('reset', '還原起始程式', '程式區是空的。先還原，再從一個地方改起。');
  const needsInput = /\binput\s*\(/.test(activity.solution || '');
  if (needsInput && input === '' && !passed) return act('load-input', '放入範例輸入', '這題會用 input() 讀資料，先放入範例輸入。');
  const ran = run && run.code === code && run.input === input ? run : null;
  const tested = check && check.code === code ? check : null;
  if (trace) return trace.at < trace.last
    ? act('trace-next', '看下一行', `第 ${trace.at + 1}／${trace.last + 1} 步。看標示的那一行，變數和輸出有沒有改變。`)
    : act('trace-close', '看完了，回到程式', '最後一步了。變數和輸出就是程式跑完的樣子。');
  const failed = ran && !ran.ok ? act('edit', ran.line ? `修改第 ${ran.line} 行` : '修改程式', '程式停住了。看紅色說明，修正後再執行一次。', { line: ran.line }) : null;

  if (step === 'demo') {
    if (demo.changed) return next('next-step', '換你修改程式', '示範看懂了，接著自己動手改。');
    if (!demo.guess) return act('guess', '先猜幾行', '先不執行。看程式，猜猜結果會出現幾行，填一個數字。');
    if (!demo.ran) return failed || act('run', '執行程式', '猜好了，執行看看是不是和你想的一樣。');
    if (!demo.traced) return act('trace', '逐行執行', '再慢慢看一次：一行一行執行，看程式怎麼跑。');
    if (failed) return failed;
    if (ran) return act('edit', '改一個地方', demo.same ? '結果和原本一樣，沒有變化。再改別的地方試試。' : `改${needsInput ? '輸入資料或' : ''}程式的一個地方，讓結果和原本不一樣。`);
    return act('run', '執行程式', '改好了，執行看看結果有沒有不一樣。');
  }
  if (passed && !retake && (!tested || tested.ok)) return next('next-step', step === 'guided' ? '挑戰初階' : step === 'star1' ? '挑戰進階' : step === 'star2' ? '寫離堂題' : '看下一個挑戰', '這一步通過了。');
  if (tested && !tested.ok) return act('edit', '修改程式', '看紅色說明裡第一個不同的地方，改一處再執行。');
  if (failed) return failed;
  if (ran) return act('check', '驗證任務', '程式跑得動了。按「驗證任務」，用好幾組資料檢查對不對。');
  if (code === activity.starter || (retake && code === retake.from)) return act('edit', retake ? '改成新題目' : '修改程式', retake ? '題目換了條件。找出要跟著改的地方。' : '看任務說明，把程式改到符合。');
  return act('run', '執行程式', '改好了，先執行看看有沒有錯。');
}

function exitAction(exit) {
  if (!exit || exit.settled) return next('finish', exit?.last ? '領取完成證書' : '領取通關證書', '這個單元完成了！');
  if (exit.sending) return { kind: 'wait', label: 'AI 正在看', text: '大約要幾秒鐘。' };
  if (exit.stuck && exit.canSend) return act('exit-later', '交給老師看', 'AI 現在沒辦法看。你寫的內容會留著，可以先往下做。');
  if (!exit.canSend) return act('exit-focus', exit.failed ? '改寫說明' : '寫下你的說明', exit.advice || '用自己的話寫，三項都打勾就能送出。');
  if (exit.needsCode) return act('exit-code', '輸入班級通行碼', '通行碼請問老師。');
  return act('exit-send', exit.online ? '請 AI 看看' : '交給老師看', '三項都打勾了，可以送出。');
}
