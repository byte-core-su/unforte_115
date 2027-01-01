// Build the teaching pages and shared assessment text from Markdown and modules/.
// Run `npm install` once, then `npm run build:lesson-plans` after editing a source.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { active, applyPage, formatPrompt, plainPrompt } = require('../course-scenarios.js');
const check = process.argv.includes('--check');
const courseOnly = process.argv.includes('--course-only');
const { marked } = require(process.argv.slice(2).find(arg => !arg.startsWith('--')) || 'marked');

const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const registry = JSON.parse(read('modules/registry.json'));
const modules = registry.files.map(file => JSON.parse(read(`modules/${file}`)));
const byId = new Map(modules.map(item => [item.id, item]));
const gradeModules = grade => modules.filter(item => item.grade === grade).sort((a, b) => a.lesson - b.lesson);
const periodsFor = units => units.reduce((total, item) => total + item.periods, 0);
const outputs = new Map();
const demoScript = '// Generated from teacher-demo.js by npm run build:lesson-plans.\n' + read('teacher-demo.js');
for (const folder of ['codegame', 'pythonlab']) outputs.set(`${folder}/teacher-demo.js`, demoScript);
const routeContext = { window: {}, location: { pathname: '' } };
routeContext.window.LessonAssessments = Object.fromEntries(modules.map(item => [item.entry, { activity: item.activity, records: item.resources.records, successCriteria: item.successCriteria }]));
vm.runInNewContext(read('lesson-labels.js'), routeContext);
vm.runInNewContext(read('lesson-routes.js'), routeContext);
const routes = routeContext.window.LessonRoutes;

// Markdown sources and the page each one becomes. Links between these files are rewritten to the pages.
const pageFor = {
  'LESSON_PLAN_GRADE_7.md': 'lesson-plan-grade-7.html',
  'LESSON_PLAN_GRADE_8.md': 'lesson-plan-grade-8.html',
  'STUDENT_RECORDS.md': 'student-records.html',
  'CURRICULUM_ALIGNMENT.md': 'curriculum-alignment.html'
};

const pages = [
  {
    kind: 'lesson-plan',
    grade: 7,
    source: 'LESSON_PLAN_GRADE_7.md',
    course: '1150700.html',
    companion: 'lesson-plan-grade-8.html',
    summary: '積木程式結構、迴圈、變數與參數測試'
  },
  {
    kind: 'lesson-plan',
    grade: 8,
    source: 'LESSON_PLAN_GRADE_8.md',
    course: '1150800.html',
    companion: 'lesson-plan-grade-7.html',
    summary: '清單資料追蹤、搜尋排序與模組化專題'
  },
  {
    kind: 'records',
    source: 'STUDENT_RECORDS.md',
    summary: '七、八年級各 6 份紀錄表。選一課，就能開啟該課的完整紀錄表。'
  },
  {
    kind: 'alignment',
    source: 'CURRICULUM_ALIGNMENT.md',
    summary: '七、八年級 12 個單元與《科技領域課綱》學習內容、學習表現的逐課對照。'
  }
];

const escapeHtml = value => value.replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[character]);

