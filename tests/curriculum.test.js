// Runs every task's model answer and a scripted solution for each challenge.
// Usage: node tests/curriculum.test.js
require('../js/shell.js');
require('../js/textproc.js');
require('../js/lessons.js');
require('../js/lessons2.js');
const { Shell, stripMarks } = globalThis.ShellPathOS;
const { UNITS, HOME } = globalThis.ShellPathCourse;

const SOLUTIONS = {
  u1c: ['whoami', 'pwd', 'ls Pictures', 'ls projects'],
  u2c: ['ls -a', 'cd .attic', 'ls boxes', 'cd boxes/box-of-letters', 'pwd', 'cd'],
  u3c: ['cat clue1.txt', 'tail -n 1 /var/log/clues.log', 'cat /tmp/.vault/code.txt', 'echo penguin'],
  u4c: ['cd Downloads', 'mkdir photos documents', 'mv *.jpg photos', 'mv *.pdf documents', 'rm *.tmp', 'ls'],
  u5c: ['grep 404 /var/log/access.log', 'grep -c 404 /var/log/access.log', 'cut -d " " -f 1 /var/log/access.log',
        'cut -d " " -f 1 /var/log/access.log | sort | uniq -c | sort -n', 'echo 203.0.113.7 > ~/suspect.txt'],
  u6c: ['cd rocket', 'cat checklist.txt', 'echo full > fuel.txt', 'chmod +x launch.sh', './launch.sh'],
};

