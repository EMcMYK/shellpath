/* ShellPath game: course tree, lessons, XP, streaks, hearts and ranks, all drawn as a terminal session. */
(function () {
  'use strict';
  const { Shell, stripMarks, COMMANDS, KEYWORDS } = window.ShellPathOS;
  const { UNITS, HOME, VERSIONS, stepVersion, lessonVersion, gradeFill, nearMiss } = window.ShellPathCourse;
  const { typoDistance } = window.ShellPathOS;

  const STORE = 'shellpath-progress-v1';
  const MAX_HEARTS = 5;
  const REFILL_MS = 30 * 60 * 1000;
  const DAILY_GOAL = 30;
  const RANKS = [[0, 'n00b'], [40, 'script_kiddie'], [120, 'h4x0r'], [240, '1337'], [360, 'r00t'], [480, 'shell_scripter'], [620, 'bash_wizard'], [760, 'kernel_h4x0r']];
  const app = document.getElementById('app');

  /* ---------- Tiny figlet ("standard" font, unsmushed) ---------- */
  const GLYPHS = {
    S: ['  ____  ', ' / ___| ', ' \\___ \\ ', '  ___) |', ' |____/ '],
    h: [' _     ', '| |__  ', "| '_ \\ ", '| | | |', '|_| |_|'],
    e: ['      ', '  ___ ', ' / _ \\', '|  __/', ' \\___|'],
    l: [' _ ', '| |', '| |', '| |', '|_|'],
    P: [' ____  ', '|  _ \\ ', '| |_) |', '|  __/ ', '|_|    '],
    a: ['       ', '  __ _ ', ' / _` |', '| (_| |', ' \\__,_|'],
    t: [' _   ', '| |_ ', '| __|', '| |_ ', ' \\__|'],
    O: ['  ___  ', ' / _ \\ ', '| | | |', '| |_| |', ' \\___/ '],
    K: [' _  __', '| |/ /', "| ' / ", '| . \\ ', '|_|\\_\\'],
    W: ['__        __', '\\ \\      / /', ' \\ \\ /\\ / / ', '  \\ V  V /  ', '   \\_/\\_/   '],
    N: [' _   _ ', '| \\ | |', '|  \\| |', '| |\\  |', '|_| \\_|'],
    E: [' _____ ', '| ____|', '|  _|  ', '| |___ ', '|_____|'],
    D: [' ____  ', '|  _ \\ ', '| | | |', '| |_| |', '|____/ '],
    G: ['  ____ ', ' / ___|', '| |  _ ', '| |_| |', ' \\____|'],
    A: ['    _    ', '   / \\   ', '  / _ \\  ', ' / ___ \\ ', '/_/   \\_\\'],
    M: [' __  __ ', '|  \\/  |', '| |\\/| |', '| |  | |', '|_|  |_|'],
    V: ['__     __', '\\ \\   / /', ' \\ \\ / / ', '  \\ V /  ', '   \\_/   '],
    R: [' ____  ', '|  _ \\ ', '| |_) |', '|  _ < ', '|_| \\_\\'],
    ' ': ['   ', '   ', '   ', '   ', '   '],
  };
  const figlet = (word) => [0, 1, 2, 3, 4].map((r) => word.split('').map((c) => GLYPHS[c][r]).join('').replace(/\s+$/, '')).join('\n');

  /* ---------- State ---------- */
  const dayKey = (d) => { d = d || new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00') - new Date(a + 'T12:00')) / 864e5);

  function fresh() { return { xp: 0, hearts: MAX_HEARTS, heartsAt: Date.now(), streak: 0, lastDay: null, days: [], dailyXp: 0, dailyDay: null, done: {} }; }
  let S = fresh();
  try { const raw = localStorage.getItem(STORE); if (raw) S = Object.assign(fresh(), JSON.parse(raw)); } catch (e) { /* storage unavailable */ }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) { /* ignore */ } }

  function tick() {
    if (S.hearts < MAX_HEARTS) {
      const n = Math.floor((Date.now() - S.heartsAt) / REFILL_MS);
      if (n > 0) { S.hearts = Math.min(MAX_HEARTS, S.hearts + n); S.heartsAt += n * REFILL_MS; }
    }
    if (S.hearts >= MAX_HEARTS) S.heartsAt = Date.now();
    if (S.lastDay && dayDiff(S.lastDay, dayKey()) > 1) S.streak = 0;
    if (S.dailyDay !== dayKey()) { S.dailyXp = 0; S.dailyDay = dayKey(); }
  }
  S.hearts = Math.max(0, Math.min(MAX_HEARTS, Number(S.hearts) || 0));
  for (const [half, original] of [['u5l2b', 'u5l2'], ['u8q', 'u8l1'], ['u12i', 'u12l1']]) if (S.done[original]) S.done[half] = true;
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
  function nextHeartIn() { const ms = REFILL_MS - (Date.now() - S.heartsAt); return Math.max(1, Math.ceil(ms / 60000)) + ' min'; }
  const rankOf = (xp) => { let r = RANKS[0]; for (const x of RANKS) if (xp >= x[0]) r = x; return r[1]; };
  const nextRank = (xp) => RANKS.find((x) => x[0] > xp);

  /* ---------- Course helpers ---------- */
  const FLAT = [];
  UNITS.forEach((u, ui) => u.lessons.forEach((l, li) => FLAT.push({ unit: u, lesson: l, num: `${ui + 1}.${li + 1}` })));
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const fileName = (l) => slug(l.title) + (l.challenge ? '.ctf' : l.reviewOf ? '.quiz' : '.sh');
  const unitDir = (u) => `unit_${String(UNITS.indexOf(u) + 1).padStart(2, '0')}`;
  // Open if already done (new lessons can be added before finished ones) or the one before it is done.
  const isUnlocked = (id) => { const i = FLAT.findIndex((x) => x.lesson.id === id); return i === 0 || !!S.done[id] || !!S.done[FLAT[i - 1].lesson.id]; };
  const part2Unlocked = () => FLAT.filter((f) => f.unit.part !== 2).every((f) => S.done[f.lesson.id]) || FLAT.some((f) => f.unit.part === 2 && S.done[f.lesson.id]);
  // "You are here": the next lesson after the furthest one finished. (Lessons added earlier in
  // the course later on stay open for catching up, without pulling the player backwards.)
  const currentId = () => {
    let last = -1;
    FLAT.forEach((f, k) => { if (S.done[f.lesson.id]) last = k; });
    const ahead = FLAT.find((f, k) => k > last && !S.done[f.lesson.id]);
    const any = FLAT.find((f) => !S.done[f.lesson.id]);
    return (ahead || any || { lesson: {} }).lesson.id || null;
  };
  const doneCount = () => FLAT.filter((f) => S.done[f.lesson.id]).length;

  /* ---------- Review pool ----------
     Every quiz and fill question, plus a recall question for key hands-on tasks, can come back
     later as review. Each has a stable id so we can remember which ones the player missed. */
  const REVIEW = [];
  FLAT.forEach((f, fi) => {
    if (f.lesson.challenge) return;
    f.lesson.steps.forEach((s, si) => {
      s._id = f.lesson.id + '#' + si;
      if (s.noReview) return; // only makes sense right after its lesson's own steps
      if (s.type === 'quiz' || s.type === 'fill') REVIEW.push({ id: s._id, fi, step: s });
      else if (s.type === 'task' && s.recall) REVIEW.push({ id: s._id, fi, step: { type: 'fill', q: s.recall.q, answers: s.recall.answers, hint: s.recall.hint, setup: s.recall.setup, usesTest: s.recall.usesTest, runnable: s.recall.runnable } });
    });
  });
  const missed = (id) => (S.missed && S.missed[id]) || 0;
  function bumpMissed(id, d) {
    if (!id) return;
    S.missed = S.missed || {};
    const v = Math.max(0, missed(id) + d);
    if (v) S.missed[id] = v; else delete S.missed[id];
    save();
  }
  // Weighted pick without replacement: missed questions come back much more often,
  // and recent lessons a little more than old ones.
  function pickReview(pool, n, nowFi) {
    const inPart2 = nowFi !== undefined && FLAT[nowFi] && FLAT[nowFi].unit.part === 2;
    const items = pool.map((r) => ({ r, w: 1 + 4 * missed(r.id) + (nowFi !== undefined && nowFi - r.fi <= 3 ? 2 : 0) + (inPart2 && FLAT[r.fi].unit.part === 2 ? 2 : 0) }));
    const out = [];
    while (out.length < n && items.length) {
      const total = items.reduce((a, x) => a + x.w, 0);
      let x = Math.random() * total; let k = 0;
      while (k < items.length - 1 && (x -= items[k].w) > 0) k++;
      const { r } = items.splice(k, 1)[0];
      // reviews also use a random version of the question
      out.push(Object.assign(stepVersion(r.step, Math.floor(Math.random() * VERSIONS)), { review: true, _id: r.id, from: FLAT[r.fi] }));
    }
    return out;
  }

  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const termHTML = (s) => esc(s).replace(/\x01d/g, '<span class="t-dir">').replace(/\x01x/g, '<span class="t-exe">').replace(/\x01m/g, '<span class="t-match">').replace(/\x02/g, '</span>');
  const normCmd = (s) => s.trim().replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase();
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ps1 = (path) => `<span class="u">learner@shellpath</span>:<span class="h">${esc(path || '~')}</span>$ `;
  const asciiBar = (n, total, width) => {
    const f = total ? Math.round((n / total) * width) : 0;
    return `[<span class="fill-c">${'#'.repeat(f)}</span><span class="dim">${'.'.repeat(width - f)}</span>]`;
  };
  const hpHTML = () => { const h = Math.max(0, Math.min(MAX_HEARTS, S.hearts)); return `<span class="hp" aria-label="${h} of ${MAX_HEARTS} hearts">${'♥'.repeat(h)}<span class="off">${'♥'.repeat(MAX_HEARTS - h)}</span></span>`; };
  const isTouch = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  // Move focus for keyboard users only. On phones, focusing a text box pops up the on-screen
  // keyboard and focusing a button leaves a highlight on it, so there we wait for a tap.
  const autoFocus = (el) => { if (el && !isTouch()) el.focus({ preventScroll: true }); };

  /* ---------- Wrapping command line ----------
     A plain <input> scrolls sideways when a command gets long. A real terminal wraps it onto the
     next line instead, so the command lines are inline editable spans that flow right after the
     prompt. This gives them the same .value / .disabled interface as an <input>. */
  function caretToEnd(el) {
    if (document.activeElement !== el) return;
    const r = document.createRange(); r.selectNodeContents(el); r.collapse(false);
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }
  function lineInput(el) {
    try { el.contentEditable = 'plaintext-only'; } catch (e) { /* not supported */ }
    if (el.contentEditable !== 'plaintext-only') el.contentEditable = 'true';
    Object.defineProperty(el, 'value', {
      get() { return el.textContent.replace(/\u00a0/g, ' ').replace(/\n/g, ''); },
      set(v) { el.textContent = v; caretToEnd(el); },
    });
    Object.defineProperty(el, 'disabled', {
      get() { return el.getAttribute('aria-disabled') === 'true'; },
      set(v) { el.contentEditable = v ? 'false' : 'true'; el.setAttribute('aria-disabled', v ? 'true' : 'false'); if (v) el.blur(); },
    });
    // Some phone keyboards skip the Enter keydown and only send a "new line" input.
    el.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'insertParagraph' || e.inputType === 'insertLineBreak') {
        e.preventDefault();
        el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      }
    });
    // Paste as plain text on one line.
    el.addEventListener('paste', (e) => {
      e.preventDefault();
      const t = (e.clipboardData ? e.clipboardData.getData('text') : '').replace(/\r?\n/g, ' ');
      if (!document.execCommand('insertText', false, t)) { el.textContent += t; caretToEnd(el); }
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // Strip any markup a browser sneaks in (e.g. <br> or <div> from older engines).
    el.addEventListener('input', () => { if (el.children.length) { const v = el.textContent; el.textContent = v; caretToEnd(el); } });
    return el;
  }

  /* ---------- Status bar ---------- */
  function statusBar() {
    tick();
    return `<header class="status"><div class="wrap status-in">
      <span><span class="tab">[shellpath]</span> <span class="dim hide-sm">0:course*</span></span>
      <span class="stats">
        <span><span class="k">streak:</span>${S.streak}d</span>
        <span><span class="k">xp:</span>${S.xp}</span>
        <span><span class="k">hp:</span>${hpHTML()}</span>
        <span class="hide-sm"><span class="k">rank:</span><span class="warnc">${rankOf(S.xp)}</span></span>
      </span></div></header>`;
  }

  /* ---------- Boot sequence ---------- */
  function boot() {
    let skip = false;
    try { skip = sessionStorage.getItem('shellpath-booted') === '1'; sessionStorage.setItem('shellpath-booted', '1'); } catch (e) { skip = true; }
    if (skip || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return renderHome();
    const lines = [
      '<span class="glow">ShellPath BIOS v1.337</span>  (c) the penguin collective',
      'Memory test: 640K ought to be enough for anybody ... ok',
      '[  <span class="okt">OK</span>  ] Mounted /home/learner',
      `[  <span class="okt">OK</span>  ] Started curriculum daemon (${FLAT.length} lessons, ${UNITS.length} units)`,
      `[  <span class="okt">OK</span>  ] Restored progress: ${S.xp} xp, ${S.streak} day streak`,
      '[  <span class="okt">OK</span>  ] Reached target: learning',
      '',
      'shellpath login: <span class="glow">learner</span>',
    ];
    app.innerHTML = '<div class="wrap boot" id="boot"></div>';
    const el = document.getElementById('boot');
    let i = 0; let done = false;
    const finish = () => { if (done) return; done = true; clearInterval(t); removeEventListener('keydown', finish); removeEventListener('pointerdown', finish); renderHome(); };
    const t = setInterval(() => { if (i < lines.length) { el.insertAdjacentHTML('beforeend', lines[i++] + '\n'); } else setTimeout(finish, 350); }, 110);
    addEventListener('keydown', finish); addEventListener('pointerdown', finish);
  }

  /* ---------- Home ---------- */
  let homeLog = [];
  let pendingReset = false;

  function renderHome() {
    L = null;
    const cur = currentId();
    const today = new Date(); const days = new Set(S.days || []);
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(today); d.setDate(today.getDate() - (6 - i));
      return days.has(dayKey(d)) ? '<span class="ok">■</span>' : '<span class="dim">·</span>';
    }).join(' ');
    const weekLbl = Array.from({ length: 7 }, (_, i) => { const d = new Date(today); d.setDate(today.getDate() - (6 - i)); return 'SMTWTFS'[d.getDay()]; }).join(' ');
    const nr = nextRank(S.xp);

    const treeHTML = (units, root) => {
      const tree = [`<div class="line glow">${root}/</div>`];
      units.forEach((u, k) => {
        const ui = UNITS.indexOf(u);
        const lastU = k === units.length - 1;
        const dn = u.lessons.filter((l) => S.done[l.id]).length;
        const uPre = lastU ? '└── ' : '├── ';
        const cPre = lastU ? '    ' : '│   ';
        tree.push(`<div class="line unit-line" style="--u:var(--${u.color})"><span class="pre">${uPre}</span>${unitDir(u)}_${slug(u.title)}/ <span class="count">[${dn}/${u.lessons.length}]${dn === u.lessons.length ? ' <span class="ok">pwned</span>' : ''}</span></div>`);
        tree.push(`<div class="line unit-cmds"><span class="pre">${cPre}│   </span># ${esc(u.cmds.join(' '))}</div>`);
        u.lessons.forEach((l, li) => {
          const lastL = li === u.lessons.length - 1;
          const done = !!S.done[l.id]; const open = isUnlocked(l.id); const isCur = l.id === cur;
          const st = done ? '[x]' : isCur ? '[>]' : open ? '[ ]' : '[#]';
          const cls = ['row', done ? 'done' : '', isCur ? 'current' : '', !open ? 'locked' : ''].join(' ');
          const name = slug(l.title);
          tree.push(`<div class="line" style="--u:var(--${u.color})"><span class="pre">${cPre}${lastL ? '└── ' : '├── '}</span><button class="${cls}" data-lesson="${l.id}" ${open ? '' : 'aria-disabled="true"'} aria-label="${esc(`Lesson ${ui + 1}.${li + 1}: ${l.title}${l.challenge ? ', challenge' : ''}${done ? ', completed' : !open ? ', locked' : ''}`)}"><span class="st">${st}</span> <span class="name">${name}</span><span class="ext ${l.challenge ? 'ctf' : ''}">${l.challenge ? '.ctf' : l.reviewOf ? '.quiz' : '.sh'}</span>${isCur ? ' <span class="here">&lt;- you are here</span>' : ''}</button></div>`);
        });
      });
      return tree.join('');
    };
    const part1 = UNITS.filter((u) => u.part !== 2);
    const part2 = UNITS.filter((u) => u.part === 2);
    const p2open = part2Unlocked();
    const p1left = FLAT.filter((f) => f.unit.part !== 2 && !S.done[f.lesson.id]).length;

    app.innerHTML = statusBar() + `<main class="wrap session">
      <section class="block">
        <div class="ps1">${ps1()}cat /etc/motd</div>
        <pre class="banner" aria-label="ShellPath">${esc(figlet('ShellPath'))}</pre>
        <p class="tagline">learn linux one command at a time. <b>${doneCount()}/${FLAT.length}</b> lessons pwned.</p>
      </section>
      <section class="block">
        <div class="ps1">${ps1()}./status</div>
        <dl class="kv">
          <dt>daily_goal</dt><dd><span class="bar-ascii" style="--u:var(--bright)">${asciiBar(Math.min(S.dailyXp, DAILY_GOAL), DAILY_GOAL, 20)}</span> ${S.dailyXp}/${DAILY_GOAL} xp${S.dailyXp >= DAILY_GOAL ? ' <span class="ok">done</span>' : ''}</dd>
          <dt>streak</dt><dd>${S.streak} day${S.streak === 1 ? '' : 's'} &nbsp;${week} <span class="dim">(${weekLbl})</span></dd>
          <dt>hp</dt><dd>${hpHTML()} ${S.hearts < MAX_HEARTS ? `<span class="dim">+1 in ${nextHeartIn()}</span>` : '<span class="dim">full</span>'}</dd>
          <dt>rank</dt><dd><span class="warnc">${rankOf(S.xp)}</span> ${nr ? `<span class="dim">${nr[0] - S.xp} xp to ${nr[1]}</span>` : '<span class="ok">max rank. nothing left to hack.</span>'}</dd>
        </dl>
      </section>
      <section class="block">
        <div class="ps1">${ps1()}tree ~/course/part1_linux_basics</div>
        <p class="legend">[x] done  [&gt;] next  [ ] open  [#] locked   .ctf = challenge  .quiz = unit review</p>
        <nav class="tree" aria-label="Part 1: Linux basics">${treeHTML(part1, '~/course/part1_linux_basics')}</nav>
      </section>
      <section class="block part2 ${p2open ? '' : 'sealed'}">
        <div class="ps1">${ps1()}tree ~/course/part2_bash_scripting</div>
        ${p2open ? '<p class="legend ok">part 2 unlocked. write your own scripts.</p>'
          : `<pre class="out"><span class="err">tree: part2_bash_scripting: Permission denied</span>\n<span class="dim"># finish part 1 to unlock bash scripting (${p1left} lesson${p1left === 1 ? '' : 's'} to go)</span></pre>`}
        <nav class="tree" aria-label="Part 2: Bash scripting">${treeHTML(part2, '~/course/part2_bash_scripting')}</nav>
      </section>
      <section class="block" id="home-log">${homeLog.join('')}</section>
      <section class="block">
        <label class="cmdline"><span class="ps1">${ps1()}</span><span class="line-input" id="home-input" role="textbox" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" inputmode="text" enterkeyhint="go" tabindex="0" aria-label="Type a command, for example start or help" data-placeholder="start"></span></label>
        <div class="menu">
          <button class="key-btn" data-cmd="start"><span class="kb">⏎</span>${cur ? 'start next lesson' : 'all done!'}</button>
          <button class="key-btn" data-cmd="practice" ${practicePool().length >= 3 ? '' : 'disabled'}><span class="kb">p</span>practice</button>
          <button class="key-btn" data-cmd="help"><span class="kb">?</span>help</button>
          <button class="key-btn danger" data-cmd="reset"><span class="kb">r</span>reset</button>
        </div>
      </section>
    </main>`;

    app.querySelectorAll('[data-lesson]').forEach((b) => b.addEventListener('click', () => {
      if (isUnlocked(b.dataset.lesson)) startLesson(b.dataset.lesson);
      else homeSay(`<span class="err">bash: ./${esc(fileName(FLAT.find((f) => f.lesson.id === b.dataset.lesson).lesson))}: Permission denied</span> <span class="dim">(finish the lessons before it first)</span>`, `./${fileName(FLAT.find((f) => f.lesson.id === b.dataset.lesson).lesson)}`);
    }));
    app.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => homeCommand(b.dataset.cmd)));
    const inp = lineInput(document.getElementById('home-input'));
    app.querySelector('.cmdline').addEventListener('click', (e) => { if (e.target !== inp) inp.focus(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const v = inp.value; inp.value = ''; homeCommand(v.trim() || 'start'); }
    });
    // Bring "you are here" into view (a brand-new player sees the welcome screen first).
    const c = app.querySelector('.row.current');
    if (c && doneCount() > 0) c.scrollIntoView({ block: 'center' });
  }

  function homeSay(html, cmd) {
    homeLog.push(`<div class="ps1">${ps1()}${esc(cmd)}</div><pre class="out">${html}</pre>`);
    homeLog = homeLog.slice(-6);
    const log = document.getElementById('home-log');
    if (log) { log.innerHTML = homeLog.join(''); }
    const inp = document.getElementById('home-input');
    if (inp) { inp.scrollIntoView({ block: 'nearest' }); autoFocus(inp); }
  }

  function homeCommand(raw) {
    const [cmd, ...args] = raw.trim().split(/\s+/);
    const lc = (cmd || '').toLowerCase();
    if (pendingReset) {
      pendingReset = false;
      if (lc === 'yes' || lc === 'y') { S = fresh(); save(); homeLog = []; homeLog.push(`<pre class="out"><span class="warnc">progress wiped. fresh start.</span></pre>`); return renderHome(); }
      return homeSay('reset canceled.', raw);
    }
    if (lc === 'start' || lc === 'next' || lc === 'continue') {
      const c = currentId();
      if (!c) return homeSay('<span class="ok">every lesson pwned. replay any lesson from the tree, or practice.</span>', raw);
      return startLesson(c);
    }
    if (lc === 'practice' || lc === 'p') {
      if (practicePool().length < 3) return homeSay('practice: finish a couple of lessons first.', raw);
      return startPractice();
    }
    if (lc === 'play' || /^\.\//.test(cmd) || /^\d+\.\d+$/.test(cmd)) {
      const key = lc === 'play' ? args[0] || '' : cmd;
      const f = FLAT.find((x) => x.num === key || './' + fileName(x.lesson) === key || fileName(x.lesson) === key || slug(x.lesson.title) === key);
      if (!f) return homeSay(`<span class="err">play: no lesson called '${esc(key)}'</span>. try a number like 1.2`, raw);
      if (!isUnlocked(f.lesson.id)) return homeSay(`<span class="err">bash: ./${esc(fileName(f.lesson))}: Permission denied</span> <span class="dim">(locked)</span>`, raw);
      return startLesson(f.lesson.id);
    }
    if (lc === 'help' || lc === '?' || lc === 'man') {
      return homeSay([
        'commands:',
        '  start       play the next lesson (or just press Enter)',
        '  play 2.1    play lesson 2.1 (or click it in the tree)',
        '  practice    review old questions and earn back 1 hp',
        '',
        'lessons mix in REVIEW questions from earlier lessons.',
        'ones you got wrong come back more often until you nail them.',
        '  status      show your stats',
        '  reset       wipe all progress',
        '',
        'xp: lesson 10, flawless +5, challenge 20. daily goal 30.',
        'hp: wrong answers cost 1. refills every 30 min.',
        'ranks: ' + RANKS.map((r) => `${r[1]}(${r[0]})`).join(' > '),
      ].map(esc).join('\n'), raw);
    }
    if (lc === 'status' || lc === 'stats') return homeSay(esc(`xp ${S.xp} | streak ${S.streak}d | hp ${S.hearts}/${MAX_HEARTS} | rank ${rankOf(S.xp)} | ${doneCount()}/${FLAT.length} lessons`), raw);
    if (lc === 'reset' || lc === 'r') { pendingReset = true; return homeSay('<span class="warnc">this wipes your xp, streak and lessons. type yes to confirm:</span>', raw); }
    if (lc === 'clear') { homeLog = []; return renderHome(); }
    if (lc === 'whoami') return homeSay(rankOf(S.xp) === 'r00t' ? 'root (you earned it)' : 'learner', raw);
    if (lc === 'sudo') return homeSay('<span class="err">learner is not in the sudoers file. This incident will be reported.</span>', raw);
    if (lc === 'ls') return homeSay(UNITS.map((u) => `<span class="t-dir">${unitDir(u)}_${slug(u.title)}</span>`).join('  '), raw);
    if (lc === 'exit' || lc === 'logout') return homeSay('there is no escape. (you can just close the tab.)', raw);
    if (lc === 'hack' || lc === 'hackertyper') return homeSay('<span class="ok">ACCESS GRANTED</span> ... just kidding. real hackers start with lesson 1.1', raw);
    return homeSay(`<span class="err">${esc(cmd)}: command not found</span>. type help`, raw);
  }

  /* ---------- Terminal widget ---------- */
  class Term {
    constructor(sh, onRun) {
      this.sh = sh; this.onRun = onRun; this.hIdx = null; this.draft = '';
      this.mode = 'cmd'; // cmd | cont (waiting for the rest of a multi-line command) | input (a script is waiting at `read`)
      this.el = document.createElement('div');
      this.el.className = 'term';
      this.el.innerHTML = `<div class="term-bar"><span></span><span>bash</span></div>
        <div class="term-body"><div class="term-out"></div><label class="term-line"><span class="term-prompt"></span><span class="line-input" id="term-input" role="textbox" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" inputmode="text" enterkeyhint="go" tabindex="0" aria-label="Terminal command"></span></label></div>`;
      this.out = this.el.querySelector('.term-out');
      this.body = this.el.querySelector('.term-body');
      this.input = lineInput(this.el.querySelector('.line-input'));
      this.title = this.el.querySelector('.term-bar span');
      this.promptEl = this.el.querySelector('.term-prompt');
      this.body.addEventListener('click', (e) => { if (e.target !== this.input && window.getSelection().isCollapsed) this.input.focus(); });
      this.input.addEventListener('keydown', (e) => this.key(e));
      this.print('<span class="t-dim">ShellPath Linux 6.8.0 tty1. Type  help  to list every command.</span>');
      this.update();
    }
    promptHTML() { return `<span class="p-user">${this.sh.user}@${this.sh.host}</span>:<span class="p-path">${esc(this.sh.tildePath(this.sh.cwd))}</span>$ `; }
    update() {
      this.promptEl.innerHTML = this.mode === 'cont' ? '&gt; ' : this.mode === 'input' ? esc(this.readPrompt || '') : this.promptHTML();
      this.title.textContent = `${this.sh.user}@${this.sh.host}: ${this.sh.tildePath(this.sh.cwd)}`;
    }
    print(html) { const d = document.createElement('div'); d.innerHTML = html; this.out.appendChild(d); return d; }
    scroll() { this.body.scrollTop = this.body.scrollHeight; }
    // Keep the line being typed on visible on the page, not just inside the terminal box.
    reveal() { const line = this.el.querySelector('.term-line'); if (line && line.scrollIntoView && this.el.isConnected) line.scrollIntoView({ block: 'nearest' }); }
    exec(line) {
      if (this.mode === 'input') { this.pending.inputs.push(line); this.runPending(); return; }
      this.print((this.mode === 'cont' ? '&gt; ' : this.promptHTML()) + esc(line));
      const src = this.mode === 'cont' ? this.contBuf + '\n' + line : line;
      this.pending = { line: src, inputs: [], seed: null, start: this.out.childNodes.length };
      this.runPending();
    }
    runPending() {
      const p = this.pending;
      while (this.out.childNodes.length > p.start) this.out.lastChild.remove();
      const r = this.sh.run(p.line, { interactive: true, inputs: p.inputs, seed: p.seed, replay: p.inputs.length > 0 });
      p.seed = r.seed;
      if (r.incomplete) { this.mode = 'cont'; this.contBuf = p.line; this.update(); this.scroll(); return; }
      this.mode = 'cmd';
      if (r.clear) { this.out.innerHTML = ''; p.start = 0; }
      for (const c of r.chunks) this.print(c.k === 'err' ? `<span class="t-err">${esc(stripMarks(c.t))}</span>` : termHTML(c.t));
      if (r.needInput) { this.mode = 'input'; this.readPrompt = r.prompt || ''; this.update(); this.scroll(); this.reveal(); return; }
      this.update(); this.scroll(); this.reveal();
      if (r.editor) { this.openEditor(r.editor, p.line, r.cmds); return; }
      const out = r.chunks.filter((c) => c.k === 'out').map((c) => stripMarks(c.t)).join('\n');
      if (p.line.trim()) this.onRun({ line: p.line, cmds: r.cmds, code: r.code, out, sh: this.sh });
    }
    cancel() {
      const shown = this.mode === 'input' ? esc(this.readPrompt || '') : this.mode === 'cont' ? '&gt; ' : this.promptHTML();
      this.print(shown + esc(this.input.value) + '^C');
      this.input.value = ''; this.mode = 'cmd'; this.update(); this.scroll();
    }
    key(e) {
      const h = this.sh.history;
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); const v = this.input.value; this.input.value = ''; this.hIdx = null; this.exec(v); }
      else if (e.key === 'ArrowUp' && this.mode === 'cmd') {
        e.preventDefault(); if (!h.length) return;
        if (this.hIdx === null) { this.draft = this.input.value; this.hIdx = h.length; }
        this.hIdx = Math.max(0, this.hIdx - 1); this.input.value = h[this.hIdx];
      } else if (e.key === 'ArrowDown' && this.mode === 'cmd') {
        e.preventDefault(); if (this.hIdx === null) return;
        this.hIdx++;
        if (this.hIdx >= h.length) { this.hIdx = null; this.input.value = this.draft; } else this.input.value = h[this.hIdx];
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const c = this.sh.complete(this.input.value);
        if (c.options.length) { this.print(this.promptHTML() + esc(this.input.value)); this.print(esc(c.options.join('  '))); this.scroll(); }
        this.input.value = c.line;
      } else if (e.key === 'l' && e.ctrlKey) { e.preventDefault(); this.out.innerHTML = ''; }
      else if ((e.key === 'c' && e.ctrlKey && window.getSelection().isCollapsed) || (e.key === 'd' && e.ctrlKey && this.mode !== 'cmd')) { e.preventDefault(); this.cancel(); }
    }
    focus() { if (!isTouch()) setTimeout(() => (this.editor ? this.editor.text : this.input).focus({ preventScroll: true }), 30); }

    /* ----- nano ----- */
    openEditor(ed, line, cmds) {
      const sh = this.sh;
      const node = sh.fs.get(ed.path);
      const original = node ? node.content : '';
      const wrap = document.createElement('div');
      wrap.className = 'nano';
      wrap.innerHTML = `<div class="nano-top"><span>GNU nano 7.2</span><span class="nano-name"></span><span class="nano-mod"></span></div>
        <textarea class="nano-text" id="nano-text" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" aria-label="Editing file"></textarea>
        <div class="nano-status" role="status"></div>
        <div class="nano-keys">
          <button type="button" data-k="save"><b>^O</b> Write Out</button>
          <button type="button" data-k="exit"><b>^X</b> Exit</button>
          <button type="button" data-k="cut"><b>^K</b> Cut</button>
          <button type="button" data-k="paste"><b>^U</b> Paste</button>
          <button type="button" data-k="help"><b>^G</b> Help</button>
        </div>`;
      const text = wrap.querySelector('textarea');
      const status = wrap.querySelector('.nano-status');
      const mod = wrap.querySelector('.nano-mod');
      wrap.querySelector('.nano-name').textContent = ed.name;
      text.value = original.replace(/\n$/, '');
      let saved = original.replace(/\n$/, ''); let clip = ''; let didSave = false; let asking = false;
      const setStatus = (html) => { status.innerHTML = html; };
      setStatus(node ? `[ Read ${original ? original.replace(/\n$/, '').split('\n').length : 0} lines ]` : '[ New File ]');
      const modified = () => text.value !== saved;
      const refresh = () => { mod.textContent = modified() ? 'Modified' : ''; };
      const save = () => {
        const content = text.value === '' ? '' : text.value.replace(/\n*$/, '') + '\n';
        const e = sh.writeFile(ed.path, content, false);
        if (e) { setStatus(`<span class="t-err">[ Error writing ${esc(ed.name)}: Permission denied ]</span>`); return false; }
        saved = text.value; didSave = true; refresh();
        setStatus(`[ Wrote ${content ? content.split('\n').length - 1 : 0} lines ]`);
        return true;
      };
      const close = () => {
        wrap.remove(); this.body.hidden = false; this.editor = null; this.input.disabled = false;
        this.update(); this.scroll(); autoFocus(this.input);
        this.onRun({ line, cmds, code: 0, out: '', sh, editorSaved: didSave });
      };
      const askExit = () => {
        if (!modified()) return close();
        asking = true;
        setStatus('Save modified buffer? <button type="button" data-a="y"><b>Y</b> Yes</button> <button type="button" data-a="n"><b>N</b> No</button> <button type="button" data-a="c"><b>^C</b> Cancel</button>');
        status.querySelectorAll('button').forEach((b) => { b.onclick = () => answer(b.dataset.a); });
      };
      const answer = (a) => {
        asking = false;
        if (a === 'y') { if (save()) close(); }
        else if (a === 'n') close();
        else { setStatus(''); autoFocus(text); }
      };
      const cutLine = () => {
        const v = text.value; const pos = text.selectionStart;
        const start = v.lastIndexOf('\n', pos - 1) + 1; let end = v.indexOf('\n', pos); end = end < 0 ? v.length : end + 1;
        clip = v.slice(start, end); text.value = v.slice(0, start) + v.slice(end);
        text.selectionStart = text.selectionEnd = start; refresh();
      };
      const paste = () => { if (!clip) return; text.setRangeText(clip, text.selectionStart, text.selectionEnd, 'end'); refresh(); };
      const help = () => setStatus('Type your script. <b>^O</b> saves it, <b>^X</b> exits (it asks to save if you forgot). <b>^K</b> cuts a line, <b>^U</b> pastes it.');
      const act = { save, exit: askExit, cut: cutLine, paste, help };
      wrap.querySelectorAll('.nano-keys button').forEach((b) => { b.onclick = () => { act[b.dataset.k](); autoFocus(text); }; });
      text.addEventListener('input', () => { refresh(); if (!asking && /New File|Read \d/.test(status.textContent)) setStatus(''); });
      text.addEventListener('keydown', (e) => {
        if (asking) {
          const k = e.key.toLowerCase();
          if (k === 'y' || k === 'n' || (e.ctrlKey && k === 'c') || k === 'escape') { e.preventDefault(); answer(k === 'y' ? 'y' : k === 'n' ? 'n' : 'c'); }
          else e.preventDefault();
          return;
        }
        if (e.key === 'Tab') { e.preventDefault(); text.setRangeText('    ', text.selectionStart, text.selectionEnd, 'end'); refresh(); return; }
        if (!e.ctrlKey || e.altKey || e.metaKey) return;
        const k = e.key.toLowerCase();
        const map = { o: 'save', s: 'save', x: 'exit', k: 'cut', u: 'paste', g: 'help' };
        if (map[k]) { e.preventDefault(); e.stopPropagation(); act[map[k]](); }
      });
      this.body.hidden = true;
      this.input.disabled = true;
      this.el.appendChild(wrap);
      this.editor = { text };
      autoFocus(text);
    }
  }

  /* ---------- Lesson engine ---------- */
  let L = null;

  function startLesson(id) {
    const f = FLAT.find((x) => x.lesson.id === id);
    tick();
    if (S.hearts <= 0 && !f.lesson.challenge) return renderNoHearts();
    const steps = f.lesson.challenge ? [{ type: 'challenge' }] : f.lesson.reviewOf ? unitReview(f) : mixInReview(lessonVersion(f.lesson, chooseVersion(f.lesson.id)), FLAT.indexOf(f));
    L = { unit: f.unit, lesson: f.lesson, num: f.num, queue: steps, pos: 0, answered: 0, mistakes: 0, startedAt: Date.now(), practice: false, rankBefore: rankOf(S.xp), reviewTotal: 0, reviewOk: 0 };
    L.shell = new Shell(f.lesson.world(), HOME);
    L.term = new Term(L.shell, onCommand);
    renderStep();
  }

  // Review questions go in as a warm-up at the start and then between topics (just before a
  // "new idea" step), so they never split a lesson's explanation from its exercise.
  function mixInReview(steps, fi) {
    const pool = REVIEW.filter((r) => r.fi < fi && S.done[FLAT[r.fi].lesson.id]);
    const part2 = FLAT[fi] && FLAT[fi].unit.part === 2;
    const want = (steps.length >= 9 ? 3 : steps.length >= 6 ? 2 : 1) + (part2 ? 1 : 0);
    const picks = pickReview(pool, want, fi);
    if (!picks.length) return steps;
    const slots = [];
    steps.forEach((s, i) => { if (i >= 2 && s.type === 'learn') slots.push(i); });
    slots.push(steps.length);
    const rest = picks.slice(1);
    // spread the remaining reviews over the second half of the lesson
    const late = slots.filter((i) => i >= steps.length / 2);
    const chosen = rest.map((_, k) => (late.length ? late[Math.floor((k * late.length) / rest.length)] : steps.length));
    for (let k = rest.length - 1; k >= 0; k--) steps.splice(chosen[k], 0, rest[k]);
    steps.unshift(picks[0]);
    return steps;
  }

  // First play uses the original version (it matches the lesson's examples). Replays go through
  // every other version, in random order, before any repeats; a new round never starts with the
  // version just played.
  function chooseVersion(id) {
    S.versionHist = S.versionHist || {};
    let round = S.versionHist[id] || (S.done[id] ? [0] : []);
    let v = 0;
    if (round.length) {
      const last = round[round.length - 1];
      if (round.length >= VERSIONS) round = [];
      const options = [];
      for (let i = 0; i < VERSIONS; i++) if (!round.includes(i) && i !== last) options.push(i);
      v = options[Math.floor(Math.random() * options.length)];
    }
    S.versionHist[id] = round.concat(v);
    save();
    return v;
  }

  // A Unit review: mostly questions from this unit's lessons, plus a couple from earlier units.
  function unitReview(f) {
    const fi = FLAT.indexOf(f);
    const done = (r) => r.fi < fi && S.done[FLAT[r.fi].lesson.id];
    const unit = REVIEW.filter((r) => done(r) && FLAT[r.fi].unit === f.unit);
    const earlier = REVIEW.filter((r) => done(r) && FLAT[r.fi].unit !== f.unit && FLAT[r.fi].unit.part === f.unit.part);
    const picks = pickReview(unit, 6, fi);
    picks.push(...pickReview(earlier, 8 - picks.length, fi));
    if (picks.length < 4) picks.push(...pickReview(REVIEW.filter(done), 6 - picks.length, fi));
    return shuffle(picks);
  }

  function practicePool() {
    const done = new Set(FLAT.map((f, i) => (S.done[f.lesson.id] ? i : -1)));
    return REVIEW.filter((r) => done.has(r.fi));
  }

  function startPractice() {
    const pool = pickReview(practicePool(), 6);
    L = { unit: { color: 'u4' }, lesson: { id: 'practice', title: 'practice' }, num: '', queue: pool, pos: 0, answered: 0, mistakes: 0, startedAt: Date.now(), practice: true, rankBefore: rankOf(S.xp), reviewTotal: 0, reviewOk: 0 };
    renderStep();
  }

  function kindLabel(s, def) {
    if (!s.review) return `<span class="kind">${def}</span>`;
    const f = s.from;
    return `<div class="kind-row"><span class="kind review">REVIEW</span><span class="dim">from ${f.num} ${esc(fileName(f.lesson))}${missed(s._id) ? ' · <span class="warnc">you missed this before</span>' : ''}</span></div>`;
  }
  // Track first attempts at review questions and remember misses for spaced repetition.
  function recordAnswer(s, ok) {
    if (s.review && !s._tried) { s._tried = true; L.reviewTotal++; if (ok) L.reviewOk++; }
    bumpMissed(s._id, ok ? -1 : 1);
  }

  function renderStep() {
    const step = L.queue[L.pos];
    L.step = step; L.state = 'idle'; L.sel = null; L.hintLevel = 0; L.goalDone = new Set(); L.usedAnswer = false; L.keys = null; L.typo = null; L.nudge = null; L.slips = 0; L.noArgs = null; L.broke = null; L.failed = null; L.why = null;
    const title = L.practice ? '~/practice/review.sh' : `~/course/${unitDir(L.unit)}/${fileName(L.lesson)}`;
    app.innerHTML = `<div class="lesson" style="--u:var(--${L.unit.color})">
      <div class="lesson-top"><div class="wrap lesson-top-in">
        <button class="key-btn" id="quit" aria-label="Quit lesson"><span class="kb">esc</span>quit</button>
        <button class="key-btn" id="look-back" aria-label="Look back at earlier steps" ${L.pos > 0 ? '' : 'disabled'}><span class="kb">&lsaquo;</span>back</button>
        <span class="title">${esc(title)}</span>
        <span class="bar-ascii" role="progressbar" aria-valuemin="0" aria-valuemax="${L.queue.length}" aria-valuenow="${L.pos}">${asciiBar(L.pos, L.queue.length, 16)} ${L.pos}/${L.queue.length}</span>
        ${L.practice || L.lesson.challenge ? '' : `<span id="lesson-hp">hp:${hpHTML()}</span>`}
      </div></div>
      <div class="stage"><div class="wrap stage-in" id="stage"></div></div>
      <div class="checkbar" id="bar"><div class="wrap checkbar-in" id="bar-in"></div></div></div>`;
    document.getElementById('quit').onclick = () => { if (L.viewing !== undefined && L.viewing !== null) returnLive(); confirmQuit(); };
    document.getElementById('look-back').onclick = () => lookBack(-1);
    L.viewing = null;
    const st = document.getElementById('stage');
    ({ learn: drawLearn, quiz: drawQuiz, fill: drawFill, task: drawTask, challenge: drawChallenge })[step.type](st, step);
  }

  function confirmQuit() {
    if (!L) return;
    if (L.pos === 0 && L.answered === 0) return renderHome();
    L.state = 'quitting';
    const st = document.getElementById('stage');
    st.innerHTML = `<span class="kind">SIGINT</span><h1>quit this lesson? [y/N]</h1><p>progress in this lesson will be lost.</p>
      <div class="actions"><button class="btn" id="stay">n: keep going</button><button class="btn bad" id="leave">y: quit</button></div>`;
    document.getElementById('bar').hidden = true;
    const stay = () => { document.getElementById('bar').hidden = false; renderStep(); };
    document.getElementById('stay').onclick = stay;
    document.getElementById('leave').onclick = renderHome;
    L.keys = (e) => { if (e.key === 'y') renderHome(); if (e.key === 'n' || e.key === 'Escape') stay(); };
    autoFocus(document.getElementById('stay'));
  }

  function setBar(head, kind, msg, btn) {
    const b = document.getElementById('bar');
    b.className = 'checkbar' + (kind === 'ok' ? ' okbar' : kind === 'bad' ? ' badbar' : '');
    const headHTML = kind === 'ok' ? `<span class="ok">[  OK  ]</span> <span class="ok">${head}</span>`
      : kind === 'bad' ? `<span class="err">[FAILED]</span> <span class="err">${head}</span>`
      : head ? `<span class="dim">${head}</span>` : '';
    document.getElementById('bar-in').innerHTML = `<div class="verdict" role="status">${headHTML ? `<div class="head">${headHTML}</div>` : ''}${msg ? `<p>${msg}</p>` : ''}</div>
      <button class="btn ${kind === 'bad' ? 'bad' : ''}" id="primary" ${btn.enabled ? '' : 'disabled'}>${btn.label} <span class="enter">⏎</span></button>`;
    document.getElementById('primary').onclick = btn.fn;
  }
  // After an answer is checked: keyboards jump to Continue; on phones, just put the keyboard
  // away so the verdict and the Continue button are visible.
  const focusPrimary = () => {
    if (isTouch()) { const a = document.activeElement; if (a && (a.isContentEditable || a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) a.blur(); return; }
    autoFocus(document.getElementById('primary'));
  };
  const PRAISE = ['nice.', 'correct.', 'clean.', 'nailed it.', 'exit code 0.', 'l33t.', 'flawless.'];
  const praise = () => PRAISE[Math.floor(Math.random() * PRAISE.length)];

  function next() {
    L.pos++;
    if (L.pos >= L.queue.length) return finish();
    renderStep();
  }

  function wrong(step) {
    L.mistakes++;
    if (!L.practice && !L.lesson.challenge) loseHeart();
    L.queue.push(step); // try it again at the end
    const h = document.getElementById('lesson-hp'); if (h) h.innerHTML = 'hp:' + hpHTML();
  }
  function afterWrongContinue() {
    if (!L.practice && S.hearts <= 0) return renderNoHearts();
    next();
  }

  /* learn */
  const learnHTML = (s) => `<span class="kind">NEW IDEA</span><h1>${s.title}</h1><div class="prose">${s.body}</div>
      ${s.example ? `<div class="boxed"><span class="label">example</span><pre class="example">${esc(s.example)}</pre></div>` : ''}
      ${s.explainParts ? `<dl class="parts">${s.explainParts.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : ''}`;

  /* ----- Looking back at earlier steps (read only) -----
     The live step's page is set aside untouched (terminal, typed text, hints) and put back on return. */
  function lookBack(dir) {
    const stage = document.getElementById('stage'); const barIn = document.getElementById('bar-in'); const bar = document.getElementById('bar');
    if (L.viewing === null || L.viewing === undefined) {
      if (L.pos === 0) return;
      L.saved = { stage: [...stage.childNodes], bar: [...barIn.childNodes], barClass: bar.className, scroll: stage.parentElement.parentElement.scrollTop };
      L.viewing = L.pos;
    }
    const i = L.viewing + dir;
    if (i >= L.pos) return returnLive();
    if (i < 0) return;
    L.viewing = i;
    const s = L.queue[i];
    stage.replaceChildren(); barIn.replaceChildren();
    stage.innerHTML = `<p class="note"># looking back: step ${i + 1} of ${L.queue.length}. nothing here changes your progress.</p>` + pastStepHTML(s);
    stage.querySelectorAll('.t-dir').forEach((x) => { x.className = 't-dir-demo'; });
    bar.className = 'checkbar';
    barIn.innerHTML = `<div class="verdict hide-sm"><div class="head"><span class="dim">read only</span></div></div>
      <div class="actions">
        <button class="key-btn" id="lb-older" ${i > 0 ? '' : 'disabled'}><span class="kb">&lsaquo;</span>older</button>
        <button class="key-btn" id="lb-newer"><span class="kb">&rsaquo;</span>newer</button>
        <button class="btn" id="lb-return">return <span class="enter">⏎</span></button>
      </div>`;
    document.getElementById('lb-older').onclick = () => lookBack(-1);
    document.getElementById('lb-newer').onclick = () => lookBack(1);
    document.getElementById('lb-return').onclick = returnLive;
    document.getElementById('look-back').disabled = i === 0;
    stage.parentElement.parentElement.scrollTop = 0;
  }
  function returnLive() {
    if (L.viewing === null || L.viewing === undefined) return;
    const stage = document.getElementById('stage'); const barIn = document.getElementById('bar-in');
    stage.replaceChildren(...L.saved.stage); barIn.replaceChildren(...L.saved.bar);
    document.getElementById('bar').className = L.saved.barClass;
    document.getElementById('look-back').disabled = L.pos === 0;
    stage.parentElement.parentElement.scrollTop = L.saved.scroll;
    L.viewing = null; L.saved = null;
    if (L.step && (L.step.type === 'task' || L.step.type === 'challenge') && L.term) { L.term.scroll(); L.term.focus(); }
  }
  // How an earlier step looked, with its answer filled in.
  function pastStepHTML(s) {
    const tag = (t) => s.review ? `<div class="kind-row"><span class="kind review">REVIEW</span></div>` : `<span class="kind">${t}</span>`;
    switch (s.type) {
      case 'learn': return learnHTML(s);
      case 'quiz': return `${tag('QUIZ')}<h1>${s.q}</h1><div class="choices">${s.choices.map((c, k) => `<div class="choice ${k === s.answer ? 'right' : ''}"><span class="key">${k === s.answer ? '[x]' : '[ ]'}</span><span>${esc(c)}</span></div>`).join('')}</div>${s.explain ? `<p class="note">${s.explain}</p>` : ''}`;
      case 'fill': return `${tag('TYPE THE COMMAND')}<h1>${s.q}</h1><div class="hint"><span class="lbl">answer:</span> <code>${esc(s.answers[0])}</code></div>`;
      case 'task': return `${tag('YOUR TURN')}<h1>${s.goal}</h1><div class="hint"><span class="lbl">one way to do it:</span> <code>${esc(s.answer)}</code>${s.script ? `<pre class="example">${esc(s.script)}</pre>` : ''}</div>`;
    }
    return '';
  }

  function drawLearn(st, s) {
    st.innerHTML = learnHTML(s);
    st.querySelectorAll('.t-dir').forEach((x) => { x.className = 't-dir-demo'; });
    setBar('read, then continue', '', '', { label: 'continue', enabled: true, fn: next });
    focusPrimary();
  }

  /* quiz */
  function drawQuiz(st, s) {
    const order = s._order || (s._order = shuffle(s.choices.map((_, i) => i)));
    st.innerHTML = `${kindLabel(s, 'QUIZ')}<h1>${s.q}</h1>
      <div class="choices" role="radiogroup">${order.map((ci, k) => `<button class="choice" role="radio" aria-checked="false" data-i="${ci}"><span class="key">[${k + 1}]</span><span>${esc(s.choices[ci])}</span></button>`).join('')}</div>`;
    const btns = [...st.querySelectorAll('.choice')];
    const check = () => {
      if (L.sel === null) return;
      L.answered++; L.state = 'checked';
      btns.forEach((b) => { b.disabled = true; });
      const ok = L.sel === s.answer;
      recordAnswer(s, ok);
      btns.find((b) => +b.dataset.i === s.answer).classList.add('right');
      if (!ok) { btns.find((b) => +b.dataset.i === L.sel).classList.add('wrong'); wrong(s); }
      setBar(ok ? (s.review ? 'still in memory.' : praise()) : (L.practice ? 'not quite.' : 'not quite. -1 hp'), ok ? 'ok' : 'bad',
        ok ? (s.explain || '') : `answer: <b>${esc(s.choices[s.answer])}</b>${s.explain ? '. ' + s.explain : ''}`,
        { label: 'continue', enabled: true, fn: ok ? next : afterWrongContinue });
      focusPrimary();
    };
    const pick = (b) => {
      if (L.state === 'checked') return;
      btns.forEach((x) => { x.classList.remove('sel'); x.setAttribute('aria-checked', 'false'); });
      b.classList.add('sel'); b.setAttribute('aria-checked', 'true'); L.sel = +b.dataset.i;
      setBar('press enter to check', '', '', { label: 'check', enabled: true, fn: check });
    };
    btns.forEach((b) => b.addEventListener('click', () => pick(b)));
    L.keys = (e) => { const n = parseInt(e.key, 10); if (n >= 1 && n <= btns.length && L.state !== 'checked') pick(btns[n - 1]); };
    setBar(`pick 1-${btns.length}`, '', '', { label: 'check', enabled: false, fn: check });
  }

  /* fill */
  // Explain a wrong typed answer: what kind of mistake it is, and what it would really do.
  function diagnose(input, s, graded) {
    const first = input.trim().split(/\s+/)[0];
    const want = s.answers[0].split(' ')[0];
    const known = COMMANDS.includes(first) || KEYWORDS.includes(first) || /^[A-Za-z_]\w*=/.test(first) || /^[A-Za-z_][\w-]*\(\)/.test(first) || first.startsWith('#!');
    let msg;
    if (!known) msg = `<code>${esc(first)}</code> is not a Linux command. `;
    else if (first !== want) msg = `<code>${esc(first)}</code> is a real command, but not the one for this job. `;
    else msg = 'right command, but it does something different. ';
    const err = graded && graded.got && graded.got.err;
    if (known && err) msg += `<br>if you ran it, you would get: <code>${esc(err.split('\n')[0])}</code><br>`;
    const t = input.trim();
    const closer = /^(if|for|while)\b/.test(t) && /(^|[^;\s])\s+(fi|done)\s*$/.exec(t);
    if (closer) {
      msg += ` <code>${closer[2]}</code> needs a <code>;</code> before it (or a new line). without it, bash reads <code>${closer[2]}</code> as just another word for the command before it: <code>...; ${closer[2]}</code><br>`;
    } else if (/^if\b/.test(t) && (!/;\s*then\b|\bthen\b/.test(t) || !/\bfi\s*$/.test(t))) {
      msg += ' an <code>if</code> needs <code>then</code> before its commands and <code>fi</code> at the end: <code>if [ ... ]; then echo yes; fi</code><br>';
    } else if (/^(for|while)\b/.test(t) && (!/\bdo\b/.test(t) || !/\bdone\s*$/.test(t))) {
      msg += ' a loop needs <code>do</code> before its commands and <code>done</code> at the end.<br>';
    }
    if (/(^|\s)~/.test(input) && !s.answers.some((a) => a.includes('~'))) {
      msg += ' remember: <code>~</code> means your home directory, <code>/home/learner</code>. a path that starts with <code>/</code> starts from the very top instead.<br>';
    }
    return msg;
  }
  function drawFill(st, s) {
    st.innerHTML = `${kindLabel(s, 'TYPE THE COMMAND')}<h1>${s.q}</h1>
      <label class="fill"><span class="ps1">${ps1()}</span><span class="line-input" id="fill-input" role="textbox" spellcheck="false" autocapitalize="off" autocorrect="off" autocomplete="off" inputmode="text" enterkeyhint="go" tabindex="0" aria-label="Your command"></span></label>
      <p class="note"># answer only: this box does not run commands. anything the question names is in your current directory.</p><div id="fill-note"></div><div id="fill-hint"></div>`;
    const inp = lineInput(document.getElementById('fill-input'));
    st.querySelector('.fill').addEventListener('click', (e) => { if (e.target !== inp && !inp.disabled) inp.focus(); });
    const hintEl = document.getElementById('fill-hint');
    if (s.hint) {
      hintEl.innerHTML = '<button class="linkbtn" id="fh">show a hint</button>';
      document.getElementById('fh').onclick = () => { hintEl.innerHTML = `<div class="hint"><span class="lbl">hint:</span> ${esc(s.hint)}</div>`; autoFocus(inp); };
    }
    const LOOK = ['ls', 'pwd', 'tree', 'help', 'man', 'clear', 'whoami', 'history'];
    const check = () => {
      if (!inp.value.trim() || L.state === 'checked') return;
      // Looking around is a good instinct, but this box can't run commands. Don't grade it.
      const first = inp.value.trim().split(/\s+/)[0];
      if (LOOK.includes(first) && !s.answers.some((x) => x.split(' ')[0] === first)) {
        document.getElementById('fill-note').innerHTML = `<div class="hint"><span class="lbl">no penalty:</span> good instinct, but this box only checks your answer, it can't run <code>${esc(first)}</code>. everything you need is in the question. type the command that does the job.</div>`;
        inp.value = '';
        autoFocus(inp);
        return;
      }
      let quick;
      try { quick = gradeFill(s, inp.value, s.from ? s.from.lesson.world : L.lesson && L.lesson.world); } catch (e) { quick = { ok: false }; }
      const slip = !quick.ok && nearMiss(s.answers, inp.value);
      if (slip && L.slips < 2) {
        // Just a spelling slip: let them fix it, no heart lost.
        L.slips++;
        document.getElementById('fill-note').innerHTML = `<div class="hint"><span class="lbl">almost:</span> check the spelling of <code>${esc(slip.typed)}</code> and try again. (no penalty)</div>`;
        autoFocus(inp);
        return;
      }
      L.answered++; inp.disabled = true; L.state = 'checked';
      const worldFn = s.from ? s.from.lesson.world : L.lesson && L.lesson.world;
      let graded;
      try { graded = gradeFill(s, inp.value, worldFn); } catch (e) { graded = { ok: s.answers.some((a) => normCmd(a) === normCmd(inp.value)) }; }
      const ok = graded.ok;
      recordAnswer(s, ok);
      if (!ok) wrong(s);
      setBar(ok ? (s.review ? 'still in memory.' : praise()) : (L.practice ? 'not quite.' : 'not quite. -1 hp'), ok ? 'ok' : 'bad',
        ok ? '' : diagnose(inp.value, s, graded) + `one correct answer: <code>${esc(s.answers[0])}</code>`,
        { label: 'continue', enabled: true, fn: ok ? next : afterWrongContinue });
      focusPrimary();
    };
    inp.addEventListener('input', () => { const p = document.getElementById('primary'); if (p) p.disabled = !inp.value.trim(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(); } });
    setBar('type your answer', '', '', { label: 'check', enabled: false, fn: check });
    if (!isTouch()) setTimeout(() => inp.focus({ preventScroll: true }), 30);
  }

  /* Snapshot the files at the start of a hands-on step so a typo can be undone. */
  const cloneTree = (n) => (typeof structuredClone === 'function' ? structuredClone(n) : JSON.parse(JSON.stringify(n)));
  function takeSnapshot() {
    const sh = L.shell;
    L.snap = { root: cloneTree(sh.fs.root), cwd: sh.cwd, oldpwd: sh.oldpwd };
  }
  function resetFiles() {
    const sh = L.shell;
    sh.fs.root = cloneTree(L.snap.root); sh.cwd = L.snap.cwd; sh.oldpwd = L.snap.oldpwd;
    L.term.print('<span class="t-dim"># files and directories reset to how they were at the start of this step</span>');
    L.term.update(); L.term.scroll(); L.term.focus();
  }
  const resetBtn = '<button class="linkbtn" id="reset-files">reset files for this step</button>';

  /* task */
  function drawTask(st, s) {
    takeSnapshot(); L.nudge = null;
    st.innerHTML = `<span class="kind">YOUR TURN</span><h1>${s.goal}</h1><div id="hint-area" class="block"></div><div id="term-slot"></div>`;
    document.getElementById('term-slot').appendChild(L.term.el);
    L.term.scroll(); L.term.focus();
    drawHintArea(s);
    setBar('run the command in the terminal', '', '', { label: 'continue', enabled: false, fn: next });
  }
  function drawHintArea(s) {
    const area = document.getElementById('hint-area'); if (!area) return;
    const lvl = L.hintLevel;
    const NUDGE = {
      error: 'errors are normal. read the red text, it usually says what went wrong.',
      close: 'close! that ran, but did not finish the job. compare it with the task and check the spelling.',
      dollar: 'to <b>read</b> a variable, put a <code>$</code> in front of its name, like <code>$color</code>. without the <code>$</code>, it is just a word.',
      noargs: L.noArgs ? `your script uses <code>$1</code>, but you ran it with nothing after its name, so <code>$1</code> was empty. put a value after the name: <code>${esc(L.noArgs.run)} ${esc(s.tryArgs || 'VALUE')}</code>` : '',
    };
    const fileTip = L.nudgeChanged ? ' made a typo that changed a file? fix it with another command, or reset the files and try again.' : '';
    const typoTip = L.typo ? `<div class="hint"><span class="lbl">typo?</span> there is no <code>${esc(L.typo.typed)}</code> here. did you mean <code>${esc(L.typo.meant)}</code>? check the spelling and try again.</div>` : '';
    const brokeTip = L.broke ? `<div class="hint"><span class="lbl">heads up:</span> this step already passed, but with your latest version, <code>./${esc(L.broke.file)}${L.broke.args ? ' ' + esc(L.broke.args) : ''}</code> ${esc(L.broke.want || 'gives the wrong result')}. try running it that way to see what happens.</div>` : '';
    const f = L.failed;
    const failTip = f && !L.broke ? `<div class="hint"><span class="lbl">not yet:</span> <code>./${esc(f.file)}${f.args ? ' ' + esc(f.args) : ''}</code> ${f.needInput ? 'stopped to wait for typed input' : esc(f.want || 'gives the wrong result')}. try running it that way to see what it does.</div>` : '';
    const whyTip = L.why ? `<div class="hint"><span class="lbl">not yet:</span> ${esc(L.why)}</div>` : '';
    area.innerHTML = brokeTip + failTip + whyTip + typoTip + (L.nudge && !L.typo && !L.why && !(f && !L.broke && L.nudge !== 'noargs') ? `<div class="hint"><span class="lbl">tip:</span> ${NUDGE[L.nudge]}${['dollar', 'noargs'].includes(L.nudge) ? '' : fileTip}</div>` : '') +
      (lvl >= 1 ? `<div class="hint"><span class="lbl">hint:</span> ${esc(s.hint)}</div>` : '') +
      (lvl >= 2 ? `<div class="hint"><span class="lbl">type:</span> <code>${esc(s.answer)}</code>${s.script ? `<br><span class="lbl">then write this, save with ^O and exit with ^X:</span><pre class="example">${esc(s.script)}</pre>` : ''}</div>` : '') +
      `<div class="hint-row">${lvl < 2 ? `<button class="linkbtn" id="hint-btn">${lvl === 0 ? 'show a hint' : 'show me the answer'}</button>` : ''}${resetBtn}</div>`;
    document.getElementById('reset-files').onclick = resetFiles;
    const hb = document.getElementById('hint-btn');
    if (hb) hb.onclick = () => { L.hintLevel++; if (L.hintLevel === 2) L.usedAnswer = true; drawHintArea(s); L.term.focus(); };
  }

  const hasArgGuard = (src) => /\$\{?#\}?|-z\s+"?\$\{?1\b/.test(src);
  // A script that reads $1 was run with nothing after its name.
  function findNoArgs(ctx) {
    for (const c of ctx.cmds) {
      let file = null, run = null;
      if (c.name.includes('/') && !c.args.length) { file = c.name; run = c.name; }
      else if ((c.name === 'bash' || c.name === 'sh') && c.args.length === 1) { file = c.args[0]; run = `${c.name} ${c.args[0]}`; }
      if (!file) continue;
      const n = ctx.sh.fs.get(ctx.sh.abs(file));
      // Scripts that check for a missing argument themselves ($# or -z "$1") are doing it on purpose.
      if (n && n.type === 'file' && /\$\{?1\b/.test(n.content) && !hasArgGuard(n.content)) return { run };
      if (n && n.type === 'file' && hasArgGuard(n.content)) return { run, guarded: true };
    }
    return null;
  }

  // A name in the command that doesn't exist, but is one or two typos away from one that does.
  function findTypo(ctx) {
    const sh = ctx.sh;
    for (const c of ctx.cmds) {
      for (const a of c.args) {
        if (a.startsWith('-') || a.length < 3 || sh.fs.get(sh.abs(a))) continue;
        const [dp, base] = sh.fs.split(sh.abs(a));
        const dir = sh.fs.get(dp);
        if (!dir || dir.type !== 'dir' || base.length < 3) continue;
        const near = Object.keys(dir.children).find((n) => n !== base && typoDistance(n.toLowerCase(), base.toLowerCase()) <= (base.length >= 8 ? 2 : 1));
        if (near) return { typed: a, meant: a.slice(0, a.length - base.length) + near };
      }
    }
    return null;
  }

  function onCommand(ctx) {
    if (!L) return;
    const s = L.step;
    if (L.state === 'checked') {
      if (!s || s.type !== 'task') return;
      // Already passed, but still explain a script run without its argument...
      const na = findNoArgs(ctx);
      if (na && na.guarded) { if (L.nudge || L.broke) { L.nudge = null; L.broke = null; drawHintArea(s); } return; }
      if (na) { L.noArgs = na; L.nudge = 'noargs'; L.typo = null; drawHintArea(s); return; }
      // ...and warn if a later edit broke the script this step is about.
      if (s.script) {
        let stillOk = true;
        try { stillOk = !!s.check(ctx); } catch (e) { stillOk = false; }
        const broke = !stillOk && ctx.failed ? ctx.failed : null;
        if (JSON.stringify(broke) !== JSON.stringify(L.broke)) { L.broke = broke; drawHintArea(s); }
      }
      return;
    }
    if (s.type === 'task') {
      let ok = false;
      try { ok = !!s.check(ctx); } catch (e) { ok = false; }
      if (ok) {
        L.state = 'checked'; L.answered++;
        if (L.usedAnswer) { L.mistakes++; bumpMissed(s._id, 1); }
        setBar(praise(), 'ok', '', { label: 'continue', enabled: true, fn: next });
        focusPrimary();
      } else {
        // Explain what probably went wrong: a misspelled name, a missing $, an error, or nearly right.
        const want = (s.answer || '').split(' ')[0];
        const typo = findTypo(ctx);
        const dollar = /\$/.test(s.answer || '') && !/\$/.test(ctx.line) && ctx.cmds.some((c) => c.name === want);
        const na = findNoArgs(ctx);
        L.noArgs = na && !na.guarded ? na : null;
        L.failed = s.script && ctx.failed ? ctx.failed : null;
        let why = null;
        try { why = s.why ? s.why(ctx) : null; } catch (e) { why = null; }
        L.why = why;
        const kind = na && na.guarded ? null : L.noArgs ? 'noargs' : dollar ? 'dollar' : ctx.code !== 0 ? 'error' : ctx.cmds.some((c) => c.name === want) ? 'close' : null;
        L.nudgeChanged = ctx.cmds.some((c) => ['mv', 'cp', 'rm', 'mkdir', 'touch', 'chmod', 'sed'].includes(c.name)) || />/.test(ctx.line);
        if (kind !== L.nudge || JSON.stringify(typo) !== JSON.stringify(L.typo) || L.failed || L.why) { L.nudge = kind; L.typo = typo; drawHintArea(s); }
      }
    } else if (s.type === 'challenge') checkGoals(ctx);
  }

  /* challenge */
  function drawChallenge(st) {
    const lesson = L.lesson;
    st.innerHTML = `<span class="kind">CAPTURE THE FLAG</span><h1>${esc(lesson.title)}</h1><p class="story">${lesson.story}</p>
      <ul class="goals" id="goals"></ul><div id="term-slot"></div><div id="ch-hints" class="block"></div>`;
    document.getElementById('term-slot').appendChild(L.term.el);
    takeSnapshot();
    drawGoals(); drawChallengeHints();
    L.term.focus();
    setBar(lesson.ordered ? 'complete the goals in order' : 'complete the goals in any order', '', '', { label: 'continue', enabled: false, fn: next });
  }
  function drawGoals() {
    const g = L.lesson.goals; const firstOpen = g.findIndex((_, i) => !L.goalDone.has(i));
    document.getElementById('goals').innerHTML = g.map((x, i) => {
      const ok = L.goalDone.has(i);
      const cls = ok ? 'ok' : L.lesson.ordered ? (i === firstOpen ? 'next' : 'wait') : '';
      return `<li class="${cls}"><span class="tick">${ok ? '[x]' : cls === 'next' ? '[>]' : '[ ]'}</span><span>${x.text}</span></li>`;
    }).join('');
  }
  function drawChallengeHints() {
    const h = L.lesson.hints || []; const lvl = L.hintLevel;
    document.getElementById('ch-hints').innerHTML = h.slice(0, lvl).map((t) => `<div class="hint"><span class="lbl">hint:</span> ${esc(t)}</div>`).join('') +
      `<div class="hint-row">${lvl < h.length ? `<button class="linkbtn" id="ch-hint">${lvl ? 'another hint' : 'stuck? show a hint'}</button>` : ''}${resetBtn.replace('for this step', 'to the start')}</div>`;
    document.getElementById('reset-files').onclick = resetFiles;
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
      L.term.print('<span class="t-ok">FLAG CAPTURED. challenge complete.</span>'); L.term.scroll();
      setBar('flag captured.', 'ok', 'every goal done in a real-style shell.', { label: 'continue', enabled: true, fn: next });
      focusPrimary();
    }
  }

  /* ---------- End screens ---------- */
  function finish() {
    const secs = Math.round((Date.now() - L.startedAt) / 1000);
    const graded = Math.max(1, L.answered);
    const acc = Math.max(0, Math.round(((graded - L.mistakes) / graded) * 100));
    let xp; let replay = false;
    if (L.practice) {
      xp = 5;
      if (S.hearts < MAX_HEARTS) { S.hearts++; save(); }
    } else {
      replay = !!S.done[L.lesson.id];
      L.wasPart2Open = part2Unlocked();
      xp = L.lesson.challenge ? 20 : 10;
      if (!L.lesson.challenge && L.mistakes === 0) xp += 5;
      if (replay) xp = Math.ceil(xp / 2);
      S.done[L.lesson.id] = true;
    }
    const beforeGoal = S.dailyXp < DAILY_GOAL;
    earn(xp);
    const hitGoal = beforeGoal && S.dailyXp >= DAILY_GOAL;
    const part2Now = !L.practice && !L.wasPart2Open && part2Unlocked();
    const newRank = rankOf(S.xp); const rankUp = newRank !== L.rankBefore;
    const time = secs >= 60 ? Math.floor(secs / 60) + 'm ' + String(secs % 60).padStart(2, '0') + 's' : secs + 's';
    const what = L.practice ? 'practice session' : `lesson ${L.num} ${fileName(L.lesson)}`;
    const word = L.practice ? 'OK' : L.lesson.challenge ? 'PWNED' : 'OK';
    const rows = [
      ['xp', `+${xp}${replay ? ' (replay)' : L.mistakes === 0 && !L.lesson.challenge && !L.practice ? ' (flawless bonus)' : ''}`],
      ['accuracy', L.lesson.challenge ? 'n/a' : acc + '%'],
      ['time', time],
      ['streak', `${S.streak} day${S.streak === 1 ? '' : 's'}`],
      ['rank', newRank + (rankUp ? '  <<< RANK UP' : '')],
    ];
    if (L.reviewTotal) rows.splice(2, 0, ['review', `${L.reviewOk}/${L.reviewTotal} recalled`]);
    if (L.practice) rows.push(['hp', `${S.hearts}/${MAX_HEARTS} (+1 restored)`]);
    const table = rows.map(([k, v]) => `${k.padEnd(10, '.')} ${esc(v)}`).join('\n').replace('&lt;&lt;&lt; RANK UP', '<span class="warnc">&lt;&lt;&lt; RANK UP</span>');
    app.innerHTML = `<div class="wrap center"><div class="result">
      <div class="ps1">${ps1()}./${L.practice ? 'practice' : fileName(L.lesson)} --finish</div>
      <pre class="big" aria-label="${word}">${esc(figlet(word))}</pre>
      <pre><span class="ok">[  OK  ]</span> ${esc(what)} complete</pre>
      ${hitGoal ? '<pre><span class="ok">[  OK  ]</span> daily goal reached. see you tomorrow.</pre>' : ''}
      ${part2Now ? '<pre class="unlock"><span class="ok">[  OK  ]</span> part 1 complete. you know your way around linux.\n<span class="warnc">[ NEW  ]</span> <b>part 2: bash scripting</b> unlocked. time to write your own tools.</pre>' : ''}
      <pre>${table}</pre>
      <div class="actions"><button class="btn" id="primary">continue <span class="enter">⏎</span></button></div></div></div>`;
    L = null;
    const p = document.getElementById('primary'); p.onclick = renderHome; autoFocus(p);
  }

  function renderNoHearts() {
    const canPractice = practicePool().length >= 3;
    app.innerHTML = statusBar() + `<div class="wrap center"><div class="result">
      <div class="ps1">${ps1()}./lesson</div>
      <pre class="bigbad" aria-label="Game over">${esc(figlet('GAME OVER'))}</pre>
      <pre><span class="err">[FAILED]</span> out of hp</pre>
      <p>hearts refill one every 30 minutes. next one in about ${nextHeartIn()}.${canPractice ? ' or practice old questions to earn one right now.' : ''}</p>
      <div class="actions">${canPractice ? '<button class="btn" id="np-practice">practice for 1 hp</button>' : ''}<button class="btn bad" id="np-home">back to ~/course</button></div>
      </div></div>`;
    L = null;
    const p = document.getElementById('np-practice'); if (p) { p.onclick = startPractice; autoFocus(p); }
    document.getElementById('np-home').onclick = renderHome;
  }

  /* ---------- Global keys ---------- */
  document.addEventListener('keydown', (e) => {
    const inInput = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable;
    if (!L) {
      // home shortcuts when not typing
      const hi = document.getElementById('home-input');
      if (!hi || inInput || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'p') { e.preventDefault(); homeCommand('practice'); }
      else if (e.key === '?') { e.preventDefault(); homeCommand('help'); }
      else if (e.key === 'r') { e.preventDefault(); homeCommand('reset'); }
      else if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); homeCommand('start'); }
      else if (e.key.length === 1 && /[a-z0-9./]/i.test(e.key)) hi.focus();
      return;
    }
    if (L.viewing !== null && L.viewing !== undefined) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); lookBack(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); lookBack(1); }
      else if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); returnLive(); }
      return;
    }
    if (e.key === 'ArrowLeft' && !inInput && L.pos > 0 && L.state !== 'quitting') { e.preventDefault(); return lookBack(-1); }
    if (e.key === 'Escape' && L.state !== 'quitting' && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); return confirmQuit(); }
    if (L.keys && !inInput) L.keys(e);
    // Enter checks/continues. A clicked quiz answer keeps focus, so treat Enter there the same way
    // instead of letting it re-click the answer.
    const onChoice = e.target.classList && e.target.classList.contains('choice');
    if (e.key === 'Enter' && !inInput && (e.target.tagName !== 'BUTTON' || onChoice)) {
      const p = document.getElementById('primary');
      if (p && !p.disabled) { e.preventDefault(); p.click(); }
    }
  });

  boot();
})();