function evidenceList(items) {
  return `<ul class="evidence-list" role="list">${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
}

function assessment(item) {
  return `<p><strong>必交項目</strong></p>\n${evidenceList(item.evidence)}\n<p><strong>怎樣算達標</strong> ${escapeHtml(item.successCriteria)}</p>`;
}

function overviewCards(grade) {
  return gradeModules(grade).map(({ lesson, title, periods, entry, evidence }) => `                <li class="course-overview__item">
                    <a class="course-overview__card" href="${entry}" aria-labelledby="overview-number-${lesson} overview-lesson-${lesson}">
                        <div class="course-overview__meta">
                            <span id="overview-number-${lesson}">第 ${lesson} 課</span>
                            <span>建議 ${periods} 節</span>
                        </div>
                        <h3 id="overview-lesson-${lesson}">${escapeHtml(title)}</h3>
                        <div class="course-overview__work">
                            <p>必交項目</p>
                            ${evidenceList(evidence)}
                        </div>
                        <span class="course-overview__open" aria-hidden="true">進入第 ${lesson} 課 →</span>
                    </a>
                </li>`).join('\n');
}

function overviewScenarios(grade) {
  return gradeModules(grade).map(({ lesson }) => `                <li><strong data-scenario-text="cards.${lesson - 1}.title"></strong><p data-scenario-text="cards.${lesson - 1}.description"></p></li>`).join('\n');
}

function activityQuestions({ questions }, render = text => escapeHtml(plainPrompt(text))) {
  return `<p><strong>操作前先猜</strong> ${render(questions.before)}</p>\n<p><strong>操作中觀察</strong> ${render(questions.during)}</p>\n<p><strong>做完後說明</strong> ${render(questions.after)}</p>`;
}

const byPage = {};
let map = read('curriculum-map.html');
const teacherCards = new Map();
// 上課稿：teaching-notes/ 有檔案的課才會出現連結。
const noteFile = id => `teaching-notes/${id}.json`;
const hasNote = id => fs.existsSync(path.join(root, noteFile(id)));
const notePage = id => `teaching-note-${id}.html`;
for (const item of modules) {
  const { id, entry, title, goal, periods, tags, evidence, successCriteria, resources } = item;
  if (!Array.isArray(evidence) || !evidence.length || evidence.some(entry => typeof entry !== 'string' || !entry.trim()) || !successCriteria?.trim()) {
    throw new Error(`${id} 缺少必交項目或達標條件。`);
  }
  const { lessonPlan, records } = resources;
  if (lessonPlan !== `lesson-plan-grade-${item.grade}.html#lesson-${item.lesson}` || records !== `student-record-${id}.html`) {
    throw new Error(`${id} 的教案或學習紀錄連結與課次不符。`);
  }
  if (!title?.trim() || !goal?.trim() || !Number.isInteger(periods) || periods < 1) throw new Error(`${id} 的課名、目標或節數無效。`);
  const sequence = gradeModules(item.grade);
  const previous = sequence[sequence.indexOf(item) - 1]?.entry;
  const next = sequence[sequence.indexOf(item) + 1]?.entry;
  const overview = `1150${item.grade}00.html`;
  byPage[entry] = { title, goal, periods, evidence, successCriteria, lessonPlan, records, overview, previous, next, activity: item.activity };
  const card = new RegExp(`(<li><a href="${entry.replace('.', '\\.')}">[^\\n]*?<h4>)[^<]*(</h4><p>)[^<]*(</p><!-- map-evidence -->)[^\\n]*?(<!-- /map-evidence -->)`, 'g');
  if ([...map.matchAll(card)].length !== 1) throw new Error(`${id} 應有一張成果卡片。`);
  map = map.replace(card, (_, start, meta, work, end) => `${start}${escapeHtml(title)}${meta}${escapeHtml(tags.join(' · '))} · 建議 ${periods} 節${work}<div class="map-evidence"><strong>必交項目</strong>${evidenceList(evidence)}</div>${end}`);
  teacherCards.set(entry, `<div class="teacher-map__links" role="group" aria-label="第 ${item.lesson} 課資源">
                        <a href="${entry}">教材</a>${hasNote(id) ? `
                        <a href="${notePage(id)}">上課稿</a>` : ''}
                        <a href="${records}">紀錄表</a>
                        <a href="${lessonPlan}">教案</a>
                    </div>`);
}
outputs.set('lesson-assessments.js', '// Generated from modules/ by npm run build:lesson-plans.\nwindow.LessonAssessments = ' + JSON.stringify(byPage, null, 2) + ';\n');
outputs.set('curriculum-map.html', map);

// Reuse the complete concept map, including the grade-specific relations, on the teacher page.
const mapSection = map.match(/<section id="course-map"[\s\S]*?<\/section>/)?.[0];
if (!mapSection) throw new Error('找不到課程地圖。');
const teacherMap = mapSection
  .replace('class="curriculum-map"', 'class="curriculum-map teacher-map"')
  .replace('七、八年級單元關聯', '選一課')
  .replace('每年級 6 個單元，每單元建議 2 節。點選單元開啟教材。', '先選年級。從單元圖卡打開教材、紀錄表和教案。')
  .replace('name="course-map-view" checked', 'name="course-map-view"')
  .replace('id="course-map-cards" type="radio" name="course-map-view"', 'id="course-map-cards" type="radio" name="course-map-view" checked')
  .replace('>成果卡片</label>', '>單元圖卡</label>')
  .replace(/<li><a href="(1150[78]0[1-6]\.html)">([^\n]+)<\/a><\/li>/g,
    (_, entry, body) => `<li><a class="teacher-map__lesson" href="${entry}">${body}</a>${teacherCards.get(entry)}</li>`);
const teacherPage = 'teacher-resources.html';
const teacherTemplate = read(teacherPage);
const teacherSlot = /(<!-- teacher-course-map -->)[\s\S]*?(<!-- \/teacher-course-map -->)/;
if (!teacherSlot.test(teacherTemplate)) throw new Error('教師備課頁缺少課程地圖位置。');
outputs.set(teacherPage, teacherTemplate.replace(teacherSlot, (_, start, end) => `${start}\n        ${teacherMap}\n        ${end}`));

