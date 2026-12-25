// 由 scripts/build-lesson-assets.cjs 產生，請勿直接修改。 原始檔是 list-lesson.jsx。
(() => {
// 1150801 的清單操作任務。改完後執行 npm run build:lesson-assets，產生 list-lesson.js。
const {
  useState,
  useEffect,
  useRef
} = React;
const {
  active: scenario
} = window.CourseScenarios;
const {
  items: scenarioItems
} = scenario.inventory;

// ==========================================
// 課程介紹標頭 (原網頁的保留資料)
// ==========================================
const LessonHeader = () => /*#__PURE__*/React.createElement("div", {
  "data-course-direction": "outline",
  className: "slide-up-fade mb-10"
}, /*#__PURE__*/React.createElement("button", {
  "data-course-direction": "outline",
  onClick: () => window.location.href = "1150800.html",
  className: "inline-flex items-center gap-2 text-sm font-bold text-slate-500 hover:text-indigo-600 transition-colors px-4 py-2 rounded-xl hover:bg-white border border-transparent hover:border-slate-200 hover:shadow-sm mb-6"
}, /*#__PURE__*/React.createElement("svg", {
  className: "w-4 h-4",
  fill: "none",
  stroke: "currentColor",
  viewBox: "0 0 24 24"
}, /*#__PURE__*/React.createElement("path", {
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: "2",
  d: "M10 19l-7-7m0 0l7-7m-7 7h18"
})), "\u8FD4\u56DE\u4EFB\u52D9\u5100\u8868\u677F"));
const demoList = [scenarioItems.supply.label, scenarioItems.priority.label, scenarioItems.repair.label];
function applyListOperation(list, operation, position, item) {
  const next = [...list];
  const index = Number(position) - 1;
  switch (operation) {
    case 'add':
      next.push(item);
      break;
    case 'insert':
      next.splice(index, 0, item);
      break;
    case 'replace':
      next[index] = item;
      break;
    case 'delete':
      next.splice(index, 1);
      break;
  }
  return next;
}
function makeListChallenge(number = 0) {
  const supplies = [scenarioItems.supply, scenarioItems.tool, scenarioItems.repair, scenarioItems.ore];
  const variant = number % supplies.length;
  const [first, second, third, fourth] = supplies.map((_, index) => supplies[(variant + index) % supplies.length].label);
  const priority = scenarioItems.priority.label;
  const targets = [[second, priority, first], [priority, second, fourth, third], [second, fourth], [third, second, priority, fourth]];
  return {
    number: variant,
    start: [first, priority, third],
    target: targets[variant]
  };
}
function compareLists(list, target) {
  if (list.length !== target.length) {
    return `項目數不同：目前有 ${list.length} 項，目標是 ${target.length} 項。`;
  }
  const firstDifference = target.findIndex((item, index) => list[index] !== item);
  return firstDifference === -1 ? '' : `第 ${firstDifference + 1} 項和目標不同。`;
}
function equipmentValue(value) {
  const text = value.trim();
  return Object.values(scenarioItems).find(item => item.name === text || item.label === text)?.label ?? text;
}
const demoFrames = [{
  insert: [0, 1, 2, null],
  add: [0, 1, 2, null],
  caption: '兩邊從相同的 3 項開始。準備放入一件新裝備。'
}, {
  insert: [0, 1, 3, null],
  add: [0, 1, 2, null],
  moving: 2,
  caption: '插入：原本的第 3 項先往下一格。'
}, {
  insert: [0, 2, 3, null],
  add: [0, 1, 2, null],
  moving: 1,
  caption: '插入：原本的第 2 項往下移，第 2 格空出來了。'
}, {
  insert: [0, 2, 3, 1],
  add: [0, 1, 2, null],
  caption: '新裝備放入第 2 格。插入後，共 4 項。'
}, {
  insert: [0, 2, 3, 1],
  add: [0, 1, 2, 3],
  caption: '添加：新裝備放到最後。也是 4 項，原有裝備的位置都一樣。'
}];
function DemoList({
  title,
  items,
  positions,
  deliverySlot,
  moving
}) {
  const count = positions.filter(position => position !== null).length;
  const ordered = positions.flatMap((position, index) => position === null ? [] : [{
    position,
    item: items[index]
  }]).sort((a, b) => a.position - b.position);
  return /*#__PURE__*/React.createElement("section", {
    className: "list-demo__panel",
    "aria-label": title
  }, /*#__PURE__*/React.createElement("header", null, /*#__PURE__*/React.createElement("h3", null, title), /*#__PURE__*/React.createElement("span", null, count, " \u9805")), /*#__PURE__*/React.createElement("ol", {
    className: "sr-only",
    role: "list"
  }, ordered.map(({
    position,
    item
  }) => /*#__PURE__*/React.createElement("li", {
    key: position
  }, "\u7B2C ", position + 1, " \u9805\uFF1A", item))), /*#__PURE__*/React.createElement("div", {
    className: "list-demo__slots",
    "aria-hidden": "true"
  }, [1, 2, 3, 4].map(slot => /*#__PURE__*/React.createElement("div", {
    key: slot,
    className: "list-demo__slot"
  }, /*#__PURE__*/React.createElement("span", null, slot))), items.map((item, index) => /*#__PURE__*/React.createElement("div", {
    key: item,
    className: "list-demo__tile",
    style: {
      '--slot': positions[index] ?? deliverySlot
    },
    "data-present": positions[index] !== null ? '' : undefined,
    "data-moving": index === moving ? '' : undefined,
    "data-new": index === items.length - 1 ? '' : undefined
  }, item))));
}
function ListDemo({
  onComplete
}) {
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  const finalFrame = demoFrames.length - 1;
  const current = demoFrames[frame];
  const newItem = scenarioItems.signal.label;
  const items = [...demoList, newItem];
  useEffect(() => {
    if (frame === finalFrame) {
      setPlaying(false);
      onComplete(true);
      return;
    }
    if (!playing) return;
    const timer = setTimeout(() => setFrame(frame + 1), 1500);
    return () => clearTimeout(timer);
  }, [frame, playing, onComplete, finalFrame]);
  function moveFrame(amount) {
    setPlaying(false);
    setFrame(Math.max(0, Math.min(finalFrame, frame + amount)));
  }
  function togglePlayback() {
    if (frame === finalFrame) setFrame(0);
    setPlaying(!playing);
  }
  return /*#__PURE__*/React.createElement("div", {
    className: "list-demo",
    "data-demo-frame": frame,
    "data-demo-playing": playing ? '' : undefined
  }, /*#__PURE__*/React.createElement("p", {
    className: "list-demo__incoming"
  }, "\u65B0\u88DD\u5099 ", /*#__PURE__*/React.createElement("span", null, newItem)), /*#__PURE__*/React.createElement("div", {
    className: "list-demo__compare"
  }, /*#__PURE__*/React.createElement(DemoList, {
    title: "\u63D2\u5165\u7B2C 2 \u9805",
    items: items,
    positions: current.insert,
    deliverySlot: 1,
    moving: current.moving
  }), /*#__PURE__*/React.createElement(DemoList, {
    title: "\u6DFB\u52A0\u5230\u6700\u5F8C",
    items: items,
    positions: current.add,
    deliverySlot: 3
  })), /*#__PURE__*/React.createElement("p", {
    className: "list-demo__caption",
    role: "status"
  }, current.caption), /*#__PURE__*/React.createElement("div", {
    className: "list-demo__controls"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: togglePlayback
  }, playing ? '暫停' : frame === finalFrame ? '重播示範' : frame === 0 ? '播放示範' : '繼續播放'), /*#__PURE__*/React.createElement("button", {
    type: "button",
    disabled: frame === 0,
    onClick: () => moveFrame(-1)
  }, "\u4E0A\u4E00\u683C"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    disabled: frame === finalFrame,
    onClick: () => moveFrame(1)
  }, "\u4E0B\u4E00\u683C"), /*#__PURE__*/React.createElement("span", null, frame + 1, " / ", demoFrames.length)));
}
function MissionList({
  title,
  items
}) {
  return /*#__PURE__*/React.createElement("div", {
    className: "list-mission__items"
  }, /*#__PURE__*/React.createElement("strong", null, title, "\uFF08", items.length, " \u9805\uFF09"), /*#__PURE__*/React.createElement("ol", {
    role: "list"
  }, items.map((item, index) => /*#__PURE__*/React.createElement("li", {
    key: index
  }, /*#__PURE__*/React.createElement("span", null, index + 1), /*#__PURE__*/React.createElement("span", null, item)))), !items.length && /*#__PURE__*/React.createElement("p", null, "\u76EE\u524D\u662F\u7A7A\u6E05\u55AE\u3002"));
}
const ListMissions = ({
  onChallenge
}) => {
  const [stage, setStage] = useState(0);
  const [base, setBase] = useState(demoList);
  const [selectedItem, setSelectedItem] = useState('');
  const [selectedLength, setSelectedLength] = useState('');
  const [result, setResult] = useState(null);
  const [feedback, setFeedback] = useState('');
  const [passed, setPassed] = useState(false);
  const titleRef = useRef(null);
  const titles = ['示範：添加與插入', '第 1 題：預測刪除後的清單'];
  useEffect(() => {
    if (stage > 0) titleRef.current.focus();
  }, [stage]);
  function showResult(next, text) {
    setResult(next);
    setFeedback(text);
  }
  function nextQuestion() {
    setBase(makePracticeList());
    setStage(stage + 1);
    setResult(null);
    setFeedback('');
    setPassed(false);
  }
  function checkPrediction(event) {
    event.preventDefault();
    if (!selectedItem || !selectedLength) return;
    const next = applyListOperation(base, 'delete', 2);
    const itemCorrect = selectedItem === next[1];
    const lengthCorrect = Number(selectedLength) === next.length;
    const correct = itemCorrect && lengthCorrect;
    const hints = [itemCorrect ? '' : '① 比較操作前後，找出補到第 2 項的裝備。', lengthCorrect ? '' : '② 重新點算操作後的清單有幾項。'].filter(Boolean);
    showResult(next, correct ? '預測正確。刪掉第 2 項後，原本的第 3 項往前補，清單少一項。' : hints.join(' '));
    setPassed(correct);
  }
  return /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-3xl shadow-lg p-3 sm:p-5 md:p-8 border-t-8 border-cyan-500 list-mission",
    "data-list-stage": stage
  }, /*#__PURE__*/React.createElement("h2", {
    ref: titleRef,
    tabIndex: "-1",
    className: "text-2xl font-black text-slate-800 mb-3"
  }, titles[stage]), stage === 0 ? /*#__PURE__*/React.createElement(ListDemo, {
    onComplete: setPassed
  }) : /*#__PURE__*/React.createElement("form", {
    onSubmit: checkPrediction,
    "data-book-unit": ""
  }, /*#__PURE__*/React.createElement("p", {
    className: "lesson-question lesson-question--spaced",
    "data-question-label": "\u9810\u6E2C\u984C"
  }, /*#__PURE__*/React.createElement("mark", {
    className: "quiz-keyword"
  }, "\u522A\u9664\u7B2C 2 \u9805"), "\u5F8C\uFF0C\u8ACB\u9810\u6E2C\u4E0B\u5217", /*#__PURE__*/React.createElement("mark", {
    className: "quiz-keyword"
  }, "\u5169\u500B\u7D50\u679C"), "\u3002"), /*#__PURE__*/React.createElement(MissionList, {
    title: "\u64CD\u4F5C\u524D",
    items: base
  }), /*#__PURE__*/React.createElement("fieldset", {
    disabled: passed
  }, /*#__PURE__*/React.createElement("div", {
    className: "grid w-full grid-cols-2 items-end gap-2"
  }, /*#__PURE__*/React.createElement("label", {
    htmlFor: "list-predict-item",
    className: "min-w-0"
  }, "\u2460 ", /*#__PURE__*/React.createElement("mark", {
    className: "quiz-keyword"
  }, "\u65B0\u7684\u7B2C 2 \u9805"), "\u662F\u54EA\u4EF6\u88DD\u5099\uFF1F", /*#__PURE__*/React.createElement("select", {
    id: "list-predict-item",
    className: "min-w-0",
    required: true,
    value: selectedItem,
    onChange: event => setSelectedItem(event.target.value)
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "\u8ACB\u9078\u4E00\u9805"), base.map(item => /*#__PURE__*/React.createElement("option", {
    key: item
  }, item)))), /*#__PURE__*/React.createElement("label", {
    htmlFor: "list-predict-length",
    className: "min-w-0"
  }, "\u2461 \u522A\u9664\u5F8C\uFF0C\u6E05\u55AE", /*#__PURE__*/React.createElement("mark", {
    className: "quiz-keyword"
  }, "\u5269\u5E7E\u9805"), "\uFF1F", /*#__PURE__*/React.createElement("select", {
    id: "list-predict-length",
    className: "min-w-0",
    required: true,
    value: selectedLength,
    onChange: event => setSelectedLength(event.target.value)
  }, /*#__PURE__*/React.createElement("option", {
    value: ""
  }, "\u8ACB\u9078\u6578\u91CF"), [base.length - 1, base.length, base.length + 1].map(length => /*#__PURE__*/React.createElement("option", {
    key: length
  }, length))))), /*#__PURE__*/React.createElement("button", {
    type: "submit"
  }, "\u6838\u5C0D\u5169\u500B\u9810\u6E2C"))), stage > 0 && /*#__PURE__*/React.createElement("div", {
    role: "status",
    className: "mt-3 space-y-2"
  }, result && /*#__PURE__*/React.createElement(MissionList, {
    title: "\u64CD\u4F5C\u5F8C",
    items: result
  }), feedback && /*#__PURE__*/React.createElement("p", null, feedback)), passed && /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-list-next": true,
    onClick: stage === 0 ? nextQuestion : onChallenge
  }, stage === 0 ? '開始刪除預測' : '開始整理目標清單'));
};
function ListGoalPanel({
  list,
  target,
  difference,
  message,
  onReset,
  onNewCase
}) {
  const heading = useRef(null);
  useEffect(() => heading.current.focus(), []);
  return /*#__PURE__*/React.createElement("aside", {
    className: "list-goal",
    "aria-labelledby": "list-goal-title"
  }, /*#__PURE__*/React.createElement("h2", {
    id: "list-goal-title",
    ref: heading,
    tabIndex: "-1"
  }, "\u7B2C 2 \u984C\uFF1A\u505A\u51FA\u76EE\u6A19\u6E05\u55AE"), /*#__PURE__*/React.createElement("p", {
    className: "lesson-question lesson-question--compact lesson-question--spaced",
    "data-question-label": "\u64CD\u4F5C\u984C"
  }, "\u7528\u60C5\u5883\u6309\u9215\u6216\u7A4D\u6728\u6574\u7406\u88DD\u5099\uFF0C\u8B93", /*#__PURE__*/React.createElement("mark", {
    class: "quiz-keyword"
  }, "\u6BCF\u4E00\u9805\u548C\u76EE\u6A19\u6E05\u55AE\u76F8\u540C"), "\u3002"), /*#__PURE__*/React.createElement("div", {
    className: "list-demo__compare"
  }, /*#__PURE__*/React.createElement(MissionList, {
    title: "\u76EE\u524D\u6E05\u55AE",
    items: list
  }), /*#__PURE__*/React.createElement(MissionList, {
    title: "\u76EE\u6A19\u6E05\u55AE",
    items: target
  })), /*#__PURE__*/React.createElement("p", {
    className: "list-goal__feedback",
    "data-match": difference ? undefined : '',
    role: "status"
  }, difference || '達成目標！項目、順序和數量都一致，可以完成這一步。'), /*#__PURE__*/React.createElement("p", {
    role: "status"
  }, message), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-2 list-goal__again"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onReset
  }, "\u91CD\u505A\u9019\u984C"), /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onNewCase
  }, "\u63DB\u4E00\u984C")));
}
function BlockInput({
  value,
  onChange,
  label
}) {
  return /*#__PURE__*/React.createElement("input", {
    type: "text",
    value: value,
    onChange: event => onChange(event.target.value),
    list: "list-equipment-options",
    "aria-label": label,
    className: "text-slate-900 text-center px-1 rounded-full bg-white shadow-inner mx-1 w-28"
  });
}
function BlockNumInput({
  value,
  onChange,
  label
}) {
  return /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    value: value,
    onChange: event => onChange(event.target.value),
    "aria-label": label,
    className: "text-slate-900 text-center px-1 rounded-full bg-white shadow-inner mx-1 w-12"
  });
}
function PlayBtn({
  onClick,
  label,
  action
}) {
  return /*#__PURE__*/React.createElement("button", {
    type: "button",
    onClick: onClick,
    "aria-label": label,
    "data-list-action": action,
    className: "bg-black/40 hover:bg-black/60 rounded-full w-9 h-9 flex items-center justify-center mr-2 cursor-pointer shrink-0"
  }, /*#__PURE__*/React.createElement("span", {
    "aria-hidden": "true"
  }, "\u25B6"));
}
const SandboxMode = ({
  list,
  setList,
  setMessage
}) => {
  const [useItemIndex, setUseItemIndex] = useState('1');
  const [removeItemIndex, setRemoveItemIndex] = useState('1');
  const [scenarioInsertIndex, setScenarioInsertIndex] = useState('1');
  const [scenarioReplaceIndex, setScenarioReplaceIndex] = useState('1');
  const [addValue, setAddValue] = useState(scenarioItems.repair.label);
  const [deleteIndex, setDeleteIndex] = useState('1');
  const [insertValue, setInsertValue] = useState(scenarioItems.tool.label);
  const [insertIndex, setInsertIndex] = useState('2');
  const [replaceIndex, setReplaceIndex] = useState('1');
  const [replaceValue, setReplaceValue] = useState(scenarioItems.core.label);
  const [getItemIndex, setGetItemIndex] = useState('1');
  const [containsValue, setContainsValue] = useState(scenarioItems.ore.label);

  // --- 情境區專用功能 ---
  const collectItem = itemName => {
    setList(applyListOperation(list, 'add', null, itemName));
    setMessage(`⚔️ 指揮官收集了「${itemName}」！這在程式裡等於使用了【添加 (${itemName}) 到清單】積木喔。`);
  };
  const handleScenarioInsert = () => {
    const idx = Number(scenarioInsertIndex);
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length + 1) {
      setMessage(`要插入的位置必須是第 1 到第 ${list.length + 1} 項。`);
      return;
    }
    setList(applyListOperation(list, 'insert', idx, scenarioItems.priority.label));
    setMessage(`🛡️ 系統將「${scenarioItems.priority.label}」緊急排入第 ${idx} 項！這在程式裡等於使用了【插入】積木。`);
  };
  const handleScenarioReplace = () => {
    const idx = Number(scenarioReplaceIndex);
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length) {
      setMessage(`⚠️ 找不到第 ${idx} 項裝備，升級失敗！`);
      return;
    }
    const oldItem = list[idx - 1];
    setList(applyListOperation(list, 'replace', idx, scenarioItems.upgrade.label));
    setMessage(`✨ 系統把第 ${idx} 項的「${oldItem}」升級成「${scenarioItems.upgrade.label}」了！這等於使用了【替換】積木。`);
  };
  const useFirstItem = () => {
    if (list.length === 0) {
      setMessage("⚠️ 裝備庫是空的！沒有資源可以使用。");
      return;
    }
    const item = list[0];
    setList(applyListOperation(list, 'delete', 1));
    setMessage(`✨ 指揮官消耗了「${item}」！這等於使用了【刪除清單的第 (1) 項】積木。後方的物資自動往前遞補了！`);
  };
  const handleUseNthItem = () => {
    const idx = Number(useItemIndex);
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length) {
      setMessage(`⚠️ 裝備庫裡沒有第 ${idx} 項裝備喔！請確認輸入的編號。`);
      return;
    }
    const item = list[idx - 1];
    setList(applyListOperation(list, 'delete', idx));
    setMessage(`✨ 指揮官使用了第 ${idx} 項的「${item}」！這相當於先用【第 (${idx}) 項】讀取它，再用【刪除第 (${idx}) 項】移除它。`);
  };
  const handleRemoveNthItem = () => {
    const idx = Number(removeItemIndex);
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length) {
      setMessage(`⚠️ 找不到第 ${idx} 項裝備，無法移除！`);
      return;
    }
    const item = list[idx - 1];
    setList(applyListOperation(list, 'delete', idx));
    setMessage(`🗑️ 指揮官把第 ${idx} 項的「${item}」拋棄了！等於直接使用了【刪除清單的第 (${idx}) 項】積木。`);
  };

  // --- 積木區專用功能 ---
  const handleAdd = () => {
    const itemName = equipmentValue(addValue);
    if (!itemName) {
      setMessage("請輸入要加入的物資！");
      return;
    }
    setList(applyListOperation(list, 'add', null, itemName));
    setMessage(`👉 已將「${itemName}」存入清單的最後面！目前長度變為 ${list.length + 1}。`);
  };
  const handleDelete = () => {
    const idx = Number(deleteIndex);
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length) {
      setMessage("❌ 找不到這個編號！請輸入正確的項目編號。");
      return;
    }
    const deletedItem = list[idx - 1];
    setList(applyListOperation(list, 'delete', idx));
    setMessage(`🗑️ 已刪除第 ${idx} 項的「${deletedItem}」。後面的項目會自動往前遞補喔！`);
  };
  const handleDeleteAll = () => {
    setList([]);
    setMessage("🌪️ 已經清空整個星艦裝備庫了！現在清單長度是 0。");
  };
  const handleInsert = () => {
    const itemName = equipmentValue(insertValue);
    const idx = Number(insertIndex);
    if (!itemName) {
      setMessage("請輸入要插入的物資！");
      return;
    }
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length + 1) {
      setMessage(`❌ 無法插入！編號只能是 1 到 ${list.length + 1} 之間。`);
      return;
    }
    setList(applyListOperation(list, 'insert', idx, itemName));
    setMessage(`➡️ 已將「${itemName}」配置進第 ${idx} 個位置。原本在它後面的項目都往後退一格了！`);
  };
  const handleReplace = () => {
    const itemName = equipmentValue(replaceValue);
    const idx = Number(replaceIndex);
    if (!itemName) {
      setMessage("請輸入要替換成什麼物資！");
      return;
    }
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length) {
      setMessage("❌ 找不到這個編號，無法替換！");
      return;
    }
    const oldItem = list[idx - 1];
    setList(applyListOperation(list, 'replace', idx, itemName));
    setMessage(`🔄 已將第 ${idx} 項原本的「${oldItem}」直接覆蓋替換成「${itemName}」！`);
  };
  const handleGetItem = () => {
    const idx = Number(getItemIndex);
    if (!Number.isInteger(idx) || idx < 1 || idx > list.length) {
      setMessage("❌ 找不到這個編號！");
      return;
    }
    setMessage(`🔍 第 ${idx} 項裡裝的物資是：「${list[idx - 1]}」`);
  };
  const handleLength = () => {
    setMessage(`📏 目前裝備庫的總長度（共有幾個項目）是：${list.length}`);
  };
  const handleContains = () => {
    const itemName = equipmentValue(containsValue);
    if (!itemName) {
      setMessage("請輸入要檢查的物資！");
      return;
    }
    const isContain = list.includes(itemName);
    setMessage(isContain ? `✅ 掃描完成！裝備庫裡面包含「${itemName}」。` : `❌ 掃描完成！裝備庫裡面不包含「${itemName}」。`);
  };
  return /*#__PURE__*/React.createElement("div", {
    className: "animate-[fadeIn_0.5s_ease-out]"
  }, /*#__PURE__*/React.createElement("datalist", {
    id: "list-equipment-options"
  }, Object.values(scenarioItems).map(item => /*#__PURE__*/React.createElement("option", {
    key: item.name,
    value: item.name
  }))), /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl shadow-md p-6 mb-8 border-t-8 border-indigo-500"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-2xl font-bold text-slate-800 mb-3 flex items-center gap-2"
  }, "\u7528\u6E05\u55AE\u7BA1\u7406\u661F\u8266\u88DD\u5099"), /*#__PURE__*/React.createElement("p", {
    className: "text-slate-600 mb-4 bg-indigo-50 p-3 rounded-lg border border-indigo-100 text-sm leading-relaxed"
  }, "\u7528\u6536\u96C6\u3001\u63D2\u5165\u3001\u5347\u7D1A\u6216\u79FB\u9664\u8ABF\u6574\u76EE\u524D\u6E05\u55AE\u3002"), /*#__PURE__*/React.createElement("div", {
    className: "space-y-4"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-500 mb-2"
  }, "1. \u63A2\u7D22\u4E26\u6536\u96C6\u7269\u8CC7 (\u6DFB\u52A0\u9805\u76EE)"), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-2"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-list-action": "scenario-add-supply",
    onClick: () => collectItem(scenarioItems.supply.label),
    className: "bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-4 py-2 rounded-xl font-bold shadow-sm transition-transform active:scale-95 flex items-center gap-1"
  }, scenarioItems.supply.collect), /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-list-action": "scenario-add-tool",
    onClick: () => collectItem(scenarioItems.tool.label),
    className: "bg-slate-50 hover:bg-slate-200 text-slate-700 border border-slate-300 px-4 py-2 rounded-xl font-bold shadow-sm transition-transform active:scale-95 flex items-center gap-1"
  }, scenarioItems.tool.collect), /*#__PURE__*/React.createElement("button", {
    onClick: () => collectItem(scenarioItems.repair.label),
    className: "bg-pink-50 hover:bg-pink-100 text-pink-700 border border-pink-200 px-4 py-2 rounded-xl font-bold shadow-sm transition-transform active:scale-95 flex items-center gap-1"
  }, scenarioItems.repair.collect), /*#__PURE__*/React.createElement("button", {
    onClick: () => collectItem(scenarioItems.ore.label),
    className: "bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-4 py-2 rounded-xl font-bold shadow-sm transition-transform active:scale-95 flex items-center gap-1"
  }, scenarioItems.ore.collect))), /*#__PURE__*/React.createElement("div", {
    className: "pt-2 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-500 mb-2"
  }, "2. \u7DCA\u6025\u9632\u79A6 (\u63D2\u5165\u9805\u76EE)"), /*#__PURE__*/React.createElement("div", {
    className: "bg-cyan-50 border border-cyan-200 rounded-xl flex flex-wrap items-center shadow-sm p-1 pr-3 max-w-full"
  }, /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-list-action": "scenario-insert",
    onClick: handleScenarioInsert,
    className: "hover:bg-cyan-100 text-cyan-700 px-3 py-1.5 rounded-lg font-bold transition-transform active:scale-95 flex items-center gap-1"
  }, "\uD83D\uDEE1\uFE0F \u63D2\u5165 ", scenarioItems.priority.search ?? scenarioItems.priority.name, " \u5230\u7B2C"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    "aria-label": "\u7DCA\u6025\u9632\u79A6\u63D2\u5165\u4F4D\u7F6E",
    value: scenarioInsertIndex,
    onChange: e => setScenarioInsertIndex(e.target.value),
    className: "w-12 text-center border border-cyan-300 rounded mx-1 py-1 outline-none font-bold bg-white"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-cyan-700 font-bold"
  }, "\u9805"))), /*#__PURE__*/React.createElement("div", {
    className: "pt-2 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-500 mb-2"
  }, "3. \u88DD\u5099\u5347\u7D1A (\u66FF\u63DB\u9805\u76EE)"), /*#__PURE__*/React.createElement("div", {
    className: "bg-indigo-50 border border-indigo-200 rounded-xl flex flex-wrap items-center shadow-sm p-1 pr-3 max-w-full"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: handleScenarioReplace,
    className: "hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg font-bold transition-transform active:scale-95 flex items-center gap-1"
  }, "\u2728 \u5C07\u7B2C"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    "aria-label": "\u8981\u5347\u7D1A\u7684\u9805\u6B21",
    value: scenarioReplaceIndex,
    onChange: e => setScenarioReplaceIndex(e.target.value),
    className: "w-12 text-center border border-indigo-300 rounded mx-1 py-1 outline-none font-bold bg-white"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-indigo-700 font-bold"
  }, "\u9805\u5347\u7D1A\u70BA ", scenarioItems.upgrade.name))), /*#__PURE__*/React.createElement("div", {
    className: "pt-2 border-t border-slate-100"
  }, /*#__PURE__*/React.createElement("h3", {
    className: "text-sm font-bold text-slate-500 mb-2"
  }, "4. \u4F7F\u7528\u6216\u7BA1\u7406\u7269\u8CC7 (\u8B80\u53D6\u8207\u522A\u9664)"), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-col gap-3"
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("button", {
    type: "button",
    "data-list-action": "scenario-delete-first",
    onClick: useFirstItem,
    className: "bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-4 py-2 rounded-xl font-bold shadow-sm transition-transform active:scale-95 flex items-center gap-1"
  }, "\u2728 \u6D88\u8017\u6700\u512A\u5148\u9806\u4F4D\u7269\u8CC7 (\u7B2C 1 \u9805)")), /*#__PURE__*/React.createElement("div", {
    className: "flex flex-wrap gap-3"
  }, /*#__PURE__*/React.createElement("div", {
    className: "bg-blue-50 border border-blue-200 rounded-xl flex flex-wrap items-center shadow-sm p-1 pr-3 max-w-full"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: handleUseNthItem,
    className: "hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg font-bold transition-transform active:scale-95 flex items-center gap-1"
  }, "\u2728 \u6D88\u8017\u7B2C"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    "aria-label": "\u8981\u6D88\u8017\u7684\u9805\u6B21",
    value: useItemIndex,
    onChange: e => setUseItemIndex(e.target.value),
    className: "w-12 text-center border border-blue-300 rounded mx-1 py-1 outline-none font-bold bg-white"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-blue-700 font-bold"
  }, "\u9805\u88DD\u5099")), /*#__PURE__*/React.createElement("div", {
    className: "bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center shadow-sm p-1 pr-3 max-w-full"
  }, /*#__PURE__*/React.createElement("button", {
    onClick: handleRemoveNthItem,
    className: "hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg font-bold transition-transform active:scale-95 flex items-center gap-1"
  }, "\uD83D\uDDD1\uFE0F \u79FB\u9664\u7B2C"), /*#__PURE__*/React.createElement("input", {
    type: "number",
    min: "1",
    "aria-label": "\u8981\u79FB\u9664\u7684\u9805\u6B21",
    value: removeItemIndex,
    onChange: e => setRemoveItemIndex(e.target.value),
    className: "w-12 text-center border border-slate-300 rounded mx-1 py-1 outline-none font-bold bg-white"
  }), /*#__PURE__*/React.createElement("span", {
    className: "text-slate-700 font-bold"
  }, "\u9805\u88DD\u5099")))))), /*#__PURE__*/React.createElement("a", {
    className: "list-goal-link",
    href: "#list-goal-title"
  }, "\u67E5\u770B\u76EE\u524D\u8207\u76EE\u6A19\u6E05\u55AE")), /*#__PURE__*/React.createElement("div", {
    className: "bg-white rounded-2xl shadow-md p-6 border-t-8 border-[#ff661a]"
  }, /*#__PURE__*/React.createElement("h2", {
    className: "text-2xl font-bold text-slate-800 mb-3 flex items-center gap-2"
  }, "\u7528\u7A4D\u6728\u64CD\u4F5C\u6E05\u55AE"), /*#__PURE__*/React.createElement("p", {
    className: "text-slate-600 mb-6 bg-orange-50 p-3 rounded-lg border border-orange-100 text-sm leading-relaxed"
  }, "\u586B\u597D\u88DD\u5099\u6216\u4F4D\u7F6E\uFF0C\u518D\u6309\u7A4D\u6728\u5DE6\u5074\u7684\u300C\u25B6\u300D\u57F7\u884C\u3002"), /*#__PURE__*/React.createElement("div", {
    className: "space-y-4 overflow-x-auto pb-4"
  }, /*#__PURE__*/React.createElement("div", {
    className: "scratch-list-color text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#cc5214] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleAdd,
    label: "\u57F7\u884C\u6DFB\u52A0",
    action: "add"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap"
  }, "\u6DFB\u52A0 ", /*#__PURE__*/React.createElement(BlockInput, {
    value: addValue,
    onChange: setAddValue,
    label: "\u8981\u6DFB\u52A0\u7684\u88DD\u5099"
  }), " \u5230 [\u661F\u8266\u88DD\u5099\u5EAB]")), /*#__PURE__*/React.createElement("div", {
    className: "scratch-list-color text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#cc5214] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleDelete,
    label: "\u57F7\u884C\u522A\u9664",
    action: "delete"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap"
  }, "\u522A\u9664 [\u661F\u8266\u88DD\u5099\u5EAB] \u7684\u7B2C ", /*#__PURE__*/React.createElement(BlockNumInput, {
    value: deleteIndex,
    onChange: setDeleteIndex,
    label: "\u8981\u522A\u9664\u7684\u9805\u6B21"
  }), " \u9805")), /*#__PURE__*/React.createElement("div", {
    className: "scratch-list-color text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#cc5214] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleDeleteAll,
    label: "\u57F7\u884C\u6E05\u7A7A\u6E05\u55AE",
    action: "clear"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap"
  }, "\u522A\u9664 [\u661F\u8266\u88DD\u5099\u5EAB] \u7684\u6240\u6709\u9805\u76EE")), /*#__PURE__*/React.createElement("hr", {
    className: "my-4 border-slate-200"
  }), /*#__PURE__*/React.createElement("div", {
    className: "scratch-list-color text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#cc5214] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleInsert,
    label: "\u57F7\u884C\u63D2\u5165",
    action: "insert"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap"
  }, "\u63D2\u5165 ", /*#__PURE__*/React.createElement(BlockInput, {
    value: insertValue,
    onChange: setInsertValue,
    label: "\u8981\u63D2\u5165\u7684\u88DD\u5099"
  }), " \u5230 [\u661F\u8266\u88DD\u5099\u5EAB] \u7684\u7B2C ", /*#__PURE__*/React.createElement(BlockNumInput, {
    value: insertIndex,
    onChange: setInsertIndex,
    label: "\u8981\u63D2\u5165\u7684\u9805\u6B21"
  }), " \u9805")), /*#__PURE__*/React.createElement("div", {
    className: "scratch-list-color text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#cc5214] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleReplace,
    label: "\u57F7\u884C\u66FF\u63DB",
    action: "replace"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap"
  }, "\u5C07 [\u661F\u8266\u88DD\u5099\u5EAB] \u7684\u7B2C ", /*#__PURE__*/React.createElement(BlockNumInput, {
    value: replaceIndex,
    onChange: setReplaceIndex,
    label: "\u8981\u66FF\u63DB\u7684\u9805\u6B21"
  }), " \u9805\u66FF\u63DB\u70BA ", /*#__PURE__*/React.createElement(BlockInput, {
    value: replaceValue,
    onChange: setReplaceValue,
    label: "\u8981\u66FF\u63DB\u7684\u88DD\u5099"
  }))), /*#__PURE__*/React.createElement("hr", {
    className: "my-4 border-slate-200"
  }), /*#__PURE__*/React.createElement("div", {
    className: "bg-[#9966ff] text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#7a52cc] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleGetItem,
    label: "\u8B80\u53D6\u88DD\u5099",
    action: "read"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap flex items-center"
  }, "\u8AAA\u51FA", /*#__PURE__*/React.createElement("span", {
    className: "scratch-reporter px-3 py-1 mx-2 flex items-center border border-[#cc5214]"
  }, "[\u661F\u8266\u88DD\u5099\u5EAB] \u7684\u7B2C ", /*#__PURE__*/React.createElement(BlockNumInput, {
    value: getItemIndex,
    onChange: setGetItemIndex,
    label: "\u8981\u8B80\u53D6\u7684\u9805\u6B21"
  }), " \u9805"))), /*#__PURE__*/React.createElement("div", {
    className: "bg-[#9966ff] text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#7a52cc] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleLength,
    label: "\u8B80\u53D6\u6E05\u55AE\u9577\u5EA6",
    action: "length"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap flex items-center"
  }, "\u8AAA\u51FA", /*#__PURE__*/React.createElement("span", {
    className: "scratch-reporter px-3 py-1 mx-2 flex items-center border border-[#cc5214]"
  }, "[\u661F\u8266\u88DD\u5099\u5EAB] \u7684\u9577\u5EA6"))), /*#__PURE__*/React.createElement("div", {
    className: "bg-[#9966ff] text-white p-2 rounded-lg flex items-center shadow-md select-none w-max border-b-4 border-[#7a52cc] active:border-b-0 active:translate-y-1 transition-all"
  }, /*#__PURE__*/React.createElement(PlayBtn, {
    onClick: handleContains,
    label: "\u6AA2\u67E5\u662F\u5426\u5305\u542B\u88DD\u5099",
    action: "contains"
  }), /*#__PURE__*/React.createElement("span", {
    className: "font-bold text-lg tracking-wide whitespace-nowrap flex items-center"
  }, "\u8AAA\u51FA", /*#__PURE__*/React.createElement("span", {
    className: "scratch-boolean py-1 mx-2 flex items-center border border-[#cc5214]"
  }, "[\u661F\u8266\u88DD\u5099\u5EAB] \u5305\u542B ", /*#__PURE__*/React.createElement(BlockInput, {
    value: containsValue,
    onChange: setContainsValue,
    label: "\u8981\u67E5\u8A62\u7684\u88DD\u5099"
  }), " \uFF1F")))), /*#__PURE__*/React.createElement("a", {
    className: "list-goal-link",
    href: "#list-goal-title"
  }, "\u67E5\u770B\u76EE\u524D\u8207\u76EE\u6A19\u6E05\u55AE")));
};

