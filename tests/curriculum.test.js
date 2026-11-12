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
  for (const s of l.steps) {
    if (s.type !== 'task') continue;
    const ctx = run(sh, s.answer);
    if (s.check(ctx)) passes++;
    else { fails++; console.log(`FAIL ${l.id}: "${s.answer}" code=${ctx.code}\n  out: ${ctx.out}\n  err: ${ctx.err}`); }
  }
}
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