// 上課稿：和學生教材一樣，一個階段一個畫面。內容寫在 teaching-notes/，只有 <mark> 可以當標記。
const markOnly = text => escapeHtml(text).replace(/&lt;(\/?mark)&gt;/g, '<$1>');
for (const item of modules.filter(item => hasNote(item.id))) {
  const note = JSON.parse(read(noteFile(item.id)));
  const name = `${item.grade === 7 ? '七' : '八'}年級第 ${item.lesson} 課`;
  if (note.lesson !== item.id) throw new Error(`${noteFile(item.id)} 的課次不符。`);
  const pairs = (list, tag = 'strong') => list.map(([label, text]) => `<li><${tag}>${markOnly(label)}</${tag}><span>${markOnly(text)}</span></li>`).join('');
  const steps = note.steps.map(step => {
    const text = `<div class="note-step__text">
                        <ol class="teacher-todo">${step.do.map(line => `<li><div>${markOnly(line)}</div></li>`).join('')}</ol>${step.paste ? `
                        <p class="note-paste"><strong>先交紀錄，再按下一步</strong>${markOnly(step.paste)}</p>` : ''}${step.say ? `
                        <details class="note-say" open><summary>可以這樣說</summary>${step.say.map(line => `<p>「${markOnly(line)}」</p>`).join('')}</details>` : ''}${step.ask ? `
                        <details class="note-ask note-fold" open><summary>問學生</summary><ul>${step.ask.map(line => `<li>${markOnly(line)}</li>`).join('')}</ul></details>` : ''}
                    </div>`;
    const [image, caption] = step.screen || [];
    // 手機版面和電腦截圖不同：積木實作分兩頁，其他左右並排的改成上下排。
    const onPhone = /-(blocks|functions)\.png$/.test(image) ? '排積木在「排積木」，測試資料和執行結果在「看結果」。'
      : /[左右]邊/.test(caption) ? '左右會變成上下排，往下看或翻到下一頁。' : '';
    if (image && !fs.existsSync(path.join(root, 'imgs/teaching', image))) throw new Error(`找不到 imgs/teaching/${image}。`);
    return `                <section class="teacher-step teacher-card note-step" data-step="${escapeHtml(step.name)}" data-group="${escapeHtml(step.group)}">
                    <div class="note-step__head"><h2>${escapeHtml(step.title)}</h2>${step.minutes ? `<span class="note-step__time">${step.minutes} 分鐘</span>` : ''}</div>
                    <div class="note-step__body${image ? ' note-step__body--screen' : ''}">
                    ${text}${image ? `
                    <details class="note-screen note-fold" open><summary>看學生的畫面</summary><figure><img src="imgs/teaching/${image}" width="1200" height="675" alt="學生畫面：${escapeHtml(step.title)}"><figcaption>學生的畫面。${escapeHtml(caption)}${onPhone ? `<br><strong>學生用手機：</strong>${onPhone}` : ''}</figcaption></figure></details>` : ''}
                    </div>${step.levels ? `
                    ${step.minutes ? `<div><h3>${escapeHtml(step.levels.title)}</h3><ul class="note-levels">${pairs(step.levels.items)}</ul></div>`
      : `<details class="teacher-more" open><summary>${escapeHtml(step.levels.title)}</summary><ul class="note-levels">${pairs(step.levels.items)}</ul></details>`}` : ''}${step.stuck ? `
                    <details class="teacher-more"${step.minutes ? '' : ' open'}><summary>${escapeHtml(step.stuck.title)}</summary><ul class="note-stuck">${pairs(step.stuck.items)}</ul></details>` : ''}
                </section>`;
  }).join('\n');
  outputs.set(notePage(item.id), `<!DOCTYPE html>
<html lang="zh-TW">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${name}上課稿：${escapeHtml(item.title)}">
    <title>${name}上課稿｜資訊科技課程教材 V-2</title>
    <link rel="stylesheet" href="site-theme.css">
    <link rel="stylesheet" href="course-map.css">
    <link rel="stylesheet" href="teacher-steps.css">
    <script src="teacher-steps.js" defer></script>
</head>
<body class="site-home teacher-page">
    <header class="home-header">
        <div class="home-wrap home-header-inner">
            <div><h1>${name}上課稿</h1><p>${escapeHtml(item.title)}</p></div>
            <nav class="home-nav" aria-label="頁面導覽">
                <a href="${item.entry}">教材</a>
                <a href="${item.resources.records}">紀錄表</a>
                <a href="teacher-resources.html">← 教師備課</a>
            </nav>
        </div>
    </header>
    <main class="home-wrap home-main">
            <div class="teacher-steps" data-teacher-steps>
${steps}
            </div>
    </main>
</body>
</html>
`);
}

const deckFile = 'presentations/20261110.html';
const [seven, eight] = [7, 8].map(grade => periodsFor(gradeModules(grade)));
const deckPeriods = seven === eight ? `建議各 ${seven} 節` : `建議七年級 ${seven} 節、八年級 ${eight} 節`;
outputs.set(deckFile, read(deckFile).replace(/(<span data-course-periods>)[^<]*(<\/span>)/, `$1${deckPeriods}$2`));

