'use strict';

// Features that need a web address explain themselves only when the page is opened from a folder.
document.querySelectorAll('[data-local-help]').forEach(note => { note.hidden = location.protocol !== 'file:'; });

// Preserve links to the former teacher section on the course homepage.
if (!document.querySelector('#teacher-resources') && /^#(?:teacher-resources|grade-[78])$/.test(location.hash)) {
  location.replace(`teacher-resources.html${location.search}${location.hash}`);
}

const demoToggles = document.querySelectorAll('[data-demo-toggle]');
const teacher = window.TeacherDemo;
function renderDemo() {
  const on = teacher.isOn();
  for (const button of demoToggles) {
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? '結束教師示範模式' : '開啟教師示範模式';
    button.classList.toggle('is-on', on);
  }
  document.querySelectorAll('[data-demo-state]').forEach(note => { note.hidden = !on; });
}
if (demoToggles.length && teacher) {
  for (const button of demoToggles) button.addEventListener('click', () => {
    teacher.toggle();
    renderDemo();
  });
  renderDemo();
}
