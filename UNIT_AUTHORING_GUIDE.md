# 新增教材單元指南

本指南提供給第一次維護本網站的人，說明如何依照既有架構新增或復刻一個課程單元。目標是讓新單元保有既有的教材內容、互動方式與視覺一致性，而不需要從空白頁面開始設計。

## 先了解網站分工

| 檔案或資料夾 | 用途 |
| --- | --- |
| `index.html` | 課程首頁與年級入口 |
| `1150700.html`～`1150706.html` | 七年級課程總覽與六個單元 |
| `1150800.html`～`1150806.html` | 八年級課程總覽與六個單元 |
| `learning-guides.js` | 自動加入各課的學習導航內容 |
| `course-scenarios.js` | 七、八年級共用情境文案、範例資料及下載路徑；見[課程情境切換指南](COURSE_SCENARIOS_GUIDE.md) |
| `site-theme.css` | 全站共用外觀規則 |
| `scratch_educators.html` | 教師補充資料：Scratch 教師帳戶圖解，不是學生單元範本 |
| `11507.zip`、`11508.zip` | 可下載的 Scratch 範例檔 |

改寫現有單元時，先更新模組資料，再依需要調整單元活動、學習路線或情境。

## 建立新單元的建議流程

### 1. 選擇最接近的既有單元作為範本

不要從空白 HTML 開始。先選一個互動形式最接近的新課：

- 概念介紹與小測驗：可參考七年級前段單元。
- 清單、資料追蹤與模擬：可參考八年級單元。
- 需要多步驟挑戰、提示與完成回饋：選擇已有相同互動模式的頁面。

複製範本後，先把新檔案命名為符合課程編號的 HTML，例如 `1150707.html` 或未來學期使用的新編號。保留原本載入的 `course-scenarios.js`、`learning-guides.js`、Tailwind、Noto Sans TC、Lucide 與 `site-theme.css`。若新增課號，另依[課程情境切換指南](COURSE_SCENARIOS_GUIDE.md)擴充套用範圍。

### 2. 保留共同外觀與年級主題

每個教材頁都應保留：

```html
<script src="lesson-assessments.js" defer></script>
<script src="learning-guides.js" defer></script>
<script src="lesson-labels.js" defer></script>
<script src="practice-blocks.js" defer></script>
<script src="practice-bank-7.js" defer></script> <!-- 八年級改用 practice-bank-8.js -->
<script src="practice-questions.js" defer></script>
<script src="adaptive-practice.js" defer></script>
<link rel="stylesheet" href="lesson-route.css">
<script src="teacher-demo.js" defer></script>
<script src="progress-file.js" defer></script>
<script src="lesson-proofs.js" defer></script>
<script src="display-options.js" defer></script>
<script src="explain-task.js" defer></script>
<script src="lesson-route.js" defer></script>
<script src="block-program-tasks.js" defer></script>
<script src="blockly-13.5.1.js" defer></script>
<script src="block-studio.js" defer></script>
<script src="block-program.js" defer></script>
<script src="lesson-preview.js" defer></script>
<script src="lesson-routes.js" defer></script>
<script src="course-scenarios.js"></script>
<link rel="stylesheet" href="site-theme.css">
<link rel="stylesheet" href="lesson-tailwind.css">
```

年級主色由共用導航自動套用：

- 七年級：靛藍，用於課程導覽、學習脈絡與主要強調。
- 八年級：青色，用於課程導覽、學習脈絡與主要強調。

互動訊息不必跟著年級色改變：

- 綠色：成功、完成、正確結果。
- 橘色：操作步驟、提醒、實驗中的狀態。
- 紅色：錯誤、警告或需要修正的答案。

這個規則能讓學生在不同單元中仍讀得懂互動訊息。

### 3. 先寫清楚一課的教學骨架

開始改 HTML 前，先用下列五項描述新課。這也是目前各課學習導航所採用的教學節奏：

1. **情境與目標**：學生這節課要解決什麼問題？
2. **概念示範**：要理解的 積木、資料或演算法是什麼？
3. **引導練習**：學生先觀察、預測或跟著操作什麼？
4. **獨立挑戰**：學生最後要完成哪一個可操作任務？
5. **成果與檢核**：要留下什麼證據，並能用自己的話說明什麼？

