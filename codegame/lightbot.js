(() => {
    'use strict';
    const levels = window.CodeGameLevels, { Machine, copyPrograms, countChanges, CONDITIONS } = window.CodeGameEngine;
    const $ = id => document.getElementById(id), groups = ['基礎', '程序', '迴圈', '除錯', '條件'];
    const actions = { forward: ['↑', '前進'], left: ['↶', '左轉'], right: ['↷', '右轉'], jump: ['⇧', '跳躍'], light: ['☀', '點燈'], p1: ['P1', '程序 1'], p2: ['P2', '程序 2'], ifgreen: ['◆?', '如果綠'], ifpurple: ['●?', '如果紫'] };
    const colorNames = { green: '綠色', purple: '紫色' };
    const teacherView = window.TeacherDemo.isOn();
    let storage; try { storage = window.localStorage; } catch { storage = null; }
    // 教師示範從空白開始，紀錄只留在這一頁，不會讀到或改到這臺電腦上學生的紀錄。
    if (teacherView) { const memory = new Map(); storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => { memory.set(key, value); } }; }
    const { guides, demos } = window.CodeGameGuides;
    const store = new window.CodeGameProgress.ProgressStore(storage, levels), renderer = new window.CodeGameRenderer.Renderer($('game-board'));
    function normalizeStudent(value) {
        if (!value || !['name', 'studentId', 'className'].every(key => typeof value[key] === 'string' && value[key].trim())) throw new TypeError('請填入姓名、學號與班級。');
        if (value.name.trim().length > 80 || value.studentId.trim().length > 40 || value.className.trim().length > 40) throw new TypeError('學生資料超過欄位長度限制。');
        return { name: value.name.trim(), studentId: value.studentId.trim(), className: value.className.trim(), source: typeof value.source === 'string' ? value.source.slice(0, 40) : '手動設定' };
    }
    // 還沒填資料時先用這組代號；填好後，之前的進度會帶過去。
    const guest = { name: '訪客', studentId: '1510100', className: '11501', source: '示範學生' };
    let student = guest;
    try { const saved = storage?.getItem('codegame.student.v1'); if (saved) student = normalizeStudent(JSON.parse(saved)); if (student.name === '王小明' && student.studentId === guest.studentId) student = guest; } catch { /* Use the demo profile if saved data is damaged. */ }
    let record = store.load(student), level = levels.find(item => item.id === record.currentLevel) || levels[0];
    let selected = { section: 'main', index: 0 }, machine, autoplay = false, timeout = null, sessionMs = 0, checkpoint = performance.now();
    let browsingLevels = false;
    let changed = false; // 進入這一關後有沒有改過程式
    let whyFailed = ''; // 上次沒過關的原因，頁尾也會顯示
    let suspect = null; // 上次沒過關時，最可能要修改的格子
    let previewRenderers = [];
    const cards = window.CodeGameCards;
    const cardDrag = new cards.CardDrag({
        context: () => ({ level, programs: entry().programs }),
        start: () => { stop(); status('拖動圖卡到程式格；放開即可放入，按 Esc 取消。'); },
        commit: plan => applyPlan(plan),
        cancelled: () => status('未放入圖卡，原指令仍保留。')
    });
    // 關卡列表可回看已開放的關卡，通過前一關才開啟下一關。
    document.querySelector('.level-panel').hidden = !teacherView;
    document.body.classList.toggle('teacher-route', teacherView);
    function levelOpen(item) { const index = levels.indexOf(item); return teacherView || index <= 0 || Boolean(record.levels[levels[index - 1].id]?.completed) || Boolean(record.levels[item.id]?.completed) || record.opened.includes(item.id); }
    function firstOpenUnfinished() { return levels.find(item => levelOpen(item) && !record.levels[item.id]?.completed) || [...levels].reverse().find(levelOpen); }
    function entry() { return record.levels[level.id] ||= { programs: startPrograms(), attempts: 0, fails: 0, elapsedMs: 0, completed: false, bestCommands: null, bestProgram: null, completedAt: null, lastRun: null }; }
    // 除錯關一開始就有排好的程式，其他關從空白開始。
    function startPrograms() { return copyPrograms(level.broken || { main: [], p1: [], p2: [] }); }
    const changes = () => level.fixes ? countChanges(level.broken, entry().programs) : 0;
    function collectTime() { const now = performance.now(); if (!document.hidden) { const elapsed = Math.max(0, Math.round(now - checkpoint)); sessionMs += elapsed; if (!browsingLevels) entry().elapsedMs += elapsed; } checkpoint = now; }
    const duration = ms => { const seconds = Math.floor(ms / 1000); return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`; };
    function exportData() { return JSON.parse(JSON.stringify({ version: 1, game: 'codegame-codehour', savedAt: new Date().toISOString(), student, progress: record })); }
    let replaced = false; // 紀錄剛被進度檔取代：重新載入前不能再把舊的存回去
    const recordStamp = () => { try { return storage?.getItem('unforte-progress-restored') ?? null; } catch { return null; } };
    const openedWith = recordStamp(), reloadIfReplaced = () => { if (replaced || recordStamp() === openedWith) return; replaced = true; location.reload(); };
    window.addEventListener('storage', event => { if (event.key === 'unforte-progress-restored') reloadIfReplaced(); });
    window.addEventListener('pageshow', reloadIfReplaced); // 按瀏覽器的上一頁回來時
    function save() { if (replaced) return; const ok = store.save(student, record); $('save-status').textContent = teacherView ? '示範中，不會存檔' : ok ? '進度儲存於此瀏覽器' : '無法儲存；請下載紀錄備份'; $('save-status').classList.toggle('error', !ok); window.dispatchEvent(new CustomEvent('codegame:progress', { detail: exportData() })); }
    function status(message, tone = '') { $('game-status').textContent = message; $('game-status').className = `game-status ${tone}`; }
    function stop() { clearTimeout(timeout); timeout = null; autoplay = false; $('run-program').textContent = machine?.status === 'running' ? '繼續執行' : '執行程式'; updateGuide(); }
    function reset(message = '拖曳或點選圖卡，排好後執行程式。') { machine = new Machine(level, entry().programs); stop(); renderer.set(level, machine.snapshot()); updateBoard(); renderPrograms(); status(message); updateGuide(); }
    const isGuest = () => student.source === '示範學生';
    function renderStudent() { $('student-name').textContent = isGuest() ? 'CodeGame 點亮任務' : student.name; $('student-tags').hidden = isGuest(); $('student-id').textContent = student.studentId; $('student-class').textContent = student.className; }
    const bonusGoal = item => item.fixes ? item.fixes.star : guides[item.id].par;
    const bonusRule = item => item.fixes ? `只改 ${bonusGoal(item)} 處` : `${bonusGoal(item)} 張以內`;
    const hasBonus = item => { const data = record.levels[item.id], best = item.fixes ? data?.bestChanges : data?.bestCommands; return Boolean(best) && best <= bonusGoal(item); };
    const allDone = () => levels.every(item => record.levels[item.id]?.completed);
    function renderNav() {
        $('total-complete').textContent = `${levels.filter(item => record.levels[item.id]?.completed).length} / ${levels.length}`;
        previewRenderers.forEach(preview => preview.observer.disconnect());
        previewRenderers = [];
        const fragment = document.createDocumentFragment();
        const previews = [];
        groups.forEach((name, index) => {
            const groupLevels = levels.filter(item => item.group === index + 1);
            const section = document.createElement('section'); section.className = 'level-group'; section.dataset.group = index + 1;
            const heading = document.createElement('h3'); heading.textContent = `${index + 1} · ${name}`;
            const progress = document.createElement('span'); progress.className = 'group-progress'; progress.textContent = `已完成 ${groupLevels.filter(item => record.levels[item.id]?.completed).length}／${groupLevels.length}`;
            heading.append(progress); section.append(heading);
            const buttons = document.createElement('div'); buttons.className = 'level-buttons';
            groupLevels.forEach(item => {
                const open = levelOpen(item), completed = Boolean(record.levels[item.id]?.completed), current = item.id === level.id;
                const button = document.createElement('button'); button.type = 'button'; button.className = `level-button${open ? '' : ' is-locked'}${completed ? ' is-complete' : ''}`;
                const compact = document.createElement('span'); compact.className = 'level-compact'; compact.textContent = `${item.number}${completed ? ' ✓' : open ? '' : ' 🔒'}`;
                const preview = document.createElement('canvas'); preview.className = 'level-preview'; preview.setAttribute('aria-hidden', 'true');
                const caption = document.createElement('span'); caption.className = 'level-caption';
                const number = document.createElement('span'); number.className = 'level-number'; number.textContent = item.id;
                const title = document.createElement('span'); title.className = 'level-name'; title.textContent = item.title;
                const state = document.createElement('span'); state.className = 'level-state'; state.textContent = completed ? hasBonus(item) ? '✓ 已完成 ⭐' : '✓ 已完成・可再拿加分星' : current ? '目前關卡' : open ? '可以挑戰' : '通過前一關後開啟';
                caption.append(number, title, state); button.append(compact, preview, caption); previews.push({ canvas: preview, item });
                button.title = open ? `${item.id} ${item.title}` : `${item.id} ${item.title}：過前一關後開啟`; button.setAttribute('aria-label', `${button.title}${record.levels[item.id]?.completed ? '，已完成' : ''}`); if (item.id === level.id) button.setAttribute('aria-current', 'true'); button.disabled = !open;
                button.addEventListener('click', () => {
                    if (browsingLevels && item.id === level.id) {
                        resumeLevel();
                    } else {
                        selectLevel(item.id);
                        $('level-title').focus();
                    }
                });
                buttons.append(button);
            }); section.append(buttons); fragment.append(section);
        }); $('level-list').replaceChildren(fragment);
        previews.forEach(({ canvas, item }) => {
            const preview = new window.CodeGameRenderer.Renderer(canvas);
            preview.set(item, new Machine(item, { main: [], p1: [], p2: [] }).snapshot());
            previewRenderers.push(preview);
        });
    }
    function setLevelListVisible(visible) {
        browsingLevels = visible;
        document.body.classList.toggle('level-list-view', visible);
        document.querySelector('.level-panel').hidden = !teacherView && !visible;
        document.querySelector('.play-area').hidden = visible;
        $('back-to-levels').hidden = visible;
        $('resume-level').hidden = !visible;
        $('game-foot').hidden = visible;
    }
    function resumeLevel() {
        collectTime();
        setLevelListVisible(false);
        renderer.draw();
        $('level-title').focus();
    }
    function renderPrograms() {
        const fragment = document.createDocumentFragment(), programs = entry().programs;
        ['main', 'p1', 'p2'].forEach(section => {
            if (!level.capacity[section]) return;
            const wrapper = document.createElement('div'); wrapper.className = 'program-section'; const heading = document.createElement('h3'); heading.textContent = `${section === 'main' ? '主程式' : section.toUpperCase()} · ${programs[section].length} / ${level.capacity[section]}`;
            const grid = document.createElement('div'); grid.className = 'slots'; grid.dataset.section = section;
            for (let index = 0; index < level.capacity[section]; index++) {
                const command = programs[section][index], button = document.createElement('button'); button.type = 'button'; button.className = 'slot'; button.dataset.section = section; button.dataset.index = index;
                button.classList.toggle('selected', selected.section === section && selected.index === index); button.classList.toggle('executing', machine?.last?.section === section && machine.last.index === index);
                // 「如果」管後面那一張：標出「那麼」，條件不成立時顯示被跳過。
                const then = Boolean(command) && Boolean(CONDITIONS[programs[section][index - 1]]);
                button.classList.toggle('is-then', then);
                button.classList.toggle('is-skipped', machine?.last?.met === false && machine.last.section === section && index > machine.last.index && index < machine.last.next);
                button.classList.toggle('filled', !!command); button.setAttribute('aria-label', `${section === 'main' ? '主程式' : section.toUpperCase()} 第 ${index + 1} 格：${command ? actions[command][1] : '空格'}`); button.title = button.getAttribute('aria-label');
                if (command) {
                    button.dataset.command = command; button.append(cards.icon(command));
                    const label = document.createElement('span'); label.className = 'card-label'; label.textContent = actions[command][1]; button.append(label);
                    if (then) { const tag = document.createElement('span'); tag.className = 'then-tag'; tag.textContent = '那麼'; button.append(tag); }
                    cardDrag.bind(button, { kind: 'program', section, index });
                } else { const empty = document.createElement('span'); empty.className = 'empty-slot'; empty.textContent = '+'; button.append(empty); }
                const number = document.createElement('small'); number.textContent = index + 1; button.append(number);
                button.addEventListener('click', () => { selected = { section, index }; renderPrograms(); });
                button.addEventListener('keydown', event => { if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); selected = { section, index }; deleteCommand(); } });
                grid.append(button);
            } wrapper.append(heading, grid); fragment.append(wrapper);
        }); $('program-sections').replaceChildren(fragment);
        $('command-count').textContent = `${Object.values(programs).reduce((sum, list) => sum + list.length, 0)} 個`;
        const list = programs[selected.section]; $('delete-command').disabled = !list[selected.index]; $('move-earlier').disabled = !list[selected.index] || selected.index === 0; $('move-later').disabled = !list[selected.index] || selected.index >= list.length - 1; $('clear-program').disabled = level.fixes ? !changes() : !Object.values(programs).some(list => list.length);
        $('clear-program').textContent = level.fixes ? '還原題目' : '清空本關'; $('program-title').textContent = level.fixes ? `找出錯誤 · 已改 ${changes()} 處（最多 ${level.fixes.max} 處）` : '排列指令';
        updateGuide();
    }
    function renderPalette() {
        const fragment = document.createDocumentFragment(); level.commands.forEach(command => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'command-button'; button.dataset.command = command;
            const label = document.createElement('small'); label.textContent = actions[command][1]; button.append(cards.icon(command), label);
            cardDrag.bind(button, { kind: 'palette', command });
            button.addEventListener('click', () => {
                const section = selected.section, list = entry().programs[section], index = Math.min(selected.index, list.length);
                if (index >= level.capacity[section]) { status('這個程序已放滿指令。請選取要替換的指令格。'); return; }
                list[index] = command; selected.index = Math.min(index + 1, level.capacity[section] - 1); edited();
                const destination = document.querySelector(`.slot[data-section="${section}"][data-index="${index}"]`);
                cardDrag.fly(button, destination); destination.classList.add('card-landed');
            }); fragment.append(button);
        }); $('command-palette').replaceChildren(fragment); $('command-palette').style.setProperty('--cards', Math.max(7, level.commands.length));
    }
    function updateRecord() { const item = entry(); $('level-complete').textContent = item.completed ? '✓ 已完成' : '尚未完成'; $('attempt-count').textContent = `嘗試 ${item.attempts} 次`; $('best-count').textContent = `最佳 ${item.bestCommands ?? '—'}${item.bestCommands ? ' 個' : ''}`; renderHints(); updateGuide(); }
    // 提示一次開一層：沒過關 1 次開第一層，3 次開第二層。
    function renderHints() {
        const item = entry(), fails = teacherView || item.completed ? 9 : item.fails || 0, open = [...$('hint-list').querySelectorAll('details')].map(hint => hint.open);
        $('hint-list').innerHTML = guides[level.id].hints.map((hint, index) => { const need = [1, 3][index]; return fails >= need ? `<details ${open[index] ? 'open' : ''}><summary>提示 ${index + 1}</summary><p>${hint}</p></details>` : `<p class="hint-locked">🔒 提示 ${index + 1}：沒過關 ${need} 次後開放</p>`; }).join('');
    }
    // 唯一的主要按鈕：現在要做、請稍等或下一步。
    const slotName = ({ section, index }) => `${section === 'main' ? '主程式' : `${section.toUpperCase()} `}第 ${index + 1} 格`;
    let guide = null;
    function guideNow() {
        const { main } = entry().programs, over = level.fixes && changes() > level.fixes.max, clean = level.fixes && !changes();
        if (autoplay) return { kind: 'wait', label: '機器人執行中', text: '看亮起來的圖卡，和機器人一起走。' };
        if (machine.status === 'running' && level.fixes) return { kind: 'do', action: 'step', label: '再走一步', text: $('game-status').textContent };
        if (machine.status === 'running') return { kind: 'do', action: 'run', label: '繼續執行', text: '目前暫停。也可以按「單步」一次走一步。' };
        if (machine.status === 'won' || (entry().completed && !changed && machine.status === 'ready')) {
            if (allDone() && (level === levels[levels.length - 1] || level === lastFinished())) return { kind: 'next', action: 'finish', label: '領取完成證書', text: `${levels.length} 關都完成了！` };
            const next = nextLevel();
            return next ? { kind: 'next', action: 'next', label: `前往 ${next.id}`, text: bonusText() } : { kind: 'next', action: 'levels', label: '回關卡列表', text: bonusText() };
        }
        if (over) return { kind: 'do', action: 'restore', label: '還原題目', text: `已經改了 ${changes()} 處，最多改 ${level.fixes.max} 處。還原後再找一次。` };
        if (!main.length) return { kind: 'do', action: 'add', label: '放第一張圖卡', text: entry().programs.p1.length || entry().programs.p2.length ? '主程式還是空的。先點主程式第 1 格，再點圖卡。' : '點一張動作圖卡，它會放進主程式。' };
        if (level.fixes && machine.status !== 'ready') return { kind: 'do', action: 'step', label: '一步一步找', text: `${whyFailed}找到走錯的那一步，就點那張圖卡來改。` };
        if (clean) return { kind: 'do', action: 'run', label: '執行程式', text: '程式已經排好了。先執行一次，看看機器人哪裡走錯。' };
        if (machine.status === 'ended' || machine.status === 'limit') return { kind: 'do', action: 'fix', label: suspect ? `修改${slotName(suspect)}` : '修改程式', text: whyFailed };
        return { kind: 'do', action: 'run', label: '執行程式', text: '排好就執行看看。不夠再加圖卡。' };
    }
    // 先往後找還沒完成的關卡；後面都完成了，再回頭補前面新增的關卡。
    function nextLevel() {
        const index = levels.indexOf(level), todo = item => levelOpen(item) && !record.levels[item.id]?.completed;
        return allDone() ? levels[index + 1] : levels.slice(index + 1).find(todo) || levels.find(todo);
    }
    const lastFinished = () => levels.reduce((last, item) => (record.levels[item.id]?.completedAt || '') > (record.levels[last.id]?.completedAt || '') ? item : last);
    const bonusText = () => hasBonus(level) ? '過關，也拿到加分星 ⭐ 了！' : level.fixes ? `過關了！想拿加分星，可以還原題目，試試${bonusRule(level)}就修好。` : `過關了！想拿加分星，可以改成 ${bonusRule(level)}再執行。`;
    function updateGuide() {
        if (!machine) return;
        guide = guideNow();
        const button = $('main-action');
        button.textContent = `${{ do: '現在要做', wait: '請稍等', next: '下一步' }[guide.kind]}｜${guide.label}`;
        button.dataset.kind = guide.kind; button.disabled = guide.kind === 'wait';
        $('guide-text').textContent = guide.text;
        const empty = !entry().programs.main.length || (level.fixes && changes() > level.fixes.max);
        $('run-program').inert = empty; $('step-program').inert = empty || autoplay; $('reset-board').inert = machine.status === 'ready';
        $('command-palette').toggleAttribute('data-now-do', guide.action === 'add');
        $('run-program').toggleAttribute('data-now-do', guide.action === 'run');
        document.querySelectorAll('.slot.is-suspect').forEach(slot => slot.classList.remove('is-suspect'));
        if (guide.action === 'fix' && suspect) document.querySelector(`.slot[data-section="${suspect.section}"][data-index="${suspect.index}"]`)?.classList.add('is-suspect');
    }
    $('main-action').addEventListener('click', () => {
        const action = guide?.action;
        if (action === 'run') $('run-program').click();
        if (action === 'step') $('step-program').click();
        if (action === 'restore') $('clear-program').click();
        if (action === 'add') { $('command-palette').scrollIntoView({ block: 'nearest' }); $('command-palette').querySelector('button').focus({ preventScroll: true }); }
        if (action === 'fix') { selected = suspect ? { ...suspect } : { section: 'main', index: Math.min(entry().programs.main.length, level.capacity.main - 1) }; renderPrograms(); updateGuide(); const slot = document.querySelector('.slot.selected'); slot?.scrollIntoView({ block: 'nearest' }); slot?.focus({ preventScroll: true }); status(`已選取${slotName(selected)}。點圖卡可以換掉，或按「刪除這格」。`); }
        if (action === 'next') { selectLevel(nextLevel().id); $('level-title').focus(); }
        if (action === 'levels') $('back-to-levels').click();
        if (action === 'finish') openFinish();
    });
    function updateBoard() { const snapshot = machine.snapshot(); $('light-count').textContent = `已點亮 ${snapshot.lit.length} / ${level.goals.length}`; $('step-count').textContent = `執行 ${snapshot.steps} 步`; $('robot-position').textContent = `第 ${snapshot.robot.row + 1} 列、${snapshot.robot.col + 1} 欄`; $('robot-facing').textContent = `朝${['東', '南', '西', '北'][snapshot.robot.direction]}`; }
    function selectLevel(id) {
        cardDrag.cancel(); collectTime(); stop(); let next = levels.find(item => item.id === id); if (!next) return; if (!levelOpen(next)) next = firstOpenUnfinished(); level = next; changed = false; suspect = null; $('hint-list').replaceChildren(); record.currentLevel = level.id; selected = { section: 'main', index: 0 };
        setLevelListVisible(false);
        $('level-group').textContent = `${groups[level.group - 1]} · ${level.id}`; $('level-title').textContent = level.title; $('level-tip').textContent = level.tip || (level.group === 1 ? '目標：走到藍色格子並點燈。橘色箭頭是機器人的前方。' : level.group === 2 ? '目標：點亮所有藍色格子。把重複的動作放進程序。' : '目標：點亮所有藍色格子。主程式只有一格，讓程序重複做。');
        $('board-description').textContent = level.board.map((row, index) => `第 ${index + 1} 列：${row.map((height, col) => height === null ? '空洞' : `${height} 層${level.goals.some(([r, c]) => r === index && c === col) ? '目標' : ''}${Object.entries(level.marks || {}).filter(([, cells]) => cells.some(([r, c]) => r === index && c === col)).map(([color]) => colorNames[color]).join('')}`).join('、')}`).join('；');
        renderNav(); renderPalette(); updateRecord(); reset(entry().completed ? '這關已完成，可以回看或再改得更短。' : level.fixes ? '程式已經排好了，先執行看看。' : '點圖卡排出動作，排好後執行。'); save();
        const demoFor = demoLevel(); $('replay-demo').hidden = !demoFor;
        if (demoFor && !record.demos.includes(demoFor) && !entry().completed && !teacherView) openDemo(demoFor);
    }
    function edited() { changed = true; suspect = null; reset(entry().programs.main.length ? '改好了，可以執行看看。' : '主程式還是空的，先放圖卡進去。'); save(); }

    // 示範：在另一張小地圖一步一步走，看完再開始這一關。
    const demoLevel = () => ['5-4', '5-1', '暖身B', '2-4', '2-1'].find(id => demos[id] && levels.findIndex(item => item.id === id) <= levels.indexOf(level));
    let demo = null, demoRenderer = null;
    function openDemo(id) {
        const source = demos[id];
        demo = { id, source, machine: new Machine(source, source.programs) };
        $('demo-title').textContent = source.title; $('demo-lead').textContent = source.lead;
        $('demo-dialog').showModal();
        demoRenderer ||= new window.CodeGameRenderer.Renderer($('demo-board'));
        demoRenderer.set(source, demo.machine.snapshot());
        renderDemo();
    }
    // 條件圖卡執行時，說出問了什麼、答案是什麼。
    const askColor = last => `${slotName(last)}：站在${colorNames[CONDITIONS[last.command]]}格子上嗎？${last.met ? '是，做後面那一張。' : '不是，跳過後面那一張。'}`;
    function renderDemo() {
        const { source, machine: robot } = demo, last = robot.last, won = robot.status === 'won';
        $('demo-programs').replaceChildren(...['main', 'p1', 'p2'].filter(section => source.programs[section].length).map(section => {
            const row = document.createElement('div'), name = document.createElement('strong'); row.className = 'demo-row'; name.textContent = section === 'main' ? '主程式' : section.toUpperCase(); row.append(name);
            source.programs[section].forEach((command, index) => { const card = document.createElement('span'); card.className = `demo-card${last?.section === section && last.index === index ? ' executing' : ''}${last?.met === false && last.section === section && index > last.index && index < last.next ? ' is-skipped' : ''}`; card.dataset.command = command; card.append(cards.icon(command)); row.append(card); });
            return row;
        }));
        $('demo-say').textContent = won ? source.end : !last ? '按「下一步」，看機器人怎麼跑。' : CONDITIONS[last.command] ? askColor(last) : ['p1', 'p2'].includes(last.command) ? last.section === last.command ? `${slotName(last)}又叫 ${last.command.toUpperCase()}：回到 ${last.command.toUpperCase()} 的第 1 格，再做一次。` : `${slotName(last)}叫 ${last.command.toUpperCase()}：跳到 ${last.command.toUpperCase()} 做裡面的動作。` : `${slotName(last)}：${actions[last.command][1]}`;
        $('demo-next').textContent = won ? '換我試試' : '下一步';
    }
    $('demo-next').addEventListener('click', () => {
        if (demo.machine.status === 'won') { $('demo-dialog').close(); return; }
        demo.machine.step(); demoRenderer.set(demo.source, demo.machine.snapshot(), true, 400); renderDemo();
    });
    $('demo-dialog').addEventListener('cancel', event => { if (!record.demos.includes(demo.id) && demo.machine.status !== 'won') event.preventDefault(); });
    $('demo-dialog').addEventListener('close', () => { if (demo.machine.status === 'won' && !record.demos.includes(demo.id)) { record.demos.push(demo.id); save(); } $('main-action').focus({ preventScroll: true }); });
    $('replay-demo').addEventListener('click', () => openDemo(demoLevel()));
    function applyPlan(plan) { entry().programs = plan.programs; selected = { section: plan.section, index: plan.index }; edited(); status(entry().programs.main.length ? `${plan.mode}圖卡完成，可以執行看看。` : '主程式還是空的，先放圖卡進去。'); }
    function deleteCommand() { const before = cardDrag.positions(), plan = cards.removePlan(entry().programs, { kind: 'program', ...selected }); if (plan) { applyPlan(plan); cardDrag.animateMoves(before, plan.moves); } }
    function moveCommand(offset) {
        const list = entry().programs[selected.section], index = selected.index, to = index + offset; if (!list[index] || to < 0 || to >= list.length) return;
        const before = cardDrag.positions(), plan = cards.editPlan(level, entry().programs, { kind: 'program', ...selected }, { section: selected.section, index: offset < 0 ? to : to + 1 });
        if (plan) { applyPlan(plan); cardDrag.animateMoves(before, plan.moves); }
    }
    function beginAttempt() {
        if (!entry().programs.main.length) {
            status('請先在主程式加入一張指令卡。', 'warning');
            return false;
        }
        if (!['ready', 'running'].includes(machine.status)) reset();
        if (machine.status === 'ready') {
            usedLight = false;
            blockedMove = null;
            skippedCall = null;
            worked.clear();
            missedLight = null;
            turnedOff = null;
            entry().attempts++;
            updateRecord();
            save();
        }
        return true;
    }
    // 說明第一個點燈落空的位置，讓學生知道要從哪一格開始改。
    function unfinishedHint(loopedAt) {
        suspect = null;
        const point = slot => { suspect = { section: slot.section, index: slot.index }; return slotName(slot); };
        if (level.fixes) return ''; // 除錯關要自己找，不直接指出是哪一格
        if (machine.last?.needsCondition) return '但是這一關要練習「如果」圖卡。把它放進程式裡，再試一次。';
        if (loopedAt && loopedAt.index === 0 && loopedAt.command === loopedAt.section) return `${point(loopedAt)}就又叫 ${loopedAt.command.toUpperCase()}，後面的圖卡都輪不到。`;
        if (skippedCall) return `${point(skippedCall)}「${actions[skippedCall.command][1]}」不成立，把後面那張 ${skippedCall.skipped.toUpperCase()} 跳過了，程式就停下來了。`;
        // 同一張圖卡前面都走得過去，錯的就不是它，而是走到這裡時少做了一件事。
        if (blockedMove?.worked && (!missedLight || blockedMove.step < missedLight.step)) return blockedMove.color ? `機器人停在${colorNames[blockedMove.color]}格子上，再往前過不去了。想想走到這裡時，還要多做什麼？` : `${slotName(blockedMove)}「${actions[blockedMove.command][1]}」前幾次做得到，後來過不去了。看看機器人停在哪裡、朝向哪一邊。`;
        if (blockedMove && (!missedLight || blockedMove.step < missedLight.step)) return `${point(blockedMove)}「${actions[blockedMove.command][1]}」時，前面過不去。看看高度和方向。`;
        if (turnedOff) return `${point(turnedOff)}又點了一次同一盞燈，燈就熄了。每盞燈點一次就好。`;
        if (missedLight) return `${point(missedLight)}「點燈」時，機器人還沒站在藍色格子上。想想前面還要走幾格？`;
        if (!usedLight) return '程式裡還沒有執行「點燈」。走到藍色格子後，要放一張「點燈」。';
        return loopedAt ? '看看重複的那幾格少了什麼。' : '點亮的燈都對了，繼續往下一個藍色格子排動作。';
    }
    let usedLight = false;
    let blockedMove = null;
    let skippedCall = null; // 「如果」不成立，剛好把最後面的 P1 或 P2 跳過
    const worked = new Set(); // 這一次執行中，走得過去的前進和跳躍
    let missedLight = null;
    let turnedOff = null;
    const onMark = ({ row, col }) => Object.keys(level.marks || {}).find(color => level.marks[color].some(([r, c]) => r === row && c === col)); // 有顏色的格子沒有燈，在那裡點燈不算錯
    function executeStep() {
        const litBefore = machine.snapshot().lit.length;
        const before = machine.robot.direction;
        const snapshot = machine.step(); renderer.set(level, snapshot, true, Math.min(650, Number($('run-speed').value) * .65)); updateBoard(); renderPrograms();
        const ran = snapshot.last, card = ran && `${ran.section}:${ran.index}`;
        if (ran?.blocked) blockedMove ??= { section: ran.section, index: ran.index, command: ran.command, step: snapshot.steps, worked: worked.has(card), color: onMark(snapshot.robot) };
        else if (['forward', 'jump'].includes(ran?.command)) worked.add(card);
        if (ran) {
            const list = entry().programs[ran.section], skipped = ran.met === false && ran.next >= list.length ? list[ran.next - 1] : '';
            skippedCall = ['p1', 'p2'].includes(skipped) && ran.next - 1 > ran.index ? { section: ran.section, index: ran.index, command: ran.command, skipped } : null;
        }
        if (snapshot.last?.command === 'light') {
            usedLight = true;
            if (snapshot.lit.length === litBefore && !onMark(snapshot.robot)) missedLight ??= { section: snapshot.last.section, index: snapshot.last.index, step: snapshot.steps };
            if (snapshot.lit.length < litBefore) turnedOff ??= { section: snapshot.last.section, index: snapshot.last.index };
        }
        if (snapshot.status === 'won') {
            stop(); const item = entry(), count = Object.values(item.programs).reduce((sum, list) => sum + list.length, 0); if (!item.completed) item.completedAt = new Date().toISOString(); item.completed = true;
            const fixed = changes(); if (level.fixes) item.bestChanges = Math.min(item.bestChanges || fixed, fixed);
            if (item.bestCommands === null || count < item.bestCommands) { item.bestCommands = count; item.bestProgram = copyPrograms(item.programs); } item.lastRun = { status: 'won', steps: snapshot.steps }; collectTime(); save(); renderNav(); updateRecord(); status(`過關！${level.fixes ? `改了 ${fixed} 處就修好了` : `用了 ${count} 張圖卡`}${(level.fixes ? fixed : count) <= bonusGoal(level) ? '，拿到加分星 ⭐' : ''}。`, 'won');
        } else if (snapshot.status === 'ended' || snapshot.status === 'limit') {
            const looping = snapshot.status === 'limit', unused = Boolean(snapshot.last?.needsCondition), reason = unfinishedHint(looping ? snapshot.last : null);
            const dark = unused ? '燈都亮了，' : `還有 ${level.goals.length - snapshot.lit.length} 個目標沒亮。`;
            whyFailed = looping ? `程式會一直重複，已經停下來了。${reason}` : level.fixes ? dark : unused ? `${dark}${reason}` : reason;
            entry().lastRun = { status: snapshot.status, steps: snapshot.steps }; if (!entry().completed) entry().fails = (entry().fails || 0) + 1; stop(); save(); updateRecord(); status(looping ? whyFailed : `${dark}${reason}`, 'warning');
        } else {
            const turn = ['left', 'right'].includes(snapshot.last.command) ? `（朝${['東', '南', '西', '北'][before]} → 朝${['東', '南', '西', '北'][snapshot.robot.direction]}）` : '';
            status(CONDITIONS[snapshot.last?.command] ? askColor(snapshot.last) : snapshot.last?.reason || `執行 ${snapshot.last.section === 'main' ? '主程式' : snapshot.last.section.toUpperCase()} 第 ${snapshot.last.index + 1} 格：${actions[snapshot.last.command][1]}${turn}`);
            updateGuide(); // 一步一步找的時候，頁尾跟著說明這一步
        }
    }
    function tick() { if (!autoplay) return; executeStep(); if (autoplay) timeout = setTimeout(tick, Number($('run-speed').value)); }
    $('back-to-levels').addEventListener('click', () => {
        cardDrag.cancel(); collectTime(); stop(); save(); renderNav(); setLevelListVisible(true);
        $('level-list-title').focus({ preventScroll: true });
    });
    $('resume-level').addEventListener('click', resumeLevel);
    $('run-program').addEventListener('click', () => {
        if (autoplay) { stop(); status('已暫停，可繼續執行或單步檢查。'); return; }
        if (!beginAttempt()) return;
        autoplay = true;
        $('run-program').textContent = '暫停'; updateGuide();
        tick();
    });
    $('step-program').addEventListener('click', () => {
        stop();
        if (beginAttempt()) executeStep();
    });
    $('reset-board').addEventListener('click', () => { if (machine.status === 'running') { entry().lastRun = { status: 'stopped', steps: machine.steps }; save(); } reset('機器人已回到起點，指令草稿仍保留。'); });
    $('rotate-view').addEventListener('click', () => renderer.rotate()); $('delete-command').addEventListener('click', deleteCommand); $('move-earlier').addEventListener('click', () => moveCommand(-1)); $('move-later').addEventListener('click', () => moveCommand(1));
    $('clear-program').addEventListener('click', () => { entry().programs = startPrograms(); selected = { section: 'main', index: 0 }; edited(); if (level.fixes) status('題目還原了，再執行一次找找看。'); });
    function setStudent(value) { const next = normalizeStudent(value); collectTime(); stop(); save(); const before = isGuest() ? record : null; student = next; try { storage?.setItem('codegame.student.v1', JSON.stringify(student)); } catch { /* The save status reports storage errors. */ } record = store.load(student); if (before && !Object.keys(record.levels).length && Object.values(before.levels).some(item => item.attempts)) { record = before; store.save(student, record); } sessionMs = 0; checkpoint = performance.now(); renderStudent(); selectLevel(record.currentLevel); }
    function openStudent() { const blank = isGuest(); let known = {}; if (blank) try { known = JSON.parse(storage?.getItem('unforte-student-v1')) || {}; } catch { /* 沒有登記過就留白。 */ }
        $('name-input').value = blank ? known.name || '' : student.name; $('id-input').value = blank ? '' : student.studentId; $('class-input').value = blank ? known.className || '' : student.className; $('cancel-student').hidden = blank && !teacherView; $('student-dialog').showModal(); }
    $('edit-student').addEventListener('click', openStudent);
    $('student-dialog').addEventListener('cancel', event => { if (isGuest() && !teacherView) event.preventDefault(); }); $('cancel-student').addEventListener('click', () => $('student-dialog').close());
    $('student-form').addEventListener('submit', event => { event.preventDefault(); if ([$('name-input'), $('id-input'), $('class-input')].some(input => !input.value.trim())) { status('請填入姓名、學號與班級。'); return; } $('student-dialog').close(); setStudent({ name: $('name-input').value, studentId: $('id-input').value, className: $('class-input').value }); });
    $('show-records').addEventListener('click', () => {
        collectTime(); save(); $('records-student').textContent = `${student.className} · ${student.studentId} · ${student.name}`;
        const rows = levels.map(item => { const data = record.levels[item.id], row = document.createElement('tr'); [item.id, data?.completed ? '✓ 完成' : '未完成', data?.attempts || 0, data?.bestCommands ?? '—', hasBonus(item) ? '⭐' : bonusRule(item), duration(data?.elapsedMs || 0)].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); }); return row; }); $('records-body').replaceChildren(...rows); $('records-dialog').showModal();
    }); $('close-records').addEventListener('click', () => $('records-dialog').close());
    function download(blob, filename) { const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = filename; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
    const safeName = value => value.replace(/[^\p{L}\p{N}_-]/gu, '_');
    $('export-records').addEventListener('click', () => { collectTime(); save(); download(new Blob([JSON.stringify(exportData(), null, 2)], { type: 'application/json' }), `codegame-${safeName(student.studentId)}-records.json`); });
    $('download-screen').addEventListener('click', () => {
        collectTime(); save(); const canvas = document.createElement('canvas'); canvas.width = 1440; canvas.height = 880; const ctx = canvas.getContext('2d'); ctx.fillStyle = '#f2f4fa'; ctx.fillRect(0, 0, 1440, 880); ctx.fillStyle = '#ffffff'; ctx.fillRect(24, 24, 1392, 112); ctx.fillRect(24, 156, 932, 668); ctx.fillRect(976, 156, 440, 668);
        ctx.fillStyle = '#17253d'; ctx.font = 'bold 30px sans-serif'; ctx.fillText(student.name, 48, 68, 850); ctx.font = '20px sans-serif'; ctx.fillText(`學號 ${student.studentId}   班級 ${student.className}`, 48, 107, 850); ctx.textAlign = 'right'; ctx.fillText(`${groups[level.group - 1]} ${level.id} · ${level.title}`, 1390, 68); ctx.fillText(new Date().toLocaleString('zh-TW', { timeZone: 'Asia/Taipei' }), 1390, 107); ctx.textAlign = 'left';
        ctx.save(); ctx.translate(40, 174); renderer.paint(ctx, 900, 560, false); ctx.restore(); ctx.fillStyle = '#17253d'; ctx.font = '22px sans-serif'; ctx.fillText($('game-status').textContent.slice(0, 43), 48, 774);
        let y = 194; ['main', 'p1', 'p2'].forEach(section => { if (!level.capacity[section]) return; ctx.fillStyle = '#17253d'; ctx.font = 'bold 22px sans-serif'; ctx.fillText(section === 'main' ? '主程式' : section.toUpperCase(), 998, y); y += 18;
            for (let index = 0; index < level.capacity[section]; index++) { const x = 998 + index % 6 * 64, top = y + Math.floor(index / 6) * 55; ctx.fillStyle = '#edf0ff'; ctx.fillRect(x, top, 56, 47); ctx.fillStyle = '#5045d9'; ctx.font = 'bold 25px sans-serif'; ctx.fillText(actions[entry().programs[section][index]]?.[0] || '·', x + 12, top + 33); } y += Math.ceil(level.capacity[section] / 6) * 55 + 38;
        }); ctx.fillStyle = '#17253d'; ctx.font = '20px sans-serif'; ctx.fillText(`${entry().completed ? '已完成' : '尚未完成'}   嘗試 ${entry().attempts} 次   最佳 ${entry().bestCommands ?? '—'} 個`, 998, 760); ctx.fillText(`本次 ${duration(sessionMs)} · 本關累積 ${duration(entry().elapsedMs)}`, 998, 793); ctx.font = '16px sans-serif'; ctx.fillStyle = '#66738d'; ctx.fillText('CodeGame 點亮任務 · 本機練習紀錄', 24, 857);
        canvas.toBlob(blob => { if (blob) download(blob, `codegame-${safeName(student.studentId)}-${level.id}.png`); }, 'image/png');
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { const elapsed = Math.max(0, Math.round(performance.now() - checkpoint)); sessionMs += elapsed; if (!browsingLevels) entry().elapsedMs += elapsed; stop(); save(); } checkpoint = performance.now(); });
    window.addEventListener('pagehide', () => { collectTime(); save(); }); let pulses = 0; setInterval(() => { collectTime(); $('session-time').textContent = duration(sessionMs); if (++pulses % 5 === 0) save(); }, 1000);
    $('session-date').textContent = new Intl.DateTimeFormat('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());
    window.LightbotLearning = { setStudent, getStudent: () => ({ ...student }), getProgress: () => exportData().progress, exportData }; renderStudent(); selectLevel(record.currentLevel);

    // 全部完成後的證書。
    function paintCertificate() {
        const canvas = document.createElement('canvas'); canvas.width = 1200; canvas.height = 760; const ctx = canvas.getContext('2d');
        const text = (value, y, font, color = '#17253d') => { ctx.font = font; ctx.fillStyle = color; ctx.fillText(value, 600, y, 1060); };
        ctx.fillStyle = '#f4f3ff'; ctx.fillRect(0, 0, 1200, 760); ctx.strokeStyle = '#5b4ce8'; ctx.lineWidth = 8; ctx.strokeRect(28, 28, 1144, 704); ctx.textAlign = 'center';
        const bonus = levels.filter(hasBonus).length, time = levels.reduce((sum, item) => sum + (record.levels[item.id]?.elapsedMs || 0), 0);
        text('CodeGame 點亮任務', 120, '30px sans-serif', '#5b4ce8'); text('完成證書', 200, 'bold 60px sans-serif'); text(student.name, 315, 'bold 56px sans-serif'); text(`${student.className} 班　學號 ${student.studentId}`, 370, '28px sans-serif', '#465773');
        text(`完成${groups.join('、')}共 ${levels.length} 關`, 460, 'bold 34px sans-serif'); text(`加分星 ${bonus} / ${levels.length}　　學習時間 ${duration(time)}`, 525, '30px sans-serif', '#925410');
        text(new Date().toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei', year: 'numeric', month: 'long', day: 'numeric' }), 620, '26px sans-serif', '#465773'); text('本機練習紀錄', 680, '20px sans-serif', '#758198');
        return canvas;
    }
    function openFinish() {
        collectTime(); save();
        const canvas = paintCertificate(); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `${student.name} 完成 ${levels.length} 關的證書`); $('certificate').replaceChildren(canvas);
        const left = levels.filter(item => !hasBonus(item)).map(item => item.id);
        $('finish-bonus').textContent = left.length ? `還可以挑戰加分星：${left.join('、')}。` : `${levels.length} 顆加分星也全部拿到了！`;
        $('finish-dialog').showModal();
    }
    $('finish-close').addEventListener('click', () => { $('finish-dialog').close(); $('back-to-levels').click(); });
    $('download-certificate').addEventListener('click', () => paintCertificate().toBlob(blob => { if (blob) download(blob, `codegame-${safeName(student.studentId)}-certificate.png`); }, 'image/png'));
    if (teacherView) {
        const badge = document.createElement('div'); badge.className = 'teacher-demo-badge'; badge.setAttribute('role', 'status');
        badge.innerHTML = '教師示範模式：不會存檔 <button type="button">結束示範</button>';
        badge.querySelector('button').addEventListener('click', window.TeacherDemo.end);
        document.body.append(badge);
    }
    else if (isGuest()) openStudent();
})();