for (const grade of [7, 8]) for (let lesson = 0; lesson <= 6; lesson++) {
  const entry = `1150${grade}0${lesson}.html`;
  const source = lesson ? read(entry) : read(entry)
    .replace(/(<!-- overview-cards -->)[\s\S]*?(<!-- \/overview-cards -->)/,
      (_, start, end) => `${start}\n${overviewCards(grade)}\n                ${end}`)
    .replace(/(<!-- overview-scenarios -->)[\s\S]*?(<!-- \/overview-scenarios -->)/,
      (_, start, end) => `${start}\n${overviewScenarios(grade)}\n                ${end}`);
  const html = source.replace(/<([a-z][\w-]*)\b([^>]*\bdata-scenario-text="([\w.]+)"[^>]*)>[\s\S]*?<\/\1>/gi, (whole, tag, attrs, key) => {
    const node = { dataset: { scenarioText: key } };
    applyPage({ querySelectorAll: selector => selector === '[data-scenario-text]' ? [node] : [] }, entry, active);
    if (typeof node.textContent !== 'string') throw new Error(`${entry} 的情境欄位 ${key} 找不到。`);
    return `<${tag}${attrs}>${escapeHtml(node.textContent)}</${tag}>`;
  }).replace(/(<a\b[^>]*\bdata-scenario-download\b[^>]*\bhref=")[^"]*(")/g, (_, start, end) => {
    const link = { setAttribute: (_, value) => { link.href = value; } };
    applyPage({ querySelectorAll: selector => selector === '[data-scenario-download]' ? [link] : [] }, entry, active);
    if (!link.href) throw new Error(`${entry} 的情境下載路徑無效。`);
    return `${start}${escapeHtml(link.href)}${end}`;
  });
  const navigation = byPage[entry];
  const synced = navigation ? html.replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(navigation.title)}｜資訊科技課程</title>`)
    .replace(/(<a\b[^>]*\bdata-course-direction="(next|previous|outline)"[^>]*\bhref=")([^"]+)(")/g,
    (whole, start, direction, href, end) => {
      if (direction === 'outline' && href === 'index.html') return whole;
      const destination = direction === 'outline' ? navigation.overview : navigation[direction];
      if (!destination) throw new Error(`${entry} 的 ${direction} 導覽超出課程範圍。`);
      return `${start}${destination}${end}`;
    }) : html;
  outputs.set(entry, synced);
}

// Copy one lesson's requirements and tables as HTML and plain text.
const copyTableScript = `
    <script>
    (() => {
        const status = document.getElementById('copy-status');
        document.querySelectorAll('.lesson-record, .lesson-table-scroll').forEach((wrapper, index) => {
            if (wrapper.matches('.lesson-table-scroll') && wrapper.closest('.lesson-record')) return;
            const record = wrapper.matches('.lesson-record');
            const content = record ? wrapper : wrapper.querySelector('table');
            const heading = record ? document.querySelector('h1').textContent.trim() : (() => {
                for (let node = wrapper.previousElementSibling; node; node = node.previousElementSibling) {
                    if (/^H[23]$/.test(node.tagName)) return node.textContent.trim();
                }
                return '紀錄 ' + (index + 1);
            })();
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'copy-table-button';
            button.textContent = record ? '複製本課紀錄與要求' : '複製表格';
            button.setAttribute('aria-label', '複製「' + heading + '」' + (record ? '紀錄與要求' : '表格'));
            button.addEventListener('click', async () => {
                document.querySelector('.copy-fallback')?.remove(); // 上次留下的手動複製框，重新複製時先收掉。
                const copy = content.cloneNode(true);
                if (record) {
                    copy.querySelector('.copy-table-button')?.remove();
                    const title = document.createElement('h2');
                    title.textContent = heading;
                    copy.prepend(title);
                    // 學生從作業就能打開教材，老師不用另外找網址。
                    if (/^http/.test(location.protocol)) {
                        const lesson = document.createElement('p'), link = document.createElement('a');
                        link.href = link.textContent = new URL(document.querySelector('[data-lesson-page]').getAttribute('href'), location.href).href;
                        lesson.append('教材網址：', link);
                        title.after(lesson);
                    }
                }
                const asText = table => [...table.rows].map(row => [...row.cells].map(cell => cell.textContent.trim()).join('\\t')).join('\\n');
                const plain = record ? [...copy.children].map(node => {
                    const table = node.querySelector('table');
                    if (table) return asText(table);
                    if (node.matches('ul')) return [...node.children].map(item => '• ' + item.textContent.trim()).join('\\n');
                    return node.textContent.trim();
                }).join('\\n\\n') : asText(copy);
                try {
                    await navigator.clipboard.write([new ClipboardItem({
                        'text/html': new Blob([copy.outerHTML], { type: 'text/html' }),
                        'text/plain': new Blob([plain], { type: 'text/plain' })
                    })]);
                    status.textContent = '已複製「' + heading + '」，可貼到線上文件或作業。';
                } catch {
                    // 瀏覽器不讓網頁直接複製時，改選取同一份完整內容；還是不行，就留在畫面上讓老師按 Ctrl+C。
                    const box = document.createElement('div');
                    box.className = 'copy-fallback';
                    box.tabIndex = 0;
                    box.setAttribute('role', 'region');
                    box.setAttribute('aria-label', '要複製的內容');
                    box.append(copy);
                    button.after(box);
                    const pick = () => getSelection().selectAllChildren(box);
                    box.addEventListener('click', pick);
                    box.addEventListener('focus', pick);
                    pick();
                    let copied = false;
                    try { copied = document.execCommand('copy'); } catch {}
                    if (copied) {
                        getSelection().removeAllRanges();
                        box.remove();
                    } else box.focus();
                    status.textContent = copied
                        ? '已複製「' + heading + '」，可貼到線上文件或作業。'
                        : '瀏覽器不讓網頁直接複製。框裡的內容已選好，請按 Ctrl+C（Mac 按 ⌘+C）；沒選到時，點一下框再按。';
                }
            });
            if (record) wrapper.prepend(button);
            else wrapper.before(button);
        });
    })();
    </script>`;

// 教案和課綱對照：和上課稿一樣一次只看一課。steps 是 { id, name, group, mark, title, body }。
// 手機上表格一列變成一張小卡，每格要帶著欄名。
function stackable(html) {
  return html.replace(/<table>([\s\S]*?)<\/table>/g, (_, table) => {
    const labels = [...table.matchAll(/<th>([\s\S]*?)<\/th>/g)].map(([, label]) => label.replace(/<[^>]*>/g, ''));
    const rows = table.replace(/<tr>\s*<td>[\s\S]*?<\/tr>/g, row => { let index = 0; return row.replace(/<td>/g, () => `<td data-label="${labels[index++] || ''}">`); });
    return `<table data-stack>${rows}</table>`;
  });
}

function steppedPage({ title, summary, nav, steps, source }) {
  const sections = steps.map(step => `                <section class="teacher-step teacher-card plan-step" id="${step.id}" data-step="${step.name}" data-group="${step.group}" data-mark="${step.mark ?? ''}">
                    <h2>${step.title}</h2>
