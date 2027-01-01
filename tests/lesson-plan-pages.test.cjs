const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const CourseScenarios = require('../course-scenarios.js');

const root = path.resolve(__dirname, '..');
const home = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const prep = fs.readFileSync(path.join(root, 'teacher-resources.html'), 'utf8');
const guides = fs.readFileSync(path.join(root, 'learning-guides.js'), 'utf8');
const records = fs.readFileSync(path.join(root, 'STUDENT_RECORDS.md'), 'utf8');
assert.match(records, /第 4 課｜不重複的隨機抽取\n<!-- assessment:g8-04 -->/);
const recordIndex = fs.readFileSync(path.join(root, 'student-records.html'), 'utf8');
assert.equal((recordIndex.match(/href="student-record-g[78]-0[1-6]\.html"/g) || []).length, 12);
assert.doesNotMatch(recordIndex, /class="lesson-record" id=/);
const routes = fs.readFileSync(path.join(root, 'lesson-routes.js'), 'utf8');
const assessments = fs.readFileSync(path.join(root, 'lesson-assessments.js'), 'utf8');
execFileSync(process.execPath, [path.join(root, 'scripts/build-lesson-plans.cjs'), '--check'], { cwd: root });

const videoApplications = {
  'g7-01': [/移動 10 點/], 'g7-02': [/讀入 A、B/, /總分 ≥ 60/, /從 1 加到 N/],
  'g7-03': [/移動一段、右轉一次/], 'g7-05': [/邊數 N.*圖形數 X/], 'g7-06': [/筆跡寬度.*紅點/],
  'g8-01': [/登記紀錄.*添加.*插入/, /裝備清單.*全部比完/], 'g8-02': [/第幾個音.*第 3 項/],
  'g8-03': [/序號.*累加值.*能源清單/], 'g8-04': [/座號.*第幾項.*刪除/],
  'g8-05': [/先洗牌.*由小到大.*保留/], 'g8-06': [/建立裝備庫、洗牌、分配、對決/]
};