// ==========================================
// 主程式 (控制階段切換與版面)
// ==========================================
const practiceItemPool = [scenarioItems.supply.label, scenarioItems.tool.label, scenarioItems.repair.label, scenarioItems.ore.label, scenarioItems.priority.label, scenarioItems.signal.label, scenarioItems.engine.label];
let previousPracticeList = '';
function makePracticeList() {
  let result;
  let attempts = 0;
  do {
    result = [...practiceItemPool];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [result[i], result[j]] = [result[j], result[i]];
    }
    result = result.slice(0, 3 + Math.floor(Math.random() * 3));
  } while (result.join(',') === previousPracticeList && ++attempts < 12);
  if (result.join(',') === previousPracticeList) result.reverse();
  previousPracticeList = result.join(',');
  return result;
}
function App() {
  const [challenge, setChallenge] = useState(null);
  const [list, setList] = useState([]);
  const [message, setMessage] = useState('');
  const difference = challenge ? compareLists(list, challenge.target) : '';
  const missionComplete = challenge && !difference;
  function openChallenge(number) {
    const next = makeListChallenge(number);
    setChallenge(next);
    setList(next.start);
    setMessage('');
  }
  return /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement(LessonHeader, null), /*#__PURE__*/React.createElement("div", {
    id: "route-list-missions",
    "data-lesson-activity": missionComplete ? '' : undefined,
    "data-lesson-challenge": challenge ? '' : undefined,
    className: challenge ? 'list-challenge' : 'pb-6'
  }, challenge ? /*#__PURE__*/React.createElement(React.Fragment, null, /*#__PURE__*/React.createElement(ListGoalPanel, {
    list: list,
    target: challenge.target,
    difference: difference,
    message: message,
    onReset: () => openChallenge(challenge.number),
    onNewCase: () => openChallenge(challenge.number + 1)
  }), /*#__PURE__*/React.createElement(SandboxMode, {
    list: list,
    setList: setList,
    setMessage: setMessage
  })) : /*#__PURE__*/React.createElement(ListMissions, {
    onChallenge: () => openChallenge(0)
  })), /*#__PURE__*/React.createElement("div", {
    className: "mt-12 pt-8 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 pb-8"
  }, /*#__PURE__*/React.createElement("a", {
    "data-course-direction": "outline",
    href: "1150800.html",
    className: "w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-white border border-slate-200 text-slate-600 font-bold rounded-xl hover:bg-slate-50 hover:text-cyan-600 transition-colors shadow-sm"
  }, /*#__PURE__*/React.createElement("svg", {
    className: "w-5 h-5",
    fill: "none",
    stroke: "currentColor",
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    strokeLinecap: "round",
    strokeLinejoin: "round",
    strokeWidth: "2",
    d: "M10 19l-7-7m0 0l7-7m-7 7h18"
  })), "\u4E0A\u4E00\u55AE\u5143 (\u4EFB\u52D9\u9996\u9801)"), /*#__PURE__*/React.createElement("a", {
    "data-course-direction": "next",
    href: "1150802.html",
    className: "w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-cyan-600 text-white font-bold rounded-xl hover:bg-cyan-700 transition-colors shadow-sm"
  }, "\u4E0B\u4E00\u55AE\u5143", /*#__PURE__*/React.createElement("svg", {
    className: "w-5 h-5",
    fill: "none",
    stroke: "currentColor",
    viewBox: "0 0 24 24"
  }, /*#__PURE__*/React.createElement("path", {
    strokeLinecap: "round",
    strokeLinejoin: "round",
    strokeWidth: "2",
    d: "M14 5l7 7m0 0l-7 7m7-7H3"
  })))));
}
const root = ReactDOM.createRoot(document.getElementById('app-container'));
root.render( /*#__PURE__*/React.createElement(App, null));
})();