${stackable(step.body.trim())}
                </section>`).join('\n');
  return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${escapeHtml(`${title}｜${summary}`)}">
    <title>${escapeHtml(title)}｜資訊科技課程教材</title>
    <link rel="stylesheet" href="site-theme.css">
    <link rel="stylesheet" href="course-map.css">
    <link rel="stylesheet" href="teacher-steps.css">
    <script src="teacher-steps.js" defer></script>
</head>
<body class="site-home teacher-page">
    <header class="home-header">
        <div class="home-wrap home-header-inner">
            <div><h1>${escapeHtml(title)}</h1><p>${escapeHtml(summary)}</p></div>
            <nav class="home-nav" aria-label="頁面導覽">
                ${nav.map(([href, label]) => `<a href="${href}">${label}</a>`).join('\n                ')}
                <a href="teacher-resources.html">← 教師備課</a>
            </nav>
        </div>
    </header>
    <main class="home-wrap home-main">
            <div class="teacher-steps" data-teacher-steps data-rows data-word="頁">
${sections}
            </div>
    </main>
    <footer class="home-footer"><div class="home-wrap">115 學年度資訊科技課程教材・內容同步自 ${source}。列印時會印出全部內容。</div></footer>
</body>
</html>
`;
}

// 把 Markdown 轉出的 HTML 依 <h2> 分段；sections.get('') 是第一個標題之前的文字。
function splitSections(html) {
  const sections = new Map([['', html.split(/<h2>/)[0]]]);
  for (const [, label, body] of html.matchAll(/<h2>(.*?)<\/h2>([\s\S]*?)(?=<h2>|$)/g)) sections.set(label, body);
  return sections;
}
const take = (sections, label) => {
  if (!sections.has(label)) throw new Error(`找不到「${label}」這一段。`);
  return sections.get(label);
};
const paragraphs = html => html.match(/<p>[\s\S]*?<\/p>/g) || [];
const planLinks = item => `<p class="plan-links">${[[item.entry, '教材'], [notePage(item.id), '上課稿'], [item.resources.records, '紀錄表']].map(([href, label]) => `<a href="${href}">${label}</a>`).join('')}</p>`;

