/* ShellPath game: path, lessons, XP, streaks and hearts. */
(function () {
  'use strict';
  const { Shell, stripMarks } = window.ShellPathOS;
  const { UNITS, HOME } = window.ShellPathCourse;

  const STORE = 'shellpath-progress-v1';
  const MAX_HEARTS = 5;
  const REFILL_MS = 30 * 60 * 1000;
  const DAILY_GOAL = 30;
  const app = document.getElementById('app');

  /* ---------- Icons ---------- */
  const ICON = {
    flame: '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5 5 6 5 11a5 5 0 0 1-10 0c0-2.2 1-3.8 2.3-5 .2 1.6.9 2.7 2 3.2C10.6 8.3 11.3 5 12 2z"/></svg>',
    heart: '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.4C.9 8.2 3 4.5 6.6 4.5c2.1 0 3.5 1.1 4.4 2.4.9-1.3 2.3-2.4 4.4-2.4 3.6 0 5.7 3.7 4.2 7.1C19.5 16.4 12 21 12 21z"/></svg>',
    bolt: '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 2 4 13.5h6.5L9.5 22 20 9.5h-6.6L13.5 2z"/></svg>',
    check: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    cross: '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    lock: '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 10V8a5 5 0 0 1 10 0v2h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h1zm2 0h6V8a3 3 0 0 0-6 0v2z"/></svg>',
    flag: '<svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 2h2v20H5zM8 3h11l-2.5 4.5L19 12H8z"/></svg>',
  };

  /* ---------- State ---------- */
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

  function fresh() { return { xp: 0, hearts: MAX_HEARTS, heartsAt: Date.now(), streak: 0, lastDay: null, days: [], dailyXp: 0, dailyDay: null, done: {} }; }
  let S = fresh();
  try { const raw = localStorage.getItem(STORE); if (raw) S = Object.assign(fresh(), JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* ignore */ } }

  function tick() {
    // refill hearts over time
    if (S.hearts < MAX_HEARTS) {
      const n = Math.floor((Date.now() - S.heartsAt) / REFILL_MS);
      if (n > 0) { S.hearts = Math.min(MAX_HEARTS, S.hearts + n); S.heartsAt += n * REFILL_MS; }
    }
    if (S.hearts >= MAX_HEARTS) S.heartsAt = Date.now();
    // streak lapses after a missed day
    if (S.lastDay && dayDiff(S.lastDay, dayKey()) > 1) S.streak = 0;
    if (S.dailyDay !== dayKey()) { S.dailyXp = 0; S.dailyDay = dayKey(); }
  }
  tick(); save();

  function earn(xp) {
    const t = dayKey();
    if (S.dailyDay !== t) { S.dailyXp = 0; S.dailyDay = t; }
    S.xp += xp; S.dailyXp += xp;
    if (S.lastDay !== t) {
      S.streak = S.lastDay && dayDiff(S.lastDay, t) === 1 ? S.streak + 1 : 1;
      S.lastDay = t;
      S.days = (S.days || []).concat(t).slice(-14);
    }
    save();
  }
  function loseHeart() { if (S.hearts >= MAX_HEARTS) S.heartsAt = Date.now(); S.hearts = Math.max(0, S.hearts - 1); save(); }
  function nextHeartIn() { const ms = REFILL_MS - (Date.now() - S.heartsAt); const m = Math.max(0, Math.ceil(ms / 60000)); return m + ' min'; }

  /* ---------- Course helpers ---------- */
  const FLAT = [];
  UNITS.forEach((u) => u.lessons.forEach((l) => FLAT.push({ unit: u, lesson: l })));
  const isUnlocked = (id) => { const i = FLAT.findIndex((x) => x.lesson.id === id); return i === 0 || !!S.done[FLAT[i - 1].lesson.id]; };
  const currentId = () => { const x = FLAT.find((f) => !S.done[f.lesson.id]); return x ? x.lesson.id : null; };

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const termHTML = (s) => esc(s).replace(/\x01d/g, '<span class="t-dir">').replace(/\x01x/g, '<span class="t-exe">').replace(/\x01m/g, '<span class="t-match">').replace(/\x02/g, '</span>');
  const normCmd = (s) => s.trim().replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase();
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  /* ---------- Top bar ---------- */
  function topbar() {
    tick();
    return `<header class="topbar"><div class="wrap topbar-in">
      <div class="brand"><span class="brand-mark">&gt;_</span><span class="brand-name">ShellPath</span></div>
      <div class="stats">
        <span class="stat streak ${S.streak ? '' : 'cold'}" title="Day streak">${ICON.flame}${S.streak}</span>
        <span class="stat xp" title="Total XP">${ICON.bolt}${S.xp}</span>
        <span class="stat hearts" title="Hearts${S.hearts < MAX_HEARTS ? ': next in ' + nextHeartIn() : ''}">${ICON.heart}${S.hearts}</span>
      </div></div></header>`;
  }

  /* ---------- Home ---------- */
  const ZIG = [0, 48, 72, 48, 0, -48, -72, -48];

  function renderHome() {
    L = null;
    const cur = currentId();
    let zi = 0;
    const units = UNITS.map((u, ui) => {
      const nodes = u.lessons.map((l) => {
        const done = !!S.done[l.id]; const open = isUnlocked(l.id); const isCur = l.id === cur;
        const cls = ['node', l.challenge ? 'challenge' : '', done ? 'done' : open ? '' : 'locked', isCur ? 'current' : ''].join(' ');
        const icon = done ? ICON.check : !open ? ICON.lock : l.challenge ? ICON.flag : '&gt;_';
        const x = ZIG[zi++ % ZIG.length];
        const label = `${l.challenge ? 'Challenge: ' : ''}${l.title}${done ? ' (completed)' : !open ? ' (locked)' : ''}`;
        return `<li style="--x:${x}">
          ${isCur ? `<span class="bubble">${S.done[FLAT[0].lesson.id] ? 'Next' : 'Start'}</span>` : ''}
          <button class="${cls}" data-lesson="${l.id}" ${open ? '' : 'aria-disabled="true"'} aria-label="${esc(label)}">${icon}</button>
          <span class="node-label">${esc(l.title)}</span></li>`;
      }).join('');
      return `<section class="unit" style="--u:var(--${u.color});--ud:var(--${u.color}-deep)">
        <div class="unit-head"><p class="eyebrow">Unit ${ui + 1}</p><h2>${esc(u.title)}</h2><p>${esc(u.desc)}</p>
          <div class="unit-cmds">${u.cmds.map((c) => `<span>${esc(c)}</span>`).join('')}</div></div>
        <ol class="nodes">${nodes}</ol></section>`;
    }).join('');

    const goalPct = Math.min(100, Math.round((S.dailyXp / DAILY_GOAL) * 100));
    const today = new Date(); const days = new Set(S.days || []);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today); d.setDate(today.getDate() - (6 - i));
      return `<div class="d"><span class="dot ${days.has(dayKey(d)) ? 'on' : ''}"></span>${'SMTWTFS'[d.getDay()]}</div>`;
    }).join('');
    const doneCount = Object.keys(S.done).length;
    const canPractice = practicePool().length >= 3;

    app.innerHTML = topbar() + `<main class="wrap home">
      <div class="path">${units}</div>
      <aside class="side">
        <div class="card"><h3>Daily goal</h3>
          <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${DAILY_GOAL}" aria-valuenow="${Math.min(S.dailyXp, DAILY_GOAL)}"><span style="width:${goalPct}%"></span></div>
          <div class="meter-label"><span>${S.dailyXp} / ${DAILY_GOAL} XP today</span><span>${goalPct >= 100 ? 'Done!' : ''}</span></div>
          <div class="week" aria-label="Days practised this week">${week}</div>
        </div>
        <div class="card"><h3>Practice</h3>
          <p>${canPractice ? 'Review questions from lessons you have finished. Earns a heart back.' : 'Finish a couple of lessons to unlock practice.'}</p>
          <button class="btn ghost" id="practice" ${canPractice ? '' : 'disabled'}>Practise</button>
        </div>
        <div class="card about"><h3>How it works</h3>
          <p>Each lesson teaches a few commands, then you type them into a safe pretend terminal. Nothing you do here can harm your computer.</p>
          <p>Wrong answers cost a heart. Hearts come back every 30 minutes, or earn one by practising.</p>
          <p>${doneCount} of ${FLAT.length} lessons completed.</p>
          <button class="linkbtn" id="reset">Reset my progress</button>
        </div>
      </aside></main>`;

    app.querySelectorAll('[data-lesson]').forEach((b) => b.addEventListener('click', () => {
      if (!isUnlocked(b.dataset.lesson)) return;
      startLesson(b.dataset.lesson);
    }));
    const pb = document.getElementById('practice'); if (pb) pb.onclick = startPractice;
    document.getElementById('reset').onclick = confirmReset;
    const curBtn = app.querySelector('.node.current');
    if (curBtn && !renderHome.scrolled) { renderHome.scrolled = true; curBtn.scrollIntoView({ block: 'center' }); }
  }

  function confirmReset() {
    const card = document.getElementById('reset').parentElement;
    card.innerHTML = `<h3>Reset progress?</h3><p>This clears your XP, streak and completed lessons. It cannot be undone.</p>
      <div class="actions"><button class="btn bad" id="reset-yes">Reset</button><button class="btn ghost" id="reset-no">Keep</button></div>`;
    document.getElementById('reset-yes').onclick = () => { S = fresh(); save(); renderHome(); };
    document.getElementById('reset-no').onclick = renderHome;
  }

  /* ---------- Terminal widget ---------- */
  class Term {
    constructor(sh, onRun) {
      this.sh = sh; this.onRun = onRun; this.hIdx = null; this.draft = '';
      this.el = document.createElement('div');
      this.el.className = 'term';
      this.el.innerHTML = `<div class="term-bar"><i></i><i></i><i></i><span></span></div>
        <div class="term-body"><div class="term-out"></div><label class="term-line"><span class="term-prompt"></span><input id="term-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Terminal command"></label></div>`;
      this.out = this.el.querySelector('.term-out');
      this.body = this.el.querySelector('.term-body');
      this.input = this.el.querySelector('input');
      this.title = this.el.querySelector('.term-bar span');
      this.promptEl = this.el.querySelector('.term-prompt');
      this.body.addEventListener('mouseup', () => { if (!window.getSelection().toString()) this.input.focus(); });
      this.input.addEventListener('keydown', (e) => this.key(e));
      this.print('<span class="t-dim">Welcome to ShellPath Linux. Type  help  to see every command.</span>');
      this.update();
    }
    promptHTML() { return `<span class="p-user">${this.sh.user}@${this.sh.host}</span>:<span class="p-path">${esc(this.sh.tildePath(this.sh.cwd))}</span>$ `; }
    update() { this.promptEl.innerHTML = this.promptHTML(); this.title.textContent = `${this.sh.user}@${this.sh.host}: ${this.sh.tildePath(this.sh.cwd)}`; }
    print(html) { const d = document.createElement('div'); d.innerHTML = html; this.out.appendChild(d); }
    scroll() { this.body.scrollTop = this.body.scrollHeight; }
    exec(line) {
      this.print(this.promptHTML() + esc(line));
      const r = this.sh.run(line);
      if (r.clear) this.out.innerHTML = '';
      for (const c of r.chunks) this.print(c.k === 'err' ? `<span class="t-err">${esc(stripMarks(c.t))}</span>` : termHTML(c.t));
      this.update(); this.scroll();
      const out = r.chunks.filter((c) => c.k === 'out').map((c) => stripMarks(c.t)).join('\n');
      if (line.trim()) this.onRun({ line, cmds: r.cmds, code: r.code, out, sh: this.sh });
    }
    key(e) {
      const h = this.sh.history;
      if (e.key === 'Enter') { e.preventDefault(); const v = this.input.value; this.input.value = ''; this.hIdx = null; this.exec(v); }
      else if (e.key === 'ArrowUp') {
        e.preventDefault(); if (!h.length) return;
        if (this.hIdx === null) { this.draft = this.input.value; this.hIdx = h.length; }
        this.hIdx = Math.max(0, this.hIdx - 1); this.input.value = h[this.hIdx];
      } else if (e.key === 'ArrowDown') {
        e.preventDefault(); if (this.hIdx === null) return;
        this.hIdx++;
        if (this.hIdx >= h.length) { this.hIdx = null; this.input.value = this.draft; } else this.input.value = h[this.hIdx];
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const c = this.sh.complete(this.input.value);
        if (c.options.length) { this.print(this.promptHTML() + esc(this.input.value)); this.print(esc(c.options.join('  '))); this.scroll(); }
        this.input.value = c.line;
      } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); this.out.innerHTML = ''; }
      else if (e.key === 'c' && e.ctrlKey && this.input.selectionStart === this.input.selectionEnd) {
        e.preventDefault(); this.print(this.promptHTML() + esc(this.input.value) + '^C'); this.input.value = ''; this.scroll();
      }
    }
    focus() { setTimeout(() => this.input.focus({ preventScroll: true }), 30); }
  }

  /* ---------- Lesson engine ---------- */
  let L = null;

  function startLesson(id) {
    const { unit, lesson } = FLAT.find((f) => f.lesson.id === id);
    tick();
    if (S.hearts <= 0 && !lesson.challenge) return renderNoHearts(null);
    const steps = lesson.challenge ? [{ type: 'challenge' }] : lesson.steps.slice();
    L = { unit, lesson, queue: steps, pos: 0, done: 0, answered: 0, mistakes: 0, startedAt: Date.now(), practice: false };
    L.shell = new Shell(lesson.world(), HOME);
    L.term = new Term(L.shell, onCommand);
    renderStep();
  }

  function practicePool() {
    return FLAT.filter((f) => S.done[f.lesson.id] && !f.lesson.challenge)
      .flatMap((f) => f.lesson.steps.filter((s) => s.type === 'quiz' || s.type === 'fill'));
  }

  function startPractice() {
    const pool = shuffle(practicePool()).slice(0, 5);
    L = { unit: UNITS[0], lesson: { id: 'practice', title: 'Practice' }, queue: pool, pos: 0, done: 0, answered: 0, mistakes: 0, startedAt: Date.now(), practice: true };
    renderStep();
  }

  function heartsBadge() {
    return L.practice || L.lesson.challenge ? '' : `<span class="lesson-hearts" aria-label="${S.hearts} hearts">${ICON.heart}${S.hearts}</span>`;
  }

  function renderStep() {
    const step = L.queue[L.pos];
    L.step = step; L.state = 'idle'; L.usedAnswer = false; L.sel = null; L.hintLevel = 0; L.goalDone = new Set();
    const pct = Math.round((L.pos / L.queue.length) * 100);
    app.innerHTML = `<div class="lesson" style="--u:var(--${L.unit.color});--ud:var(--${L.unit.color}-deep)">
      <div class="wrap lesson-top"><button class="x-btn" id="quit" aria-label="Quit lesson">${ICON.cross}</button>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>${heartsBadge()}</div>
      <div class="stage"><div class="wrap"><div class="stage-in" id="stage"></div></div></div>
      <div class="checkbar" id="bar"><div class="wrap"><div class="checkbar-in" id="bar-in"></div></div></div></div>`;
    document.getElementById('quit').onclick = confirmQuit;
    const st = document.getElementById('stage');
    ({ learn: drawLearn, quiz: drawQuiz, fill: drawFill, task: drawTask, challenge: drawChallenge })[step.type](st, step);
  }

  function confirmQuit() {
    if (L.pos === 0 && L.answered === 0) return renderHome();
    const st = document.getElementById('stage');
    st.innerHTML = `<p class="step-kind">Leaving?</p><h1>Quit this lesson?</h1><p>Your progress in this lesson will be lost.</p>
      <div class="actions" style="justify-content:flex-start"><button class="btn" id="stay">Keep learning</button><button class="btn ghost" id="leave">Quit</button></div>`;
    document.getElementById('bar').hidden = true;
    document.getElementById('stay').onclick = () => { document.getElementById('bar').hidden = false; renderStep(); };
    document.getElementById('leave').onclick = renderHome;
  }

  function bar(html, kind) {
    const b = document.getElementById('bar');
    b.className = 'checkbar' + (kind ? ' ' + kind : '');
    document.getElementById('bar-in').innerHTML = html;
  }
  function primary(label, enabled, fn, cls) {
    return { html: `<button class="btn ${cls || ''}" id="primary" ${enabled ? '' : 'disabled'}>${label}</button>`, fn };
  }
  function setBar(left, btn, kind) {
    bar(`<div class="verdict">${left || ''}</div>${btn.html}`, kind);
    const p = document.getElementById('primary'); if (p) p.onclick = btn.fn;
  }
  function verdict(ok, title, msg) {
    return `<div class="badge">${ok ? ICON.check : ICON.cross}</div><div><h3>${title}</h3>${msg ? `<p>${msg}</p>` : ''}</div>`;
  }
  const PRAISE = ['Nice!', 'Correct!', 'Great job!', 'Spot on!', 'You got it!', 'Excellent!'];
  const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];

  function next() {
    L.pos++; L.done++;
    if (L.pos >= L.queue.length) return finish();
    renderStep();
  }

  function wrong(step) {
    L.mistakes++;
    if (!L.practice && !L.lesson.challenge) loseHeart();
    // Try it again at the end of the lesson
    L.queue.push(step);
    const h = document.querySelector('.lesson-hearts'); if (h) h.innerHTML = ICON.heart + S.hearts;
  }

  function afterWrongContinue() {
    if (!L.practice && S.hearts <= 0) return renderNoHearts(L.lesson.id);
    next();
  }

  /* learn */
  function drawLearn(st, s) {
    st.innerHTML = `<p class="step-kind">New idea</p><h1>${s.title}</h1><div class="prose">${s.body}</div>
      ${s.example ? `<pre class="example">${esc(s.example)}</pre>` : ''}
      ${s.explainParts ? `<dl class="parts">${s.explainParts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : ''}`;
    setBar('', primary('Continue', true, next));
    document.getElementById('primary').focus({ preventScroll: true });
  }

  /* quiz */
  function drawQuiz(st, s) {
    const order = s._order || (s._order = shuffle(s.choices.map((_, i) => i)));
    st.innerHTML = `<p class="step-kind">Choose the answer</p><h1>${s.q}</h1>
      <div class="choices" role="radiogroup">${order.map((ci, k) => `<button class="choice" role="radio" aria-checked="false" data-i="${ci}"><span class="key">${k + 1}</span><span>${esc(s.choices[ci])}</span></button>`).join('')}</div>`;
    const btns = [...st.querySelectorAll('.choice')];
    const check = () => {
      if (L.sel === null) return;
      L.answered++;
      btns.forEach((b) => { b.disabled = true; });
      const ok = L.sel === s.answer;
      btns.find((b) => +b.dataset.i === s.answer).classList.add('right');
      if (!ok) { btns.find((b) => +b.dataset.i === L.sel).classList.add('wrong'); wrong(s); }
      L.state = 'checked';
      setBar(verdict(ok, ok ? praise() : 'Not quite', ok ? (s.explain || '') : `Correct answer: <b>${esc(s.choices[s.answer])}</b>${s.explain ? '. ' + s.explain : ''}`),
        primary('Continue', true, ok ? next : afterWrongContinue, ok ? '' : 'bad'), ok ? 'ok' : 'bad');
      document.getElementById('primary').focus({ preventScroll: true });
    };
    const pick = (b) => {
      if (L.state === 'checked') return;
      btns.forEach((x) => { x.classList.remove('sel'); x.setAttribute('aria-checked', 'false'); });
      b.classList.add('sel'); b.setAttribute('aria-checked', 'true'); L.sel = +b.dataset.i;
      setBar('', primary('Check', true, check));
    };
    btns.forEach((b) => b.addEventListener('click', () => pick(b)));
    L.keys = (e) => { const n = parseInt(e.key, 10); if (n >= 1 && n <= btns.length && L.state !== 'checked') pick(btns[n - 1]); };
    setBar('', primary('Check', false, check));
  }

  /* fill */
  function drawFill(st, s) {
    st.innerHTML = `<p class="step-kind">Type the command</p><h1>${s.q}</h1>
      <label class="fill"><span class="p">learner@shellpath:~$</span><input id="fill-input" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Your command"></label>
      <p class="t-dim" style="color:var(--muted);font-size:.9rem">This one is not run. Just type it and press <kbd>Enter</kbd>.</p>`;
    const inp = document.getElementById('fill-input');
    const check = () => {
      if (!inp.value.trim()) return;
      L.answered++; inp.disabled = true; L.state = 'checked';
      const ok = s.answers.some((a) => normCmd(a) === normCmd(inp.value));
      if (!ok) wrong(s);
      setBar(verdict(ok, ok ? praise() : 'Not quite', ok ? '' : `One correct answer: <code>${esc(s.answers[0])}</code>`),
        primary('Continue', true, ok ? next : afterWrongContinue, ok ? '' : 'bad'), ok ? 'ok' : 'bad');
      document.getElementById('primary').focus({ preventScroll: true });
    };
    inp.addEventListener('input', () => { const p = document.getElementById('primary'); if (p) p.disabled = !inp.value.trim(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(); } });
    setBar('', primary('Check', false, check));
    setTimeout(() => inp.focus({ preventScroll: true }), 30);
  }

  /* task */
  function drawTask(st, s) {
    st.innerHTML = `<p class="step-kind">Your turn</p><div class="goal"><h1 class="goal-text">${s.goal}</h1>
      <div id="hint-area"></div></div><div id="term-slot"></div>`;
    document.getElementById('term-slot').appendChild(L.term.el);
    L.term.scroll(); L.term.focus();
    drawHintArea(s);
    setBar('', primary('Continue', false, next));
  }

  function drawHintArea(s) {
    const area = document.getElementById('hint-area'); if (!area) return;
    const lvl = L.hintLevel;
    area.innerHTML = (lvl >= 1 ? `<div class="hint"><b>Hint:</b> ${esc(s.hint)}</div>` : '') +
      (lvl >= 2 ? `<div class="hint"><b>Type:</b> <code>${esc(s.answer)}</code></div>` : '') +
      `<div class="hint-row">${lvl === 0 ? '<button class="linkbtn" id="hint-btn">Show a hint</button>' : lvl === 1 ? '<button class="linkbtn" id="hint-btn">Show me the answer</button>' : ''}</div>`;
    const hb = document.getElementById('hint-btn');
    if (hb) hb.onclick = () => { L.hintLevel++; if (L.hintLevel === 2) L.usedAnswer = true; drawHintArea(s); L.term.focus(); };
  }

  function onCommand(ctx) {
    if (!L || L.state === 'checked') return;
    const s = L.step;
    if (s.type === 'task') {
      let ok = false;
      try { ok = !!s.check(ctx); } catch (e) { ok = false; }
      if (ok) {
        L.state = 'checked'; L.answered++;
        if (L.usedAnswer) { L.mistakes++; L.usedAnswer = false; }
        setBar(verdict(true, praise(), ''), primary('Continue', true, next), 'ok');
        document.getElementById('primary').focus({ preventScroll: true });
      } else if (ctx.code !== 0 && L.hintLevel === 0) {
        const area = document.getElementById('hint-area');
        if (area && !area.querySelector('.nudge')) area.insertAdjacentHTML('afterbegin', '<div class="hint nudge">Errors are normal. Read the red text, it usually says what went wrong.</div>');
      }
    } else if (s.type === 'challenge') {
      checkGoals(ctx);
    }
  }

  /* challenge */
  function drawChallenge(st) {
    const lesson = L.lesson;
    st.innerHTML = `<p class="step-kind">Challenge</p><h1>${esc(lesson.title)}</h1><p class="story">${lesson.story}</p>
      <ul class="goals" id="goals"></ul><div id="term-slot"></div><div id="ch-hints"></div>`;
    document.getElementById('term-slot').appendChild(L.term.el);
    drawGoals(); drawChallengeHints();
    L.term.focus();
    setBar(`<p style="color:var(--muted)">${lesson.ordered ? 'Complete the goals in order.' : 'Complete the goals in any order.'}</p>`, primary('Continue', false, next));
  }
  function drawGoals() {
    const g = L.lesson.goals; let firstOpen = g.findIndex((_, i) => !L.goalDone.has(i));
    document.getElementById('goals').innerHTML = g.map((x, i) => {
      const ok = L.goalDone.has(i);
      const cls = ok ? 'ok' : L.lesson.ordered ? (i === firstOpen ? 'next' : 'wait') : '';
      return `<li class="${cls}"><span class="tick">${ok ? ICON.check : ''}</span><span>${x.text}</span></li>`;
    }).join('');
  }
  function drawChallengeHints() {
    const h = L.lesson.hints || []; const lvl = L.hintLevel;
    const el = document.getElementById('ch-hints');
    el.innerHTML = `<div class="goal">${h.slice(0, lvl).map((t) => `<div class="hint"><b>Hint:</b> ${esc(t)}</div>`).join('')}
      ${lvl < h.length ? `<div class="hint-row"><button class="linkbtn" id="ch-hint">${lvl ? 'Another hint' : 'Stuck? Show a hint'}</button></div>` : ''}</div>`;
    const b = document.getElementById('ch-hint'); if (b) b.onclick = () => { L.hintLevel++; drawChallengeHints(); L.term.focus(); };
  }
  function checkGoals(ctx) {
    const g = L.lesson.goals;
    const test = (i) => { try { return !!g[i].check(ctx); } catch (e) { return false; } };
    if (L.lesson.ordered) {
      for (let i = 0; i < g.length; i++) {
        if (L.goalDone.has(i)) continue;
        if (test(i)) L.goalDone.add(i); else break;
      }
    } else g.forEach((_, i) => { if (!L.goalDone.has(i) && test(i)) L.goalDone.add(i); });
    drawGoals();
    if (L.goalDone.size === g.length) {
      L.state = 'checked';
      L.term.print('<span class="t-ok">✔ Challenge complete!</span>'); L.term.scroll();
      setBar(verdict(true, 'Challenge complete!', 'You did all of that in a real-style shell.'), primary('Continue', true, next), 'ok');
      document.getElementById('primary').focus({ preventScroll: true });
    }
  }

  /* ---------- End screens ---------- */
  function finish() {
    const secs = Math.round((Date.now() - L.startedAt) / 1000);
    const graded = Math.max(1, L.answered);
    const acc = Math.max(0, Math.round(((graded - L.mistakes) / graded) * 100));
    let xp;
    if (L.practice) {
      xp = 5;
      if (S.hearts < MAX_HEARTS) { S.hearts++; save(); }
    } else {
      const replay = !!S.done[L.lesson.id];
      xp = L.lesson.challenge ? 20 : 10;
      if (!L.lesson.challenge && L.mistakes === 0) xp += 5;
      if (replay) xp = Math.ceil(xp / 2);
      S.done[L.lesson.id] = true;
    }
    const beforeGoal = S.dailyXp < DAILY_GOAL;
    earn(xp);
    const hitGoal = beforeGoal && S.dailyXp >= DAILY_GOAL;
    const time = secs >= 60 ? Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0') : secs + 's';
    const art = L.lesson.challenge
      ? `learner@shellpath:~$ ./challenge\n[████████████] 100%\nStatus: CLEARED`
      : L.practice ? `learner@shellpath:~$ practice\n+1 heart restored`
      : `learner@shellpath:~$ lesson --finish\nLesson complete.\nexit code 0`;
    app.innerHTML = `<div class="wrap center"><div class="result">
      <pre class="result-art">${esc(art)}</pre>
      <h1>${L.practice ? 'Practice done!' : L.lesson.challenge ? 'Challenge cleared!' : 'Lesson complete!'}</h1>
      ${hitGoal ? '<p>You reached your daily goal. See you tomorrow!</p>' : S.streak > 0 ? `<p>${S.streak} day streak. Keep it going!</p>` : ''}
      <div class="tiles">
        <div class="tile" style="--c:var(--accent-deep)"><b>XP</b><span>+${xp}</span></div>
        <div class="tile" style="--c:var(--go)"><b>Accuracy</b><span>${L.lesson.challenge ? '—' : acc + '%'}</span></div>
        <div class="tile" style="--c:var(--u2)"><b>Time</b><span>${time}</span></div>
      </div>
      <button class="btn" id="primary">Continue</button></div></div>`;
    const p = document.getElementById('primary'); p.onclick = renderHome; p.focus();
    L = null;
  }

  function renderNoHearts(lessonId) {
    const canPractice = practicePool().length >= 3;
    app.innerHTML = topbar() + `<div class="wrap center"><div class="result">
      <pre class="result-art" style="color:var(--term-err)">${esc('learner@shellpath:~$ hearts\n0 hearts left\nerror: out of lives')}</pre>
      <h1>You ran out of hearts</h1>
      <p>Hearts refill one every 30 minutes. The next one arrives in about ${nextHeartIn()}. You can also earn one by practising.</p>
      <div class="actions">${canPractice ? '<button class="btn yellow" id="np-practice">Practise for a heart</button>' : ''}<button class="btn ghost" id="np-home">Back to the path</button></div>
      </div></div>`;
    L = null;
    const p = document.getElementById('np-practice'); if (p) p.onclick = startPractice;
    document.getElementById('np-home').onclick = renderHome;
  }

  /* ---------- Global keys ---------- */
  document.addEventListener('keydown', (e) => {
    if (!L) return;
    const inInput = e.target.tagName === 'INPUT';
    if (L.keys && L.step && L.step.type === 'quiz' && !inInput) L.keys(e);
    if (e.key === 'Enter' && !inInput && e.target.tagName !== 'BUTTON') {
      const p = document.getElementById('primary');
      if (p && !p.disabled) { e.preventDefault(); p.click(); }
    }
  });

  renderHome();
})();