for (const grade of [7, 8]) {
  const overview = fs.readFileSync(path.join(root, `1150${grade}00.html`), 'utf8');
  assert.doesNotMatch(overview, /href="[^"]*(?:lesson-plan-grade|student-records|teacher-resources)\b/);
  assert.match(prep, new RegExp(`href="student-records\\.html#grade-${grade}"`));
  const curriculumMap = fs.readFileSync(path.join(root, 'curriculum-map.html'), 'utf8');
  for (let lesson = 1; lesson <= 6; lesson++) {
    const page = `1150${grade}0${lesson}.html`;
    const videoCard = { append(node) { assert.equal(node, player); } };
    const mission = { setAttribute() {}, querySelector: () => videoCard };
    const section = { setAttribute() {}, querySelector: () => ({ remove() {}, addEventListener() {} }), before(node) { assert.equal(node, mission); } };
    const playerEvents = {};
    const selectEvents = {};
    const video = { addEventListener() {}, getAttribute: () => video.src, setAttribute() {}, pause() {} };
    const prompt = { classList: { toggle() {} }, setAttribute() {}, removeAttribute() {} };
    const select = { value: '0', addEventListener: (type, handler) => { selectEvents[type] = handler; } };
    const example = {};
    const application = {};
    const player = {
      querySelector(selector) {
        if (selector === 'select') return this.innerHTML.includes('<select>') ? select : null;
        return { video, '.learning-guide__video-prompt': prompt, '[data-video-example]': example,
          '[data-video-application]': application, '.learning-guide__video-status': {}, a: {} }[selector];
      },
      addEventListener: (type, handler) => { playerEvents[type] = handler; }
    };
    const main = { parentNode: { insertBefore(node) { assert.equal(node, section); } } };
    const elements = [section, mission, player];
    const document = { querySelector: selector => selector === 'main' ? main : null, createElement: () => elements.shift(), body: { classList: { add() {} } } };
    const id = `g${grade}-0${lesson}`;
    const module = require(`../modules/${id}.json`);
    const location = { pathname: `/${page}` };
    const window = { CourseScenarios, location };
    const context = vm.createContext({ document, window, location });
    vm.runInContext(assessments, context);
    vm.runInContext(guides, context);
    if (id === 'g7-04') {
      assert.equal(player.innerHTML, undefined, `${id}: the required spiral preview teaches variables in the lesson context`);
    } else {
      assert.match(player.innerHTML, /<video controls playsinline preload="none"><\/video>/, `${id}: optional inline concept video`);
      assert.match(player.innerHTML, /延伸動畫（選看）.*[\s\S]*?影片示範[\s\S]*?本課怎麼用/);
      const expected = videoApplications[id];
      assert.equal((player.innerHTML.match(/<option /g) || []).length, expected.length > 1 ? expected.length : 0);
      assert.doesNotMatch(player.innerHTML, /<option[^>]*>變數<\/option>/);
      player.open = true;
      playerEvents.toggle();
      const sources = new Set();
      for (const [index, check] of expected.entries()) {
        if (index > 0) {
          select.value = String(index);
          selectEvents.change();
        }
        assert.ok(example.textContent.length > 8, `${id}: explain the scene in every video`);
        assert.match(application.innerHTML.replace(/<\/?mark[^>]*>/g, ''), check, `${id}: explain how each clip connects to the activity`);
        assert.match(video.src, /^https:.*\.mp4$/);
        sources.add(video.src);
      }
      assert.equal(sources.size, expected.length);
    }
    vm.runInContext(fs.readFileSync(path.join(root, 'lesson-labels.js'), 'utf8'), context);
    vm.runInContext(routes, context);
    const steps = window.LessonRoutes[page];
    const exit = steps.at(-1);
    const planPage = fs.readFileSync(path.join(root, `lesson-plan-grade-${grade}.html`), 'utf8');
    const planSection = planPage.split(`id="lesson-${lesson}"`)[1].split('</section>')[0];
    assert.equal(module.resources.records, `student-record-${id}.html`);
    assert.ok(recordIndex.includes(`id="${id}"><a href="${module.resources.records}"`), `${id}: keep the directory entry and old anchor`);
    const recordPage = fs.readFileSync(path.join(root, module.resources.records), 'utf8');
    assert.deepEqual([...recordPage.matchAll(/class="lesson-record" id="([^"]+)"/g)].map(([, value]) => value), [id]);
    assert.ok(recordPage.includes(`href="${page}" data-lesson-page>前往本課教材`), `${id}: link back to lesson`);
    assert.match(recordPage, /複製本課紀錄與要求/);
    const recordSection = recordPage.split(`id="${id}"`)[1].split('</article>')[0];
    const overviewCard = overview.split(`href="${page}"`)[1].split('</a>')[0];
    const mapCard = curriculumMap.split(`href="${page}"`)[1].split('</a>')[0];
    for (const html of [section.innerHTML, planSection, recordSection, overviewCard, mapCard]) {
      const list = html.match(/<ul class="evidence-list" role="list">([\s\S]*?)<\/ul>/)?.[1];
      assert.ok(list, `${id}: required work should be a list`);
      assert.deepEqual([...list.matchAll(/<li>([^<]+)<\/li>/g)].map(([, item]) => item),
        module.evidence.map(CourseScenarios.escapeHtml), `${id}: same required work`);
    }
    for (const html of [planSection, recordSection]) {
      assert.ok(html.includes(CourseScenarios.escapeHtml(module.successCriteria)), `${id}: same criteria`);
    }
    const title = CourseScenarios.escapeHtml(module.title);
    assert.ok(fs.readFileSync(path.join(root, page), 'utf8').includes(`<title>${title}｜資訊科技課程</title>`));
    const studentHeading = mission.innerHTML;
    for (const html of [studentHeading, planSection, recordPage]) assert.ok(html.includes(title), `${id}: same formal title`);
    assert.ok(studentHeading.includes(CourseScenarios.escapeHtml(CourseScenarios.active.grades[grade].cards[lesson - 1].title)));
    assert.match(studentHeading, /<h1 id="learning-guide-title">[^<]+<\/h1>\s*<p>[^<]+<\/p>/);
    assert.doesNotMatch(section.innerHTML, /<h1/);
    if (id === 'g8-04') {
      assert.match(studentHeading, /不重複的隨機抽取[\s\S]*從全班抽出四位不同的同學/);
    }
    assert.ok(planSection.includes(`href="${module.resources.records}"`), `${id}: plan links to its own record page`);
    assert.ok(planSection.includes(`${module.periods} 節`), `${id}: recommended periods remain in the plan`);
    for (const period of [1, 2]) {
      const required = steps.slice(1).filter(step => step.period === period && !step.optional).map(step => CourseScenarios.escapeHtml(step.title));
      assert.ok(planSection.includes(`<strong>第 ${period} 節</strong> ${required.join(' → ')}`), `${id}: pacing matches the route`);
    }
    assert.ok(recordSection.includes(CourseScenarios.formatPrompt(exit.response)), `${id}: record and exit prompt agree`);
    const optionalActivities = steps.filter(step => step.optional).map(step => CourseScenarios.escapeHtml(step.title));
    const optionalRow = planSection.match(/<p><strong>選做活動<\/strong> (.*?)<\/p>/);
    assert.equal(optionalRow?.[1], optionalActivities.length ? optionalActivities.join('、') : undefined, `${id}: optional activities match the student route`);
    if (module.activity) {
      const preview = steps.find(step => step.todo === module.activity.preview);
      const practice = steps.find(step => step.todo === module.activity.practice);
      assert.ok(preview && practice, `${id}: the lesson plan and the student route share their instructions`);
      assert.equal(practice.link, undefined, `${id}: the record template stays in teacher prep`);
      for (const question of Object.values(module.activity.questions)) {
        assert.ok(planSection.includes(CourseScenarios.escapeHtml(CourseScenarios.plainPrompt(question))));
        assert.ok(recordSection.includes(CourseScenarios.formatPrompt(question)));
      }
      for (const instruction of [module.activity.preview, module.activity.practice]) {
        assert.ok(planSection.includes(CourseScenarios.escapeHtml(instruction)));
      }
    }
    assert.deepEqual(Array.from(exit.evidence), module.evidence);
    assert.equal(exit.checks[0], module.successCriteria);
    assert.ok(steps.every(step => !step.link), `${id}: the student route stays on the lesson page`);
    assert.match(exit.todo, /班級平台.*繳交/);
    assert.ok(prep.includes(`href="${module.resources.records}"`), `${id}: teachers can reach the record template`);
    assert.match(section.innerHTML, /從哪裡開始[\s\S]*最後交什麼/);
    assert.match(section.innerHTML, /data-lesson-start/);
  assert.match(section.innerHTML, /data-lesson-second disabled>開始第二節/);
    assert.doesNotMatch(section.innerHTML, /怎樣算達標|離堂檢核/);
    const teacherResources = /href="[^"]*(?:lesson-plan-grade|student-record|teacher-resources)\b|教師備課：本課教案/;
    assert.doesNotMatch(section.innerHTML, teacherResources, `${page}: start guide only shows student materials`);
    assert.doesNotMatch(studentHeading, teacherResources, `${page}: student heading has no teacher resource links`);
  }
  const filename = `lesson-plan-grade-${grade}.html`;
  const html = fs.readFileSync(path.join(root, filename), 'utf8');
  const map = home.match(new RegExp(`<article class="curriculum-grade curriculum-grade-${grade}"[^>]*>([\\s\\S]*?)<\\/article>`))?.[1];
  const resources = prep.match(new RegExp(`<div id="grade-${grade}"[^>]*>([\\s\\S]*?)<\\/div>`))?.[1];
  assert.ok(map, `grade ${grade} home map should exist`);
  assert.ok(resources, `grade ${grade} teaching resources should exist`);
  assert.match(map, new RegExp(`href="1150${grade}00.html"`));
  assert.match(resources, new RegExp(`href="${filename}"`));
  assert.equal((html.match(/<h1>/g) || []).length, 1, `${filename} should have one H1`);
  // 一次只看一課：每課自己一頁，全年級共通的內容另外放。
  const pagesInPlan = [...html.matchAll(/<section class="teacher-step [^"]*" id="([^"]+)"[^>]*>\s*<h2>([^<]+)<\/h2>([\s\S]*?)<\/section>/g)];
  assert.deepEqual(pagesInPlan.slice(0, 6).map(([, id]) => id), [1, 2, 3, 4, 5, 6].map(lesson => `lesson-${lesson}`));
  pagesInPlan.forEach(([, , heading, body], index) => assert.equal((heading + body).match(/第 [1-6] 課｜/g)?.length || 0, index < 6 ? 1 : 0, `${filename} 的「${heading}」混進別課的內容`));
  assert.ok(pagesInPlan.some(([, , heading]) => heading === '評量方式'));
  assert.match(html, /data-teacher-steps/);
  assert.match(html, /4：能遷移與改良/);
  assert.match(html, /姓名和進度只存在學生自己的瀏覽器/);
  assert.match(html, /<div class="lesson-table-scroll"><table data-stack>/);

  const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));
  for (const [, href] of html.matchAll(/href="([^"]+)"/g)) {
    if (href.startsWith('#')) {
      assert.ok(ids.has(href.slice(1)), `${filename} has a broken section link: ${href}`);
    } else if (!/^(?:https?:|mailto:)/.test(href)) {
      assert.ok(fs.existsSync(path.join(root, href.split('#')[0])), `${filename} has a missing local link: ${href}`);
    }
  }
}

// Shared teaching documents are rendered pages, not raw Markdown, wherever teachers click them.
for (const [source, page, heading] of [['STUDENT_RECORDS.md', 'student-records.html', '七、八年級課程學習紀錄表'], ['CURRICULUM_ALIGNMENT.md', 'curriculum-alignment.html', '官方來源與引用方式']]) {
  const html = fs.readFileSync(path.join(root, page), 'utf8');
  assert.ok(html.includes(heading), `${page} should be built from ${source}`);
  assert.match(prep, new RegExp(`href="${page}"`), `teacher prep should link ${page}`);
  assert.doesNotMatch(prep, new RegExp(`href="${source}"`), `teacher prep should link the rendered page for ${source}`);
  for (const [, href] of html.matchAll(/href="([^"#]+)/g)) {
    if (!/^(?:https?:|mailto:)/.test(href)) assert.ok(fs.existsSync(path.join(root, href)), `${page} has a missing local link: ${href}`);
  }
}

console.log('lesson plan pages and links passed');