function planSteps(page, html) {
  const sections = splitSections(html);
  const [about, scope, basis] = paragraphs(take(sections, ''));
  const [overview, principles] = take(sections, '課程概況').split(/<h3>課綱對應與採證原則<\/h3>/);
  const lessons = [...take(sections, '單元教學安排').matchAll(/<h3>第 ([1-6]) 課[^<]*<\/h3>([\s\S]*?)(?=<h3>|$)/g)];
  if (lessons.length !== 6 || !principles) throw new Error(`${page.source} 的章節不完整。`);
  const steps = lessons.map(([, number, body]) => {
    const item = byId.get(`g${page.grade}-0${number}`);
    const route = routes[item.entry];
    const notes = new Map([...body.matchAll(/<li><strong>(.*?)<\/strong>：([\s\S]*?)<\/li>/g)].map(([, label, text]) => [label, text]));
    notes.delete('上課稿');
    // 第一節、第二節各成一段，不擠在同一段長文字裡。
    const block = label => {
      const text = notes.get(label);
      notes.delete(label);
      return text ? `<div class="plan-item"><h3>${label}</h3>${text.split(/(?<=。)(?=第二節)/).map(part => `<p>${part}</p>`).join('')}</div>` : '';
    };
    const pacing = [1, 2].map(period => `<p><strong>第 ${period} 節</strong> ${route.slice(1).filter(step => step.period === period && !step.optional).map(step => escapeHtml(step.title)).join(' → ')}</p>`).join('');
    const optional = route.filter(step => step.optional).map(step => escapeHtml(step.title));
    const review = ['課綱對應', '採證重點'].map(block).join('');
    const teach = ['目標', '引導活動', '實作與檢核'].map(block).join('');
    const more = [...notes.keys()].map(block).join('');
    return {
      id: `lesson-${number}`, name: escapeHtml(item.title.split(/[：:]/)[0]), group: '選一課', mark: number,
      title: `第 ${number} 課｜${escapeHtml(item.title)}`,
      // 簡報和舊書籤的「單元教學安排」從第 1 課開始看。
      body: `${number === '1' ? '<span id="section-3"></span>' : ''}<div class="plan-head"><p><strong>建議節數</strong> ${item.periods} 節</p>${planLinks(item)}</div>
<div class="plan-flow">${pacing}${optional.length ? `<p><strong>選做活動</strong> ${optional.join('、')}</p>` : ''}</div>
<div class="plan-columns"><div>${teach}${more}</div>
<div><div class="plan-item">${assessment(item).replace('<p>', '<p class="plan-item__title">')}</div>${review}</div></div>${item.activity ? `
<details class="teacher-more" open><summary>網頁活動說明與提問</summary><p><strong>網頁示範</strong> ${escapeHtml(item.activity.preview)}</p>\n<p><strong>積木程式實作</strong> ${escapeHtml(item.activity.practice)}</p>\n${activityQuestions(item.activity)}</details>` : ''}`
    };
  });
  // 評量方式：說明一頁，四級規準表一頁。
  const review = take(sections, '評量方式');
  const table = review.match(/<div class="lesson-table-scroll">[\s\S]*?<\/table><\/div>/)?.[0];
  if (!table) throw new Error(`${page.source} 缺少四級規準表。`);
  const [levels, ...rest] = paragraphs(review.replace(table, ''));
  const anchors = (review.match(/<div id="[^"]+"><\/div>/g) || []).join('');
  const group = '全年級';
  return [...steps,
    { id: 'section-1', name: '課程概況', group, title: '課程概況', body: about + overview },
    { id: 'section-2', name: '上課節奏', group, title: '每節課共通節奏', body: take(sections, '每節課共通節奏') },
    { id: 'alignment', name: '課綱與採證', group, title: '課綱對應與採證原則', body: scope + basis + principles },
    { id: 'section-4', name: '評量方式', group, title: '評量方式', body: rest.join('\n') },
    { id: 'rubric', name: '四級規準', group, title: '四級評量規準', body: anchors + levels + table },
    { id: 'section-5', name: '備課提醒', group, title: '差異化教學與備課提醒', body: take(sections, '差異化教學與備課提醒') }];
}

function alignmentSteps(html) {
  const sections = splitSections(html);
  const source = take(sections, '官方來源與引用方式');
  const [origin, contents, performance] = source.split(/<h3>(?:學習內容摘要與適用範圍|學習表現採證規則)<\/h3>/);
  const rows = part => [...part.matchAll(/<tr>\s*((?:<td>[\s\S]*?<\/td>\s*)+)<\/tr>/g)].map(([, cells]) => [...cells.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(([, cell]) => cell));
  const codes = new Map([...rows(contents), ...rows(performance)].map(row => [row[0], row]));
  // 「資 P-IV-1／2」要拆成兩條，逐條帶出摘要，不用翻到別頁查。
  const explain = (text, headings) => {
    const found = [...text.matchAll(/(資|運) ([A-Za-z]-IV-)(\d(?:／\d)*)/g)].flatMap(([, kind, stem, numbers]) => numbers.split('／').map(number => `${kind} ${stem}${number}`));
    const lines = [...new Set(found)].map(code => {
      if (!codes.has(code)) throw new Error(`課綱對照缺少「${code}」的摘要。`);
      return `<tr>${codes.get(code).map(cell => `<td>${cell}</td>`).join('')}</tr>`;
    });
    return `<div class="lesson-table-scroll"><table><thead><tr>${headings.map(heading => `<th>${heading}</th>`).join('')}</tr></thead><tbody>${lines.join('')}</tbody></table></div>`;
  };
  const steps = [];
  for (const [label, body] of sections) {
    const grade = /^七年級/.test(label) ? 7 : /^八年級/.test(label) ? 8 : 0;
    if (!grade) continue;
    const lessons = rows(body);
    if (lessons.length !== 6) throw new Error(`課綱對照的「${label}」應有 6 課。`);
    lessons.forEach(([, content, skill, evidence], index) => {
      const item = byId.get(`g${grade}-0${index + 1}`);
      steps.push({
        id: item.id, name: escapeHtml(item.title.split(/[：:]/)[0]), group: `${label.slice(0, 3)}`, mark: index + 1,
        title: `${label.slice(0, 3)}第 ${index + 1} 課｜${escapeHtml(item.title)}`,
        body: `<p class="plan-links"><a href="${item.entry}">教材</a><a href="${item.resources.lessonPlan}">教案</a><a href="${item.resources.records}">紀錄表</a></p>
<div class="plan-item"><h3>活動與完成證據</h3><p>${evidence}</p></div>
<div class="plan-item"><h3>對應學習內容</h3><p>${content}</p>${explain(content, ['正式代碼', '內容摘要', '本教材的取用範圍'])}</div>
<div class="plan-item"><h3>可觀察的學習表現</h3><p>${skill}</p>${explain(skill, ['正式代碼', '表現摘要', '採證條件'])}</div>`
      });
    });
  }
  const group = '共通說明';
  return [...steps,
    { id: 'section-1', name: '官方來源', group, title: '官方來源與引用方式', body: take(sections, '') + origin },
    { id: 'contents', name: '學習內容摘要', group, title: '學習內容摘要與適用範圍', body: contents },
    { id: 'performance', name: '採證規則', group, title: '學習表現採證規則', body: performance },
    { id: 'section-4', name: '備課檢查', group, title: '備課與評量檢查', body: take(sections, '備課與評量檢查') }];
}

const recordBodies = new Map();
const recordsSource = 'STUDENT_RECORDS.md';
const recordsIndexMarkdown = read(recordsSource).replace(/^### [^\n]+\n<!-- assessment:(g[78]-0[1-6]) -->\s*([\s\S]*?)(?=^#{2,3} |$(?![\s\S]))/gm,
  (_, id, content) => {
    if (!byId.has(id) || recordBodies.has(id)) throw new Error(`${id} 的學習紀錄缺漏或重複。`);
    const html = marked.parse(content.trim(), { gfm: true }).trimEnd();
    if (!html.includes('<table>')) throw new Error(`${id} 的學習紀錄缺少表格。`);
    recordBodies.set(id, html);
    return '';
  });
if (recordBodies.size !== modules.length) throw new Error('學習紀錄應包含每一課。');

for (const page of [...pages, ...modules.map(item => ({ kind: 'record', source: recordsSource, item }))]) {
  const { item } = page;
  const grade = item?.grade ?? page.grade;
  const gradeName = grade === 7 ? '七' : '八';
  const markdown = page.kind === 'records' ? recordsIndexMarkdown : item ? '' : read(page.source);
  const match = /^# (.+)\r?\n/.exec(markdown);
  if (!item && !match) throw new Error(`${page.source} must begin with an H1 title`);
  const title = item ? `${gradeName}年級第 ${item.lesson} 課｜${item.title}` : match[1];
  const sections = [];
  let html = item
    ? `<div class="lesson-record" id="${item.id}">\n${assessment(item)}${item.activity ? `\n${activityQuestions(item.activity, formatPrompt)}` : ''}\n${recordBodies.get(item.id)}\n<p><strong>離堂說明</strong> ${formatPrompt(routes[item.entry].at(-1).response)}</p>\n<p>我的說明：＿＿＿＿</p>\n</div>`
    : marked.parse(markdown.slice(match[0].length), { gfm: true });
  if (page.kind === 'records') {
    for (const [number, label] of [[7, '七年級'], [8, '八年級']]) {
      const links = gradeModules(number).map(unit =>
        `<li id="${unit.id}"><a href="${unit.resources.records}"><span>第 ${unit.lesson} 課</span><strong>${escapeHtml(unit.title)}</strong></a></li>`);
      html = html.replace(`<h2>${label}</h2>`, `<h2>${label}</h2>\n<ul class="lesson-record-links" id="grade-${number}" role="list">\n${links.join('\n')}\n</ul>`);
    }
  }
  if (page.kind === 'lesson-plan' || page.kind === 'alignment') {
    html = html.replace(/<table>([\s\S]*?)<\/table>/g, '<div class="lesson-table-scroll"><table>$1</table></div>')
      .replace(/href="([A-Z0-9_]+\.md)(#[^"]*)?"/g, (whole, file, hash = '') => pageFor[file] ? `href="${pageFor[file]}${hash}"` : whole);
    const isPlan = page.kind === 'lesson-plan';
    const units = gradeModules(page.grade);
    const planLength = `${units.length} 單元・建議 ${periodsFor(units)} 節`;
    if (isPlan) html = html.replace('<!-- grade-periods -->', `${planLength}，每節約 45 分鐘。`);
    outputs.set(pageFor[page.source], steppedPage({
      title, source: page.source,
      summary: isPlan ? `${page.summary}｜${planLength}` : page.summary,
      nav: isPlan ? [[page.course, '課程總覽'], [page.companion, `${page.grade === 7 ? '八' : '七'}年級教案`]] : [['lesson-plan-grade-7.html', '七年級教案'], ['lesson-plan-grade-8.html', '八年級教案']],
      steps: isPlan ? planSteps(page, html) : alignmentSteps(html)
    }));
    continue;
  }
  html = html.replace(/<h2>(.*?)<\/h2>/g, (_, label) => {
    const id = `section-${sections.length + 1}`;
    sections.push({ id, label: label.replace(/<[^>]*>/g, '') });
    return `<h2 id="${id}">${label}</h2>`;
  });
  if (page.kind === 'records') {
    const instructions = html.match(/<h2 id="section-1">([^<]+)<\/h2>\n([\s\S]*?)(?=<h2 id="section-2">)/);
    if (!instructions) throw new Error('學習紀錄表目錄缺少填寫說明。');
    const [section, label, content] = instructions;
    html = html.replace(section, '') + `\n<details id="section-1" class="lesson-record-help"><summary>${label}</summary>\n${content}</details>`;
    sections.push(sections.shift());
  }
  html = html.replace(/<table>([\s\S]*?)<\/table>/g, '<div class="lesson-table-scroll"><table>$1</table></div>');
  html = html.replace(/href="([A-Z0-9_]+\.md)(#[^"]*)?"/g, (whole, file, hash = '') =>
    pageFor[file] ? `href="${pageFor[file]}${hash}"` : whole);

  const navigation = sections.map(section =>
    `<a href="#${section.id}">${escapeHtml(section.label)}</a>`).join('\n                ');
  const summary = item ? '學習紀錄表。教師可複製這一課的要求與表格，貼到班級平台的線上作業。' : page.summary;
  const topLinks = item
    ? `<a class="lesson-hero__link" href="${item.entry}" data-lesson-page>前往本課教材 →</a>`
    : `<a class="lesson-hero__link" href="teacher-resources.html">教師備課 →</a>`;
  const footerLink = item
    ? `<a href="${item.resources.lessonPlan}">查看本課教案 →</a>`
    : '<a href="curriculum-alignment.html">查看 108 課綱對照 →</a>';
  const description = `${title}｜${summary}`;
  const backLink = item
    ? '<a class="lesson-hero__link" href="student-records.html">← 學習紀錄表目錄</a>'
    : '<a class="lesson-hero__link" href="index.html">← 返回網站首頁</a>';
  const bodyClass = grade === 8 ? 'site-course site-course--g8 lesson-page' : 'site-course lesson-page';

  const document = `<!DOCTYPE html>
<html lang="zh-TW">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="description" content="${escapeHtml(description)}">
    <title>${escapeHtml(title)}｜資訊科技課程教材</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="site-theme.css">
    <link rel="stylesheet" href="lesson-plan.css">
</head>
<body class="${bodyClass}">
    <header class="lesson-hero">
        <div class="lesson-hero__inner">
            <div class="lesson-hero__top">
                ${backLink}
                ${topLinks}
            </div>
            <h1>${escapeHtml(title)}</h1>
            <p class="lesson-hero__summary">${escapeHtml(summary)}</p>
        </div>
    </header>
    <main class="lesson-shell">${navigation ? `
        <nav class="lesson-nav" aria-label="文件章節">
            <p class="lesson-nav__title">目錄</p>
            <div class="lesson-nav__links">
                ${navigation}
            </div>
        </nav>` : ''}
        <article class="lesson-content" aria-label="${escapeHtml(title)}">
${page.kind === 'records' || item ? '<p id="copy-status" class="copy-status" role="status"></p>\n' : ''}${html.trimEnd()}
        </article>
    </main>
    <footer class="lesson-footer">
        <div class="lesson-footer__inner">
            <span>115 學年度資訊科技課程教材・內容同步自 ${page.source}</span>
            ${footerLink}
        </div>
    </footer>${page.kind === 'records' || item ? copyTableScript : ''}
</body>
</html>
`;
  outputs.set(item?.resources.records ?? pageFor[page.source], document);
}

for (const [file, content] of outputs) {
  if (courseOnly && /^(pythonlab|codegame|presentations)\//.test(file)) continue;
  if (fs.existsSync(path.join(root, file)) && read(file) === content) continue;
  if (check) {
    console.error(`${file} 尚未同步。請執行 npm run build:lesson-plans。`);
    process.exitCode = 1;
  } else {
    fs.writeFileSync(path.join(root, file), content, 'utf8');
    process.stdout.write(`Built ${file}\n`);
  }
}
