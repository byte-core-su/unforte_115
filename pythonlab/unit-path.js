// 建議順序：看懂 → 示範 → 引導 → 初階 → 進階 → 離堂。單元、步驟和三星挑戰全部開放，這裡只決定「做到哪裡」和「建議接著做什麼」。
import { earnedStars } from './progress.js';

export const STEPS = [
  { key: 'learn', name: '看懂', stage: 0 },
  { key: 'demo', name: '示範', stage: 0 },
  { key: 'guided', name: '引導', stage: 1 },
  { key: 'star1', name: '初階 ★', stage: 2 },
  { key: 'star2', name: '進階 ★★', stage: 3 },
  { key: 'exit', name: '離堂', stage: 3 }
];
export const CHALLENGE = { key: 'star3', name: '挑戰 ★★★', stage: 4 };
export const UNITS = 12;
export const stepOf = key => [...STEPS, CHALLENGE].find(step => step.key === key);
// 以前由 AI 判讀或交給老師看的紀錄（status）仍然算完成。
const settledExit = exit => exit?.passed === true || ['pass', 'care', 'later'].includes(exit?.status);
const stars = (state, id) => earnedStars(state.completed?.[id]);
// 全部開放以後，先做後面的單元，不能代表前面的離堂題寫過了。
const OPENED_AT = Date.parse('2026-12-27T00:00:00+08:00');
const orderedStar = (state, id) => stars(state, id) > 0 && Object.values(state.completed[id].levels).some(({ code, verified, achievedAt, verifiedAt }) =>
  (verified === true && typeof code !== 'string') || new Date(achievedAt || verifiedAt || 0).getTime() < OPENED_AT);
const record = (state, id) => state.steps?.[id] || {};

export function stepDone(state, id, key) {
  const steps = record(state, id), earned = stars(state, id);
  if (key === 'star3') return earned >= 3;
  if (key === 'star2') return earned >= 2;
  if (key === 'star1') return earned >= 1;
  if (key === 'guided') return earned >= 1 || steps.guided === true;
  if (key === 'demo') return earned >= 1 || steps.guided === true || steps.demo?.changed === true;
  if (key === 'learn') return earned >= 1 || steps.learn === true || Boolean(steps.demo) || steps.guided === true;
  // 依序開放時的舊紀錄和跨電腦同步沒有離堂資料：後面的單元已經有那時的星星，就當作做過。
  if (key === 'exit') return settledExit(steps.exit) || (earned >= 2 && Array.from({ length: UNITS - id }, (_, i) => id + 1 + i).some(later => orderedStar(state, later)));
  return false;
}
export const unitDone = (state, id) => STEPS.every(step => stepDone(state, id, step.key));
export const unitsDone = state => Array.from({ length: UNITS }, (_, i) => i + 1).filter(id => unitDone(state, id)).length;
export const nextStep = (state, id) => STEPS.find(step => !stepDone(state, id, step.key))?.key || null;
// 首頁和頁尾只給一個方向：從學生選的單元開始往後找還沒完成的，找到最後再回頭；全部完成後才建議進階挑戰。
export function nextPlace(state, from = 1) {
  const order = Array.from({ length: UNITS }, (_, i) => (from - 1 + i) % UNITS + 1);
  const unfinished = order.find(id => !unitDone(state, id)), challenge = order.find(id => !stepDone(state, id, 'star3'));
  return unfinished ? { unit: unfinished, step: nextStep(state, unfinished) } : challenge ? { unit: challenge, step: 'star3' } : null;
}
