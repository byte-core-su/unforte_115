// 單元的固定順序：看懂 → 示範 → 引導 → 初階 → 進階 → 離堂。前一步完成才開下一步，前一單元完成才開下一單元。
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
const settledExit = exit => ['pass', 'care', 'later'].includes(exit?.status);
const stars = (state, id) => earnedStars(state.completed?.[id]);
const record = (state, id) => state.steps?.[id] || {};

export function stepDone(state, id, key) {
  const steps = record(state, id), earned = stars(state, id);
  if (key === 'star3') return earned >= 3;
  if (key === 'star2') return earned >= 2;
  if (key === 'star1') return earned >= 1;
  if (key === 'guided') return earned >= 1 || steps.guided === true;
  if (key === 'demo') return earned >= 1 || steps.guided === true || steps.demo?.changed === true;
  if (key === 'learn') return earned >= 1 || steps.learn === true || Boolean(steps.demo) || steps.guided === true;
  // 舊紀錄和跨電腦同步沒有離堂資料：後面的單元已經有星星，就當作做過。
  if (key === 'exit') return settledExit(steps.exit) || (earned >= 2 && Array.from({ length: UNITS - id }, (_, i) => id + 1 + i).some(later => stars(state, later) > 0));
  return false;
}
export const unitDone = (state, id) => STEPS.every(step => stepDone(state, id, step.key));
// 以前自由選單元時拿到的星星仍保留，所以有星星的單元維持開放。
export const unitOpen = (state, id) => id === 1 || unitDone(state, id - 1) || stars(state, id) > 0;
export const unitsDone = state => Array.from({ length: UNITS }, (_, i) => i + 1).filter(id => unitDone(state, id)).length;
export function stepOpen(state, id, key) {
  if (key === 'star3') return stepDone(state, id, key) || unitsDone(state) === UNITS;
  if (!unitOpen(state, id)) return false;
  const at = STEPS.findIndex(step => step.key === key);
  return at >= 0 && (stepDone(state, id, key) || STEPS.slice(0, at).every(step => stepDone(state, id, step.key)));
}
export const nextStep = (state, id) => STEPS.find(step => !stepDone(state, id, step.key))?.key || null;
// 首頁只給一個方向：先接著做還沒完成的單元，全部完成後才是進階挑戰。
export function nextPlace(state) {
  for (let id = 1; id <= UNITS; id++) if (!unitDone(state, id)) return { unit: id, step: nextStep(state, id) };
  for (let id = 1; id <= UNITS; id++) if (!stepDone(state, id, 'star3')) return { unit: id, step: 'star3' };
  return null;
}
