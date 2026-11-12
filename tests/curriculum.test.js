// Runs every task's model answer and a scripted solution for each challenge.
// Usage: node tests/curriculum.test.js
require('../js/shell.js');
require('../js/lessons.js');
const { Shell, stripMarks } = globalThis.ShellPathOS;
const { UNITS, HOME } = globalThis.ShellPathCourse;

const SOLUTIONS = {
  u1c: ['whoami', 'pwd', 'ls Pictures', 'ls projects'],
  u2c: ['ls -a', 'cd .attic', 'ls boxes', 'cd boxes/box-of-letters', 'pwd', 'cd'],
  u3c: ['cat clue1.txt', 'tail -n 1 /var/log/clues.log', 'cat /tmp/.vault/code.txt', 'echo penguin'],
  u4c: ['cd Downloads', 'mkdir photos documents', 'mv *.jpg photos', 'mv *.pdf documents', 'rm *.tmp', 'ls'],
  u5c: ['grep 404 /var/log/access.log', 'grep -c 404 /var/log/access.log',
        'cut -d " " -f 1 /var/log/access.log | sort | uniq -c | sort -n', 'echo 203.0.113.7 > ~/suspect.txt'],
  u6c: ['cd rocket', 'cat checklist.txt', 'echo full > fuel.txt', 'chmod +x launch.sh', './launch.sh'],
};

let fails = 0, passes = 0;
const run = (sh, line) => {
  const r = sh.run(line);
  return { line, cmds: r.cmds, code: r.code, out: r.chunks.filter(c => c.k === 'out').map(c => stripMarks(c.t)).join('\n'), err: r.chunks.filter(c => c.k === 'err').map(c => c.t).join('\n'), sh };
};
for (const u of UNITS) for (const l of u.lessons) {
  const sh = new Shell(l.world(), HOME);
  if (l.challenge) {
    const done = new Set();
    for (const line of SOLUTIONS[l.id]) {
      const ctx = run(sh, line);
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
      const ctx = run(shv, s.answer);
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
    if (COMMANDS.includes(first) || first.startsWith('./')) passes++;
    else { fails++; console.log(`FAIL ${l.id}: answer "${a}" starts with unknown command`); }
  }
}
// All player-facing text should be American English.
const fs = require('fs');
const BRITISH = /\b(\w+our(?:s|ed|ing)?|\w+is(?:e|ed|es|ing|ation)|\w+lled|\w+lling|maths|mum|practis\w*|whilst|amongst|centre|metre|licence|defence|offence|programme|grey|recycle bin)\b/gi;
const OK = new Set(['your', 'yours', 'four', 'hour', 'hours', 'hourly', 'our', 'ours', 'pour', 'tour', 'flour', 'exercise', 'promise', 'otherwise', 'noise', 'precise', 'rise', 'wise', 'surprise', 'advise', 'concise', 'called', 'recalled', 'filled', 'killed', 'installed', 'spelled', 'scrolled', 'controlled', 'rolled', 'pulled', 'scrolling', 'calling', 'telling', 'polling', 'killing', 'filling', 'falling', 'rolling', 'smelled', 'praise', 'exercises', 'gethours', 'spelling', 'misspelled']);
for (const f of ['js/lessons.js', 'js/app.js', 'js/shell.js', 'README.md']) {
  const text = fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  for (const m of text.matchAll(BRITISH)) {
    if (OK.has(m[0].toLowerCase())) continue;
    fails++; console.log(`FAIL ${f}: British spelling "${m[0]}"`);
  }
}
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