let fails = 0, passes = 0;
const run = (sh, line, inputs) => {
  const r = sh.run(line, { inputs: inputs || [] });
  if (r.needInput) return { line, cmds: r.cmds, code: 1, out: '', err: 'waiting for input', sh };
  return { line, cmds: r.cmds, code: r.code, out: r.chunks.filter(c => c.k === 'out').map(c => stripMarks(c.t)).join('\n'), err: r.chunks.filter(c => c.k === 'err').map(c => c.t).join('\n'), sh };
};
// A solution step: a command string, { cmd, inputs } for scripts that ask questions,
// or { file, text } for typing a file in nano.
const doStep = (sh, step) => {
  if (typeof step === 'string') return run(sh, step);
  if (step.cmd) return run(sh, step.cmd, step.inputs);
  const e = sh.writeFile(step.file, step.text.endsWith('\n') ? step.text : step.text + '\n', false);
  if (e) throw new Error(e);
  return { line: 'nano ' + step.file, cmds: [{ name: 'nano', args: [step.file] }], code: 0, out: '', err: '', sh };
};
for (const u of UNITS) for (const l of u.lessons) {
  const sh = new Shell(l.world(), HOME);
  if (l.challenge) {
    const done = new Set();
    for (const step of (l.solve || SOLUTIONS[l.id])) {
      const ctx = doStep(sh, step);
      for (let i = 0; i < l.goals.length; i++) {
        if (done.has(i)) continue;
        if (l.goals[i].check(ctx)) done.add(i); else if (l.ordered) break;
      }
    }
    if (done.size === l.goals.length) passes++;
    else { fails++; console.log(`FAIL ${l.id}: goals met ${[...done]} of ${l.goals.length}`); }
    continue;
  }
  // Play every version of the lesson from a fresh machine.
  for (let v = 0; v < ShellPathCourse.VERSIONS; v++) {
    const shv = new Shell(l.world(), HOME);
    for (const s of ShellPathCourse.lessonVersion(l, v)) {
      if (s.type === 'quiz') {
        const ok = Number.isInteger(s.answer) && s.answer >= 0 && s.answer < s.choices.length && new Set(s.choices).size === s.choices.length;
        if (ok) passes++; else { fails++; console.log(`FAIL ${l.id} v${v}: bad quiz "${s.q}"`); }
      }
      if (s.type !== 'task') continue;
      let ctx;
      for (const step of (s.solve || [s.answer])) ctx = doStep(shv, step);
      if (s.check(ctx)) passes++;
      else { fails++; console.log(`FAIL ${l.id} v${v}: "${s.answer}" code=${ctx.code}\n  out: ${ctx.out}\n  err: ${ctx.err}`); }
    }
  }
}
// Every recall / fill answer must start with a command the simulated shell knows.
const { COMMANDS } = globalThis.ShellPathOS;
for (const u of UNITS) for (const l of u.lessons) for (const s0 of (l.steps || [])) for (let v = 0; v < ShellPathCourse.VERSIONS; v++) {
  const s = ShellPathCourse.lessonVersion({ steps: [s0] }, v)[0];
  const answers = s.type === 'fill' ? s.answers : s.recall && v === 0 ? s.recall.answers : [];
  for (const a of answers) {
    const words = a.split(' ');
    const first = words[0] === 'sudo' ? words[1] : words[0];
    if (COMMANDS.includes(first) || first.startsWith('./') || ShellPathOS.KEYWORDS.includes(first) || /^[A-Za-z_]\w*=/.test(first) || /^[A-Za-z_][\w-]*\(\)/.test(first) || first.startsWith('#!')) passes++;
    else { fails++; console.log(`FAIL ${l.id}: answer "${a}" starts with unknown command`); }
  }
}
// All player-facing text should be American English.
const fs = require('fs');
const BRITISH = /\b(\w+our(?:s|ed|ing)?|\w+is(?:e|ed|es|ing|ation)|\w+lled|\w+lling|maths|mum|practis\w*|whilst|amongst|centre|metre|licence|defence|offence|programme|grey|recycle bin)\b/gi;
const OK = new Set(['your', 'yours', 'four', 'hour', 'hours', 'hourly', 'our', 'ours', 'pour', 'tour', 'flour', 'exercise', 'promise', 'otherwise', 'noise', 'precise', 'rise', 'wise', 'surprise', 'advise', 'concise', 'called', 'recalled', 'filled', 'killed', 'installed', 'spelled', 'scrolled', 'controlled', 'rolled', 'pulled', 'scrolling', 'calling', 'telling', 'polling', 'killing', 'filling', 'falling', 'rolling', 'smelled', 'praise', 'exercises', 'gethours', 'spelling', 'misspelled', 'pulling']);
for (const f of ['js/lessons.js', 'js/app.js', 'js/shell.js', 'README.md']) {
  const text = fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  for (const m of text.matchAll(BRITISH)) {
    if (OK.has(m[0].toLowerCase())) continue;
    fails++; console.log(`FAIL ${f}: British spelling "${m[0]}"`);
  }
}
// Typed answers: same result counts, a different result does not.
{
  const C = globalThis.ShellPathCourse; const w = () => C.helpers.world();
  const cases = [
    [['echo hello world'], 'echo "hello world."', true],
    [['cd /var/log', 'cd /var/log/'], 'cd ~/var/log', false],
    [['cd /var/log'], 'cd ../../var/log', true],
    [['ls -la'], 'ls -al', true],
    [['mkdir -pv a/b/c'], 'mkdir -v -p a/b/c', true],
    [['tail -n 2 todo.txt'], 'tail -2 todo.txt', true],
    [['echo I love Linux'], 'echo I love Windows', false],
    [['echo I love Linux'], 'printf "I love Linux\\n"', false],
    [['rm -r old'], 'rm -rf /', false],
    [{ answers: ['[ -z "$name" ]'], usesTest: true }, 'if [ -z "$name" ]; then echo "variable is empty"; fi', true],
    [{ answers: ['[ -z "$name" ]'], usesTest: true }, '[ -z "$name" ] && echo empty', true],
    [{ answers: ['[ -z "$name" ]'], usesTest: true }, 'if [ -z "$name" ]; echo "variable is empty"', false],
    [{ answers: ['chmod +x start.sh'], runnable: 'start.sh', setup: { 'start.sh': 'echo hi\\n' } }, 'chmod 700 start.sh', true],
    [{ answers: ['chmod +x start.sh'], runnable: 'start.sh', setup: { 'start.sh': 'echo hi\\n' } }, 'chmod u+rwx start.sh', true],
    [{ answers: ['chmod +x start.sh'], runnable: 'start.sh', setup: { 'start.sh': 'echo hi\\n' } }, 'chmod 644 start.sh', false],
    [{ answers: ['chmod +x start.sh'], runnable: 'start.sh', setup: { 'start.sh': 'echo hi\\n' } }, 'chmod o+x start.sh', false],
  ];
  for (const [answers, input, want] of cases) {
    const got = C.gradeFill(Array.isArray(answers) ? { answers } : answers, input, w).ok;
    if (got === want) passes++; else { fails++; console.log(`FAIL grading "${input}" gave ${got}, expected ${want}`); }
  }
  // The fruit question: sort -n also works in real Linux; sort -c only checks order, so it fails.
  const pipes = UNITS.flatMap((u) => u.lessons).find((l) => l.id === 'u5l2');
  const fruit = pipes.steps.find((st) => st.type === 'task' && /fruit\.txt/.test(st.goal));
  for (const [cmd, want] of [['sort fruit.txt | uniq -c', true], ['sort -n fruit.txt | uniq -c', true], ['sort -c fruit.txt | uniq -c', false], ['cat fruit.txt | uniq -c', false]]) {
    const ctx = run(new Shell(pipes.world(), HOME), cmd);
    if (!!fruit.check(ctx) === want) passes++; else { fails++; console.log(`FAIL fruit check for "${cmd}" should be ${want}`); }
  }
}
// Spelling slips get a retry; real mistakes (other options, other commands) do not.
{
  const C = globalThis.ShellPathCourse;
  for (const [answers, input, want] of [
    [['grep -i linux notes.txt'], 'grep -i linux notex.txt', true],
    [['wc -l notes.txt'], 'wc -l notex.txt', true],
    [['grep -i linux notes.txt'], 'grpe -i linux notes.txt', true],
    [['rm -r old'], 'rm -f old', false],
    [['cat todo.txt'], 'cut todo.txt', false],
    [['echo I love Linux'], 'echo I love Windows', false],
  ]) {
    const got = !!C.nearMiss(answers, input);
    if (got === want) passes++; else { fails++; console.log(`FAIL nearMiss "${input}" vs "${answers[0]}" gave ${got}`); }
  }
  // Recall questions are graded against sample files, so other correct option mixes count.
  const recallOld = UNITS.flatMap((u) => u.lessons).flatMap((l) => l.steps || []).find((st) => st.recall && st.recall.answers[0] === 'rm -rv old');
  const g = C.gradeFill({ answers: recallOld.recall.answers, setup: recallOld.recall.setup }, 'rm -rfv old', () => C.helpers.world());
  if (g.ok) passes++; else { fails++; console.log('FAIL rm -rfv old should count'); }
  // Morning report needs the real date, not the word "date".
  const morning = UNITS.flatMap((u) => u.lessons).find((l) => l.id === 'u7c');
  const sh = new Shell(morning.world(), HOME);
  sh.writeFile('morning.sh', '#!/bin/bash\necho "Good morning"\necho date\nls Documents\n', false);
  const dateGoal = morning.goals.find((gl) => /date/.test(gl.text));
  if (!dateGoal.check({ line: 'nano morning.sh', cmds: [], code: 0, out: '', sh })) passes++; else { fails++; console.log('FAIL echo date should not pass the date goal'); }
}
// Every alternate version must have the same shape as the step it replaces.
for (const u of UNITS) for (const l of u.lessons) (l.steps || []).forEach((s, i) => {
  (s.alt || []).forEach((a, k) => {
    if (!a) return;
    const ok = s.type === 'quiz' ? !!a.choices : s.type === 'fill' ? !!a.answers : s.type === 'task' ? !!(a.check || a.goal) : false;
    if (ok) passes++; else { fails++; console.log(`FAIL ${l.id}#${i} version ${k + 1} does not match a ${s.type} step`); }
  });
});
if (ShellPathCourse.unusedAlts.length) { fails++; console.log('FAIL versions for steps that do not exist:', ShellPathCourse.unusedAlts); }
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