這五項先確定後，再安排畫面區塊和互動步驟，能避免頁面只有遊戲效果、卻缺少學習目標。

### 4. 更新單元頁面的內容

在複製後的 HTML 中，依序更新：

- `<title>`：寫出年級與單元名稱。
- 頁首標題、情境故事、任務目標與操作說明。
- 練習題、提示、範例資料與成功／失敗回饋文字。
- 上一課、下一課與課程總覽的連結。
- 如有 Scratch 範例檔，使用相對路徑連到對應 ZIP 或 `.sb3` 檔。

撰寫互動時，讓每一個按鈕都回答一個學習問題，例如「下一步會讓清單怎麼變？」或「為什麼這個條件要放在迴圈裡？」。完成提示除了寫「答對了」，也應指出學生剛剛驗證了哪個規則。

## 12 課共同標準

新增或修改單元時，都要符合下列標準。`tests/lesson-standard.test.cjs` 會逐課核對，不符合就不能發布。

1. **同樣的四階段**：探索 → 實作 → 挑戰 → 離堂，順序不變，共 4～6 步，分成兩節。階段由 `lesson-routes.js` 的 `route()` 自動標示。
2. **每一步都必做**：不設 `optional`，也不加只有某一課才有的暖身、連結或提問欄位。
3. **每一步都有相同的引導**：要做什麼、至少一個提示、成果檢查重點。
4. **每一步都由程式檢查**：探索至少有一題要答對，不能只按按鈕或看動畫。
5. **積木實作的通過條件相同**：執行一次，再通過「比對檢查」。每課都有流程圖、白話說和測試資料。
6. **挑戰的最後一步相同**：六種題型每輪抽三種，三種都達標、至少一題動手改程式。新增課程時，在 `practice-bank-7.js` 或 `practice-bank-8.js` 每級補至少兩支程式，欄位說明寫在檔案開頭：只寫正確的積木、每塊可能寫錯的樣子、目標、概念提示和生活情境，六種題型與答案會自動產生。寫完執行 `node --test tests/practice-bank.test.cjs`，會用另一套執行方法核對每一題的答案。
7. **離堂任務相同**：至少三格填空、一題排句子的說明、勾選繳交。
8. **一次只有一個主要按鈕**：每個畫面都在該步驟的 `taskActions` 依順序列出要操作的元件。用 `answer(欄位, 檢查按鈕)` 表示先填再檢查，用 `press(按鈕)` 表示按下，用 `wait(說明, 條件)` 表示動畫播放中。頁尾只顯示下列其中一種：翻頁、現在要做的事、請稍等、前往下一步。重來、換題這類按鈕加進 `lesson-route.js` 的 `laterControls`，沒輪到以前會鎖住。版面檢查會逐頁確認主要按鈕只有一個。CodeGame 和 Python Lab 也用同一條規則，分別由 `codegame/game.js` 的 `guideNow()` 和 `pythonlab/operation-guide.js` 決定。
9. **載入的共用檔案相同**：除了字型，不從外部網站載入元件。補充內容放在 `teacherOnly`，只有教師的「全部展開」看得到。

## 更新單元資料與學習導航

- 在 `modules/` 的單元 JSON 設定正式課名 `title`、目標 `goal`、建議節數 `periods`、標籤 `tags`、必交項目 `evidence` 陣列及達標條件 `successCriteria`。每項必交成果各占一個陣列項目。故事標題由 `course-scenarios.js` 提供。
- 離堂說明題在 `explain-task.js`：6 句裡有 3 句是對的，學生照「因為、所以、例如」排好。題目檔只放加鹽雜湊，不寫出答案。要新增或修改時，把草稿寫在**專案外面**，再執行 `node scripts/seal-explain.cjs <草稿>`；格式寫在那支程式的開頭，`tests/explain-task.test.cjs` 會核對每題剛好有一組答案。不對的句子要寫學生真的會有的誤解，提示只請學生回想，不說出答案。
- 專案是公開的，**不要把答案寫進測試檔**。需要正確答案時，用 `scripts/student-flow/solve.cjs` 照網站的規則現場算出來。
- 在 `learning-guides.js` 寫學生本課要做的事 `action` 和教師可指定的離堂提問 `exit`。在 `STUDENT_RECORDS.md` 維護表格，保留各課的 `<!-- assessment:單元 ID -->` 標記。
- 在 `lesson-routes.js` 設定步驟名稱、操作、檢核與提示。區塊本身有 ID 時，可直接用 `'#energy-trace'`。若 ID 在標題上，用 `{ up: '#route-energy-total' }` 找到包含標題和活動的區塊。使用既有連結的 ID 時保留原名。
- 進階挑戰（必做）在路線步驟設 `challenge: true`，會排在必做活動後面。寫字題用 `fill` 設定填空與 `check` 驗算；`check` 回傳要修改的空格與提醒，全部正確時不回傳。
- 改了課程頁的 Tailwind 樣式或 `list-lesson.jsx` 後，執行 `npm run build:lesson-assets`。共用練習按鈕文字在 `lesson-labels.js` 維護。
- 執行 `npm run build:lesson-plans`，同步課程地圖、學習導航資料、教案、紀錄頁、站內導覽和情境預設文字。執行 `npm test`，確認固定 ID 與產出檔已更新。新增或更換活動、離堂填空時，同步更新 `scripts/student-flow/lesson-tasks.cjs` 的做法，再執行 `npm run check:flow -- 課程編號`。
- 目前支援七、八年級各六課。增加課號時須先擴充模組目錄、路線、情境與建置，細節見[課程模組維護指南](MODULES_GUIDE.md)。

## 連結與資源規則

網站是靜態教材，新增內容時請使用相對路徑：

```html
<a data-course-direction="previous" href="1150706.html">← 上一課</a>
<a data-course-direction="next" href="1150708.html">下一課 →</a>
<a href="11507.zip">下載教材範例</a>
<img src="imgs/example.png" alt="範例操作畫面">
```

單元導覽以 `data-course-direction` 標記 `previous`、`next` 或 `outline`，供單元導覽使用。其他文件若要直達互動活動，可用 `?route=all#區塊ID` 展開示範。請使用站內相對連結。相對路徑可以讓教材同時適用於 GitHub Pages、本機資料夾與日後的其他部署位置。

新圖片請放入 `imgs/` 下有意義的子資料夾，檔名採用英文小寫與連字號，例如 `imgs/grade-7/loop-polygon-example.png`。圖片需要提供能說明畫面的 `alt` 文字。

## 自我檢查清單

完成後，逐項檢查：

- [ ] 新頁面保留 `learning-guides.js` 與 `site-theme.css`。
- [ ] 學習導航顯示模組的正式課名，頁首故事標題符合課程情境。
- [ ] 課程目標、互動步驟與完成回饋指向同一個核心概念。
- [ ] 前後單元、首頁、下載檔與圖片連結都能找到檔案。
- [ ] 成功、提醒與錯誤狀態仍分別使用綠、橘、紅等既有語意色。
- [ ] 手機寬度下，文字、按鈕與互動區仍能閱讀和點擊。
- [ ] 沒有把帳密、個人資訊或外部服務金鑰寫入 HTML 或 JavaScript。

## 提交前的最小驗證

在瀏覽器開啟新單元後，至少完成一次正常操作與一次錯誤操作：

1. 確認教學內容、按鈕與模擬器可以載入。
2. 確認正確操作會顯示完成回饋。
3. 確認錯誤操作有可理解的提示，不會讓學生卡住。
4. 點擊上一頁、下一頁、首頁與教材下載連結。
5. 回到首頁確認新單元入口已加入，或確認它已被放在正確的課程總覽位置。

## 建議的提交方式

一次提交聚焦一個可理解的改動，例如：

- `Add grade 7 loop challenge lesson`
- `Revise grade 8 list sorting activity`
- `Add learning guide for new unit`

若新單元包含大量圖片或 Scratch 範例檔，也應只加入本課需要的檔案。這樣未來要修正某一課時，比較容易找到對應的變更紀錄。

## 延伸閱讀

- [系統開發過程](DEVELOPMENT.md)：了解整個網站為何採用目前的教材定位與架構。
- [README](README.md)：查看七、八年級完整課程大綱與網站頁面說明。
