/* ShellPath Part 2: Bash Scripting. Unlocks after every Part 1 lesson is done.
   Script tasks are checked by running the player's script on a hidden copy of the
   machine with fresh inputs, so a script has to work, not just look right. */
(function (global) {
  'use strict';
  const { HOME, UNITS, helpers } = global.ShellPathCourse;
  const { stripMarks } = global.ShellPathOS;
  const { world, ran, ranAny, argEnds, hasFlag, node, exists, isDir, fileHas, outHas, piped, and, ACCESS, ACCESS_404, TOP_IP, Q, F } = helpers;
  const H = (p) => HOME + '/' + p;

  /* ---------- Check helpers for scripts ---------- */
  const content = (c, p) => { const n = node(c, p); return n && n.type === 'file' ? n.content : null; };
  // the script file exists and matches every regex
  const scriptHas = (p, ...res) => (c) => { const t = content(c, H(p)); return t !== null && res.every((r) => r.test(t)); };
  const shebang = (p) => scriptHas(p, /^#!\s*\/(usr\/)?bin\/(env\s+)?(ba)?sh\b/);
  const isExec = (p) => (c) => { const n = node(c, H(p)); return !!n && n.mode[2] === 'x'; };
  // Run a command on a hidden copy of the player's machine.
  function trial(c, cmd, inputs) {
    const f = c.sh.fork(); f.cwd = HOME;
    const r = f.run(cmd, { inputs: inputs || [], replay: true });
    return {
      out: r.chunks.filter((x) => x.k === 'out').map((x) => stripMarks(x.t)).join('\n'),
      err: r.chunks.filter((x) => x.k === 'err').map((x) => x.t).join('\n'),
      code: r.code, needInput: r.needInput, sh: f,
    };
  }
  // behaves('x.sh', [args, inputs, (r) => bool], ...): every case must pass
  const behaves = (p, ...cases) => (c) => {
    if (content(c, H(p)) === null) return false;
    return cases.every(([args, inputs, pred, want]) => {
      const r = trial(c, `bash ${p} ${args}`, inputs);
      const ok = !r.needInput && pred(r);
      if (!ok) c.failed = { file: p, args, want, needInput: !!r.needInput }; // so the game can say which run went wrong
      return ok;
    });
  };
  // The player ran the script (./x.sh or bash x.sh) and it succeeded.
  const ranScript = (p, pred) => (c) => c.code === 0 && c.cmds.some((x) => {
    let args = null;
    if (x.name === './' + p || x.name === H(p) || x.name === '~/' + p) args = x.args;
    else if ((x.name === 'bash' || x.name === 'sh') && (x.args[0] === p || x.args[0] === './' + p)) args = x.args.slice(1);
    return args !== null && (!pred || pred(args, c));
  });
  const lines = (s) => s.split('\n').map((l) => l.trim()).filter(Boolean);
  const lastLine = (s) => { const l = lines(s); return l[l.length - 1] || ''; };
  const varIs = (name, v) => (c) => c.sh.getVar(name) === v;
  const outLines = (...want) => (c) => { const l = lines(c.out); return l.length === want.length && want.every((w, i) => l[i] === w); };
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const T = (goal, check, answer, hint, extra) => Object.assign({ type: 'task', goal, check, answer, hint }, extra || {});
  const NANO = (file, script) => ({ script, solve: [{ file, text: script }] });

  const STORY = 'The cat sat on the mat.\nThe cat was happy.\nThen the cat fell asleep on the mat.\n';
  const SALES = 'apples 3 1.50\nbread 1 2.25\napples 2 1.50\nmilk 4 0.99\nbread 2 2.25\n';
  const PEOPLE = 'name,city\nEd,Paris\nAl,Rome\nJo,Oslo\n';

  /* ---------- Units ---------- */
  const PART2 = [
    {
      id: 'u7', title: 'Your First Script', color: 'u1', part: 2,
      desc: 'Write files with nano, then turn commands into a script you can run.',
      cmds: ['nano', '#!/bin/bash', '# comments', 'chmod +x', './', 'bash'],
      lessons: [
        {
          id: 'u7l1', title: 'Meet nano', world: () => world(),
          steps: [
            { type: 'learn', title: 'Welcome to Part 2', body: '<p>You know the commands. Now you will save them in files called <b>scripts</b>, so the computer can run a whole list of commands for you.</p><p>First you need a way to write files that are longer than one line. That is what a <b>text editor</b> is for.</p>' },
            { type: 'learn', title: 'nano', body: '<p><code>nano</code> is a simple editor that runs inside the terminal. <code>nano idea.txt</code> opens <code>idea.txt</code>, creating it if needed.</p><ul><li>Type to write. Arrow keys move around.</li><li><kbd>Ctrl</kbd>+<kbd>O</kbd> saves ("Write Out").</li><li><kbd>Ctrl</kbd>+<kbd>X</kbd> exits.</li></ul><p>On a phone, tap the shortcut buttons at the bottom of the editor instead.</p>', example: '  GNU nano 7.2        idea.txt\n\nlearn bash scripting_\n\n^O Write Out   ^X Exit   ^K Cut   ^U Paste' },
            T('Open nano on a new file called <code>idea.txt</code>, type any line, save it with <kbd>Ctrl</kbd>+<kbd>O</kbd> and exit with <kbd>Ctrl</kbd>+<kbd>X</kbd>.', (c) => { const t = content(c, H('idea.txt')); return t !== null && t.trim() !== ''; }, 'nano idea.txt', 'Type nano idea.txt and press Enter. Then type a line, press Ctrl+O, then Ctrl+X.', NANO('idea.txt', 'learn bash scripting')),
            T('Check it saved: print <code>idea.txt</code>.', ran('cat', argEnds('idea.txt')), 'cat idea.txt', 'cat idea.txt'),
            { type: 'quiz', q: 'Which keys <b>save</b> a file in nano?', choices: ['Ctrl+O', 'Ctrl+X', 'Ctrl+C', 'Ctrl+Q'], answer: 0, explain: 'O for "Write Out". Ctrl+X exits.' },
            { type: 'quiz', q: 'You press <kbd>Ctrl</kbd>+<kbd>X</kbd> but you have not saved. What does nano do?', choices: ['Asks if you want to save first', 'Throws your changes away without asking', 'Saves automatically', 'Closes the terminal'], answer: 0 },
          ],
        },
        {
          id: 'u7l2', title: 'Your first script', world: () => world(),
          steps: [
            { type: 'learn', title: 'Anatomy of a script', body: '<p>A script is a text file of commands that run top to bottom.</p>', example: '#!/bin/bash\n# My first script\necho "Hello from my script!"\necho "Scripts can run many commands."', explainParts: [['#!/bin/bash', 'the "shebang": which program runs the script'], ['# ...', 'a comment. Bash skips it'], ['echo ...', 'ordinary commands, run in order']] },
            T('Create <code>hello.sh</code> with nano. Start it with <code>#!/bin/bash</code>, then add at least one <code>echo</code>.', and(shebang('hello.sh'), scriptHas('hello.sh', /\becho\b/)), 'nano hello.sh', 'The first line must be exactly #!/bin/bash', NANO('hello.sh', '#!/bin/bash\n# My first script\necho "Hello from my script!"')),
            T('Make <code>hello.sh</code> executable.', isExec('hello.sh'), 'chmod +x hello.sh', 'You learned this in Unit 6: chmod +x'),
            T('Run it.', (c) => ranScript('hello.sh')(c) && c.out.trim() !== '', './hello.sh', 'Dot, slash, then the file name.'),
            { type: 'learn', title: 'Another way to run it', body: '<p><code>bash hello.sh</code> runs a script even if it is not executable, because you are asking bash to read it directly.</p><p><code>./hello.sh</code> needs the <code>x</code> permission, and uses the <code>#!</code> line to pick the program.</p>' },
            { type: 'quiz', q: 'What does the <code>#!/bin/bash</code> line do?', choices: ['Tells Linux which program should run the script', 'Nothing, it is just a comment', 'Makes the file executable', 'Prints a title'], answer: 0 },
            { type: 'fill', q: 'Type the command that runs <code>backup.sh</code> in this directory <b>without</b> making it executable first.', answers: ['bash backup.sh', 'sh backup.sh', 'bash ./backup.sh'], hint: 'Ask bash to read the file.', setup: { 'backup.sh': '#!/bin/bash\necho "backup done"\n' } },
          ],
        },
        {
          id: 'u7c', title: 'Morning report', challenge: true, world: () => world(),
          story: 'Every morning you check the date and what is in your Documents. Automate it: write <code>~/morning.sh</code> to do it for you.',
          ordered: false,
          goals: [
            { text: 'Create <code>morning.sh</code> starting with <code>#!/bin/bash</code>', check: shebang('morning.sh') },
            { text: 'It prints a greeting containing the word <b>morning</b>', check: behaves('morning.sh', ['', [], (r) => /morning/i.test(r.out)]) },
            { text: 'It prints today\'s date (run the <code>date</code> command)', check: and(scriptHas('morning.sh', /\bdate\b/), behaves('morning.sh', ['', [], (r) => r.out.includes(String(new Date().getFullYear()))])) },
            { text: 'It lists your <code>Documents</code> directory', check: behaves('morning.sh', ['', [], (r) => r.out.includes('letter.txt')]) },
            { text: 'Make it executable and run it with <code>./morning.sh</code>', check: (c) => c.cmds.some((x) => x.name === './morning.sh') && c.code === 0 },
          ],
          hints: ['nano morning.sh, and put #!/bin/bash on the first line.', 'Each command goes on its own line: echo "Good morning!", then date, then ls Documents', 'Save with Ctrl+O, exit with Ctrl+X, then chmod +x morning.sh and ./morning.sh'],
          solve: [{ file: 'morning.sh', text: '#!/bin/bash\necho "Good morning!"\ndate\nls Documents\n' }, 'chmod +x morning.sh', './morning.sh'],
        },
      ],
    },

    {
      id: 'u8', title: 'Variables and Input', color: 'u2', part: 2,
      desc: 'Store values, ask the user questions, and pass arguments to scripts.',
      cmds: ['name=value', '$name', '"quotes"', '$(cmd)', 'read', '$1 $2', '$#'],
      lessons: [
        {
          id: 'u8l1', title: 'Variables', world: () => world(),
          steps: [
            { type: 'learn', title: 'Storing a value', body: '<p>A <b>variable</b> is a named box for a value. Create one with <code>name=value</code> and read it back with <code>$name</code>.</p><p class="warn">No spaces around the <code>=</code>. <code>name = Ed</code> tries to run a command called <code>name</code>.</p>', example: 'city=Paris\necho "I live in $city"\nI live in Paris' },
            T('Make a variable called <code>color</code> with the value <code>blue</code>.', varIs('color', 'blue'), 'color=blue', 'name=value, no spaces.'),
            T('Print it with echo.', (c) => ran('echo')(c) && c.out.includes('blue'), 'echo $color', 'Put a $ in front of the name to read it.'),
            { type: 'quiz', q: 'Which line correctly sets a variable?', choices: ['name=Ed', 'name = Ed', '$name=Ed', 'name == Ed'], answer: 0, explain: 'No spaces, and no $ when setting it.' },
            { type: 'learn', title: 'Double vs single quotes', body: '<p>Inside <b>double quotes</b>, variables are replaced: <code>"Hi $name"</code> becomes <code>Hi Ed</code>.</p><p>Inside <b>single quotes</b>, nothing changes: <code>\'Hi $name\'</code> stays exactly <code>Hi $name</code>.</p><p>Quotes also keep spaces together, so a value can have more than one word.</p>' },
            { type: 'quiz', q: 'After <code>name=Ed</code>, what does <code>echo \'Hi $name\'</code> print?', choices: ['Hi $name', 'Hi Ed', 'Hi', 'An error'], answer: 0 },
            T('Make a variable called <code>greeting</code> holding the two words <b>good night</b>.', varIs('greeting', 'good night'), 'greeting="good night"', 'Two words need quotes around them.'),
            { type: 'learn', title: 'Saving a command\'s output', body: '<p><code>$( )</code> runs a command and gives you its output, so you can store it.</p><p>One catch: <code>wc -l todo.txt</code> prints the number <i>and</i> the file name (<code>5 todo.txt</code>). To get just the number, give wc the file as its <b>input</b> instead, either with a pipe (<code>cat todo.txt | wc -l</code>) or with <code>&lt;</code>, which feeds a file into a command. It is the opposite of <code>&gt;</code>.</p>', example: 'today=$(date +%A)\nwc -l todo.txt\n5 todo.txt\nwc -l < todo.txt\n5\nlines=$(wc -l < todo.txt)' },
            T('Store the number of lines in <code>todo.txt</code> in a variable called <code>count</code>, using <code>$( )</code>.', (c) => c.sh.getVar('count').trim() === '5', 'count=$(wc -l < todo.txt)', 'Put the command inside $( ). wc -l < todo.txt (or cat todo.txt | wc -l) prints just the number.'),
            T('Print <b>todo.txt has 5 lines</b> using your variable.', (c) => ran('echo')(c) && /todo\.txt has 5 lines/.test(c.out) && /\$\{?count/.test(c.line), 'echo "todo.txt has $count lines"', 'Use $count inside double quotes.', { why: (c) => /\b5\b/.test(c.out) && !/todo\.txt has 5 lines/.test(c.out) ? 'the number is right, but print exactly: todo.txt has 5 lines' : !/\$\{?count/.test(c.line) && /todo\.txt has 5 lines/.test(c.out) ? 'that is the right text, but use your variable: $count' : null }),
          ],
        },
        {
          id: 'u8l2', title: 'Asking questions', world: () => world(),
          steps: [
            { type: 'learn', title: 'read', body: '<p><code>read</code> waits for the user to type a line, then stores it in a variable. <code>-p</code> shows a question first.</p>', example: 'read -p "What is your name? " name\nWhat is your name? Ed\necho "Hello, $name"\nHello, Ed' },
            T('Try it: run <code>read -p "Name? " name</code>, then type your name and press <kbd>Enter</kbd>.', (c) => ranAny('read')(c) && c.sh.getVar('name') !== '', 'read -p "Name? " name', 'After you press Enter, the terminal waits for you to type your name.', { solve: [{ cmd: 'read -p "Name? " name', inputs: ['Ed'] }] }),
            T('Greet yourself: print <b>Hello,</b> followed by your name.', (c) => ran('echo')(c) && c.sh.getVar('name') !== '' && c.out.includes(c.sh.getVar('name')) && /hello/i.test(c.out), 'echo "Hello, $name"', 'echo "Hello, $name"'),
            T('Write <code>greet.sh</code>: it asks for a name with <code>read</code>, then prints <b>Hello, NAME!</b>', and(scriptHas('greet.sh', /\bread\b/), behaves('greet.sh', ['', ['Zed'], (r) => /hello,? zed/i.test(r.out), 'should print Hello, Zed when you type Zed'])), 'nano greet.sh', 'Two lines after #!/bin/bash: a read -p line, then an echo that uses the variable.', NANO('greet.sh', '#!/bin/bash\nread -p "What is your name? " name\necho "Hello, $name!"')),
            T('Run your script and answer its question.', ranScript('greet.sh'), 'bash greet.sh', 'Use ./greet.sh (after chmod +x) or bash greet.sh', { solve: [{ cmd: 'bash greet.sh', inputs: ['Ed'] }] }),
            { type: 'quiz', q: 'What does <code>-p</code> do in <code>read -p "Age? " age</code>?', choices: ['Shows the question before waiting for input', 'Reads from a file called Age?', 'Prints the variable', 'Pauses for a second'], answer: 0 },
          ],
        },
        {
          id: 'u8l3', title: 'Script arguments', world: () => world(),
          steps: [
            { type: 'learn', title: '$1, $2 and friends', body: '<p>Words you type after a script name are its <b>arguments</b>. Inside the script:</p>', example: './greet.sh Ed Paris', explainParts: [['$1', 'the first argument (Ed)'], ['$2', 'the second argument (Paris)'], ['$#', 'how many arguments there are (2)'], ['$@', 'all of them'], ['$0', 'the script\'s own name']] },
            T('Write <code>hi.sh</code> that prints <b>Hi,</b> followed by its first argument. <code>bash hi.sh Ed</code> should print <b>Hi, Ed</b>.', behaves('hi.sh', ['Zed', [], (r) => /hi,? zed/i.test(r.out), 'should print Hi, Zed'], ['Amy', [], (r) => /hi,? amy/i.test(r.out), 'should print Hi, Amy']), 'nano hi.sh', 'echo "Hi, $1"', Object.assign({ tryArgs: 'Ed' }, NANO('hi.sh', '#!/bin/bash\necho "Hi, $1"'))),
            T('Run it with your own name as the argument.', ranScript('hi.sh', (a) => a.length >= 1), 'bash hi.sh Ed', 'Put a name after the script name.'),
            { type: 'quiz', q: 'You run <code>./copy.sh a.txt b.txt</code>. What is <code>$2</code>?', choices: ['b.txt', 'a.txt', './copy.sh', '2'], answer: 0 },
            { type: 'quiz', q: 'What does <code>$#</code> hold?', choices: ['How many arguments were given', 'The first argument', 'The script\'s name', 'A comment'], answer: 0 },
            T('Write <code>count.sh</code> that prints how many arguments it was given.', behaves('count.sh', ['a b c', [], (r) => lastLine(r.out).includes('3'), 'should print 3'], ['', [], (r) => lastLine(r.out).includes('0'), 'should print 0']), 'nano count.sh', 'echo $#', NANO('count.sh', '#!/bin/bash\necho "You gave me $# arguments"')),
          ],
        },
        {
          id: 'u8c', title: 'Name badge', challenge: true, world: () => world(),
          story: 'The conference needs name badges. Write <code>badge.sh</code>: it takes a person\'s name as its first argument, asks for their job with <code>read</code>, then prints a badge like <b>NAME: Ed | JOB: pilot</b>.',
          ordered: false,
          goals: [
            { text: 'Create <code>badge.sh</code> with a <code>#!/bin/bash</code> line', check: shebang('badge.sh') },
            { text: 'It uses the first argument, <code>$1</code>', check: scriptHas('badge.sh', /\$\{?1\b/) },
            { text: 'It asks for the job with <code>read</code>', check: scriptHas('badge.sh', /\bread\b/) },
            { text: 'The badge shows the name and the job (checked with a hidden test)', check: behaves('badge.sh', ['Zed', ['pilot'], (r) => /zed/i.test(r.out) && /pilot/i.test(r.out)], ['Amy', ['chef'], (r) => /amy/i.test(r.out) && /chef/i.test(r.out)]) },
            { text: 'Make a badge for yourself by running it', check: ranScript('badge.sh', (a) => a.length >= 1) },
          ],
          hints: ['Start with: nano badge.sh', 'read -p "Job? " job', 'echo "NAME: $1 | JOB: $job"', 'Run it with: bash badge.sh YourName'],
          solve: [{ file: 'badge.sh', text: '#!/bin/bash\nread -p "Job? " job\necho "NAME: $1 | JOB: $job"\n' }, { cmd: 'bash badge.sh Ed', inputs: ['pilot'] }],
        },
      ],
    },

    {
      id: 'u9', title: 'Decisions', color: 'u3', part: 2,
      desc: 'Exit codes, if/else, and testing files, text and numbers.',
      cmds: ['$?', '&&', '||', 'if', '[ ]', 'else', 'elif', 'exit'],
      lessons: [
        {
          id: 'u9l1', title: 'Exit codes', world: () => world(),
          steps: [
            { type: 'learn', title: 'Did it work?', body: '<p>Every command finishes with an <b>exit code</b>: <code>0</code> means success, anything else means something went wrong.</p><p><code>$?</code> holds the exit code of the last command.</p>', example: 'ls notes.txt\nnotes.txt\necho $?\n0' },
            T('Run <code>ls nope</code> (it does not exist), then print <code>$?</code>.', (c) => ran('echo')(c) && /\$\?/.test(c.line) && /^[1-9]\d*$/.test(c.out.trim()), 'ls nope; echo $?', 'Run ls nope first. Then echo $?'),
            { type: 'quiz', q: 'Which exit code means <b>success</b>?', choices: ['0', '1', '127', '-1'], answer: 0 },
            { type: 'learn', title: '&& and ||', body: '<p><code>A &amp;&amp; B</code> runs B only if A <b>succeeded</b>. <code>A || B</code> runs B only if A <b>failed</b>.</p>', example: 'mkdir backup && echo "made it"\ncd nowhere || echo "could not go there"' },
            T('Print <b>found it</b>, but only if <code>grep -q coffee todo.txt</code> succeeds. (<code>-q</code> makes grep quiet.)', (c) => /&&/.test(c.line) && ranAny('grep')(c) && c.out.includes('found it'), 'grep -q coffee todo.txt && echo "found it"', 'Join the two commands with &&'),
            { type: 'quiz', q: 'What does <code>cd nowhere || echo oops</code> print, if <code>nowhere</code> does not exist?', choices: ['An error from cd, then oops', 'Nothing', 'Only oops, no error', 'Only the error'], answer: 0 },
          ],
        },
        {
          id: 'u9l2', title: 'if and test', world: () => world(),
          steps: [
            { type: 'learn', title: 'if', body: '<p><code>if</code> runs a block of commands only when a command succeeds. The <code>[ ]</code> command checks a condition:</p>', example: 'if [ -f notes.txt ]; then\n  echo "notes.txt exists"\nfi', explainParts: [['[ -f notes.txt ]', 'succeeds if notes.txt is a file'], ['then', 'starts the block'], ['fi', '"if" backwards: ends the block']] },
            T('Type it on one line: <code>if [ -f notes.txt ]; then echo exists; fi</code>', (c) => c.cmds.some((x) => x.name === '[') && c.out.includes('exists'), 'if [ -f notes.txt ]; then echo exists; fi', 'Spaces inside the brackets matter: [ -f notes.txt ]'),
            { type: 'learn', title: 'Things you can test', body: '<p>Common tests inside <code>[ ]</code>:</p>', example: '[ -f FILE ]       is a file\n[ -d DIR ]        is a directory\n[ -z "$s" ]       text is empty\n[ "$a" = "$b" ]   text is the same\n[ "$a" != "$b" ]  text is different\n[ $n -eq 5 ]      number equals\n[ $n -lt 5 ]      less than   (-le: less or equal)\n[ $n -gt 5 ]      greater than (-ge: greater or equal)' },
            { type: 'quiz', q: 'Which tests whether the number in <code>$n</code> is greater than 10?', choices: ['[ $n -gt 10 ]', '[ $n > 10 ]', '[$n -gt 10]', '[ $n -greater 10 ]'], answer: 0, explain: 'Inside [ ], > would redirect output into a file called 10. And [ needs spaces around it.' },
            { type: 'learn', title: 'else', body: '<p><code>else</code> runs when the test fails:</p>', example: 'if [ -d "$1" ]; then\n  echo "$1 is a directory"\nelse\n  echo "$1 is not a directory"\nfi' },
            T('Write <code>check.sh</code>: given a file name as <code>$1</code>, it prints <b>yes</b> if that file exists and <b>no</b> if it does not.', behaves('check.sh', ['notes.txt', [], (r) => lastLine(r.out).toLowerCase() === 'yes', 'should print yes'], ['nope.txt', [], (r) => lastLine(r.out).toLowerCase() === 'no', 'should print no (there is no nope.txt)'], ['todo.txt', [], (r) => lastLine(r.out).toLowerCase() === 'yes', 'should print yes']), 'nano check.sh', 'if [ -f "$1" ]; then echo yes; else echo no; fi', Object.assign({ tryArgs: 'notes.txt' }, NANO('check.sh', '#!/bin/bash\nif [ -f "$1" ]; then\n  echo yes\nelse\n  echo no\nfi'))),
            { type: 'fill', usesTest: true, q: 'Type the test that checks whether the variable <code>name</code> is <b>empty</b>.', answers: ['[ -z "$name" ]', '[ -z $name ]', 'test -z "$name"', 'test -z $name'], hint: '-z means "zero length".' },
          ],
        },
        {
          id: 'u9l3', title: 'Numbers and elif', world: () => world(),
          steps: [
            { type: 'learn', title: 'elif', body: '<p><code>elif</code> ("else if") checks another condition when the first one fails. The first test that succeeds wins.</p>', example: 'if [ $1 -ge 18 ]; then\n  echo "adult"\nelif [ $1 -ge 13 ]; then\n  echo "teen"\nelse\n  echo "child"\nfi' },
            T('Write <code>grade.sh</code>: it takes a score as <code>$1</code> and prints <b>A</b> for 90 or more, <b>B</b> for 80 or more, and <b>C</b> otherwise.', behaves('grade.sh', ['95', [], (r) => lastLine(r.out) === 'A', 'should print A'], ['90', [], (r) => lastLine(r.out) === 'A', 'should print A (90 or more)'], ['85', [], (r) => lastLine(r.out) === 'B', 'should print B'], ['42', [], (r) => lastLine(r.out) === 'C', 'should print C']), 'nano grade.sh', 'Use -ge to compare numbers, and elif for the middle grade.', Object.assign({ tryArgs: '95' }, NANO('grade.sh', '#!/bin/bash\nif [ $1 -ge 90 ]; then\n  echo A\nelif [ $1 -ge 80 ]; then\n  echo B\nelse\n  echo C\nfi'))),
            { type: 'learn', title: 'exit', body: '<p><code>exit</code> stops a script right away. <code>exit 1</code> also reports failure, so other commands (and <code>&amp;&amp;</code>) know something went wrong.</p><p>Scripts often check their arguments first:</p>', example: 'if [ $# -eq 0 ]; then\n  echo "usage: ./grade.sh SCORE"\n  exit 1\nfi' },
            T('Improve <code>grade.sh</code>: if no score is given, print a message saying how to use it, then <code>exit 1</code>. Grades must still work.', behaves('grade.sh', ['', [], (r) => r.code !== 0 && (r.out + r.err).trim() !== '', 'should print a message and stop with exit 1'], ['95', [], (r) => lastLine(r.out) === 'A' && r.code === 0, 'should print A and finish successfully (exit code 0)'], ['85', [], (r) => lastLine(r.out) === 'B' && r.code === 0, 'should print B and finish successfully (exit code 0)'], ['42', [], (r) => lastLine(r.out) === 'C' && r.code === 0, 'should print C and finish successfully (exit code 0)']), 'nano grade.sh', 'Add a new if at the top of the script (just below the #!/bin/bash line, before the grading if): if [ $# -eq 0 ]; then echo a message; exit 1; fi', Object.assign({ tryArgs: '95' }, NANO('grade.sh', '#!/bin/bash\nif [ $# -eq 0 ]; then\n  echo "usage: ./grade.sh SCORE"\n  exit 1\nfi\nif [ $1 -ge 90 ]; then\n  echo A\nelif [ $1 -ge 80 ]; then\n  echo B\nelse\n  echo C\nfi'))),
            { type: 'quiz', q: 'What does <code>exit 1</code> do in a script?', choices: ['Stops the script and reports failure', 'Prints 1', 'Closes the terminal', 'Skips one line'], answer: 0 },
          ],
        },
        {
          id: 'u9c', title: 'Guard the backup', challenge: true, world: () => world(),
          story: 'Write <code>safe-backup.sh</code>. Given a file name, it copies that file into a <code>backup</code> directory. It must be careful: if the file does not exist, print an error and <code>exit 1</code>. If <code>backup</code> does not exist yet, create it.',
          ordered: false,
          goals: [
            { text: 'It uses <code>if</code> to check things', check: scriptHas('safe-backup.sh', /\bif\b/, /\bfi\b/) },
            { text: 'A missing file makes it exit with an error code (hidden test)', check: behaves('safe-backup.sh', ['ghost.txt', [], (r) => r.code !== 0]) },
            { text: 'It creates <code>backup/</code> and copies the file into it (hidden test)', check: behaves('safe-backup.sh', ['notes.txt', [], (r) => r.code === 0 && !!r.sh.fs.get(H('backup/notes.txt'))]) },
            { text: 'Back up <code>todo.txt</code> for real', check: (c) => ranScript('safe-backup.sh')(c) && exists(H('backup/todo.txt'))(c) },
          ],
          hints: ['Check the file: if [ ! -f "$1" ]; then echo "no such file"; exit 1; fi', 'Make the directory only if needed: if [ ! -d backup ]; then mkdir backup; fi  (mkdir -p backup also works)', 'Then copy: cp "$1" backup/'],
          solve: [{ file: 'safe-backup.sh', text: '#!/bin/bash\nif [ ! -f "$1" ]; then\n  echo "no such file: $1"\n  exit 1\nfi\nif [ ! -d backup ]; then\n  mkdir backup\nfi\ncp "$1" backup/\necho "backed up $1"\n' }, 'bash safe-backup.sh todo.txt'],
        },
      ],
    },

    {
      id: 'u10', title: 'Loops', color: 'u4', part: 2,
      desc: 'Repeat work with for and while, do math, and read files line by line.',
      cmds: ['for', 'in', 'do', 'done', '{1..5}', '$(( ))', 'while', 'read line'],
      lessons: [
        {
          id: 'u10l1', title: 'for loops', world: () => world(),
          steps: [
            { type: 'learn', title: 'Repeat for each item', body: '<p>A <code>for</code> loop runs the same commands once for each item in a list. The variable holds the current item.</p>', example: 'for fruit in apple banana cherry; do\n  echo "I like $fruit"\ndone' },
            T('Use a for loop to print <b>red</b>, <b>green</b> and <b>blue</b>, each on its own line.', and(outLines('red', 'green', 'blue'), (c) => /\bfor\b/.test(c.line)), 'for c in red green blue; do echo $c; done', 'for c in red green blue; do ...; done', { why: (c) => /red/.test(c.out) && /green/.test(c.out) && /blue/.test(c.out) && lines(c.out).length < 3 ? 'all three colors printed, but they should be on separate lines: put one echo inside the loop, so it runs once per color' : !/\bfor\b/.test(c.line) && /red/.test(c.out) ? 'the colors printed, but this step is about a for loop: for c in red green blue; do ...; done' : null }),
            { type: 'learn', title: 'Ranges', body: '<p><code>{1..5}</code> expands to <code>1 2 3 4 5</code>. Handy for counting.</p>' },
            T('Count from 1 to 5 using a for loop and <code>{1..5}</code>.', and(outLines('1', '2', '3', '4', '5'), (c) => /\{1\.\.5\}/.test(c.line)), 'for i in {1..5}; do echo $i; done', 'for i in {1..5}; do echo $i; done', { why: (c) => lines(c.out).join(' ') === '1 2 3 4 5' && !/\{1\.\.5\}/.test(c.line) ? 'it counted to 5, but this step is about {1..5}: for i in {1..5}; do ...; done' : null }),
            { type: 'learn', title: 'Looping over files', body: '<p>Wildcards make loops really useful:</p>', example: 'for f in *.txt; do\n  echo "found $f"\ndone' },
            T('Use a for loop to print <b>file: NAME</b> for every <code>.txt</code> file in your home directory.', (c) => /\bfor\b/.test(c.line) && /file: notes\.txt/.test(c.out) && /file: todo\.txt/.test(c.out), 'for f in *.txt; do echo "file: $f"; done', 'Loop over *.txt', { why: (c) => /\bfor\b/.test(c.line) && /notes\.txt/.test(c.out) && /todo\.txt/.test(c.out) && !/file: notes\.txt/.test(c.out) ? 'your loop found the right files, but each line should start with file: , like file: notes.txt. put it in the echo: echo "file: $f"' : null }),
            { type: 'quiz', q: 'What does <code>for i in {1..3}; do echo hi; done</code> print?', choices: ['hi, three times', '1 2 3', 'hi, once', 'i i i'], answer: 0, explain: 'The body never uses $i, so it just prints hi each time.' },
          ],
        },
        {
          id: 'u10l2', title: 'Math and while', world: () => world(),
          steps: [
            { type: 'learn', title: 'Math with $(( ))', body: '<p>Bash does whole-number math inside <code>$(( ))</code>:</p>', example: 'echo $((3 + 4))\n7\nn=10\nn=$((n * 2))\necho $n\n20' },
            T('Print the result of 6 times 7 using <code>$(( ))</code>.', (c) => /\$\(\(/.test(c.line) && c.out.trim() === '42', 'echo $((6 * 7))', 'echo $((6 * 7))', { why: (c) => c.out.trim() === '42' && !/\$\(\(/.test(c.line) ? 'right answer, but this step is about doing the math with $(( )): echo $((6 * 7))' : null }),
            { type: 'learn', title: 'while loops', body: '<p>A <code>while</code> loop keeps going as long as its test succeeds. Remember to change something inside, or it never stops!</p>', example: 'n=1\nwhile [ $n -le 3 ]; do\n  echo $n\n  n=$((n + 1))\ndone' },
            T('Write <code>countdown.sh</code>: count down from 5 to 1 with a <code>while</code> loop, then print <b>Liftoff!</b>', and(scriptHas('countdown.sh', /\bwhile\b/), behaves('countdown.sh', ['', [], (r) => { const l = lines(r.out); return l.length === 6 && l.slice(0, 5).join(' ') === '5 4 3 2 1' && /liftoff/i.test(l[5]); }, 'should print 5, 4, 3, 2, 1, then Liftoff!, each on its own line'])), 'nano countdown.sh', 'Start at n=5, loop while [ $n -ge 1 ], and subtract 1 each time.', NANO('countdown.sh', '#!/bin/bash\nn=5\nwhile [ $n -ge 1 ]; do\n  echo $n\n  n=$((n - 1))\ndone\necho "Liftoff!"')),
            T('Run it.', ranScript('countdown.sh'), 'bash countdown.sh', 'bash countdown.sh, or chmod +x it and use ./countdown.sh'),
            { type: 'quiz', q: 'What is wrong with: <code>n=1; while [ $n -le 3 ]; do echo $n; done</code>?', choices: ['n never changes, so it loops forever', '-le is not a real test', 'while needs then', 'Nothing'], answer: 0, explain: 'ShellPath stops runaway loops for you. In a real terminal, press Ctrl+C.' },
          ],
        },
        {
          id: 'u10l3', title: 'Line by line', world: () => world(),
          steps: [
            { type: 'learn', title: 'while read', body: '<p>To handle a file one line at a time, combine <code>while</code> and <code>read</code>, and feed the file in with <code>&lt;</code> after <code>done</code>:</p>', example: 'while read line; do\n  echo "> $line"\ndone < todo.txt' },
            T('Write <code>numbered.sh</code> that prints every line of <code>todo.txt</code> with its number in front, like <b>1: water the plants</b>.', behaves('numbered.sh', ['', [], (r) => { const l = lines(r.out); const want = ['water the plants', 'learn the ls command', 'buy coffee', 'call grandma', 'finish the Linux course']; return l.length === 5 && l.every((x, k) => x.startsWith(String(k + 1)) && x.includes(want[k])); }, 'should print the 5 lines of todo.txt, each starting with its number']), 'nano numbered.sh', 'Keep a counter n, add 1 inside the loop, and echo "$n: $line"', NANO('numbered.sh', '#!/bin/bash\nn=0\nwhile read line; do\n  n=$((n + 1))\n  echo "$n: $line"\ndone < todo.txt')),
            { type: 'quiz', q: 'In <code>done &lt; todo.txt</code>, what does <code>&lt;</code> do?', choices: ['Feeds the file into the loop as its input', 'Compares two numbers', 'Writes the output into todo.txt', 'Nothing'], answer: 0 },
            { type: 'fill', q: 'Type the first line of a for loop that goes over every <code>.log</code> file, using the variable <code>f</code>.', answers: ['for f in *.log; do', 'for f in *.log ; do', 'for f in *.log'], hint: 'for VARIABLE in PATTERN; do' },
          ],
        },
        {
          id: 'u10c', title: 'Batch rename', challenge: true,
          world: () => world({ Photos: { 'beach.JPG': '(image)\n', 'party.JPG': '(image)\n', 'sunset.JPG': '(image)\n', 'notes.txt': 'keep me\n' } }),
          story: 'An old camera saved photos as <code>.JPG</code> in capitals. Write <code>rename.sh</code> that renames every <code>.JPG</code> in <code>~/Photos</code> to lowercase <code>.jpg</code>, then run it.',
          ordered: false,
          goals: [
            { text: 'Create <code>rename.sh</code> with a <code>for</code> loop', check: scriptHas('rename.sh', /\bfor\b/, /\bdone\b/) },
            { text: 'It renames with <code>mv</code>', check: scriptHas('rename.sh', /\bmv\b/) },
            { text: 'After running it, <code>Photos</code> has three <code>.jpg</code> files and no <code>.JPG</code>', check: (c) => { const n = node(c, H('Photos')); if (!n) return false; const k = Object.keys(n.children); return k.filter((x) => x.endsWith('.jpg')).length === 3 && !k.some((x) => x.endsWith('.JPG')) && k.includes('notes.txt'); } },
          ],
          hints: ['${f%.JPG} removes .JPG from the end of $f. So "${f%.JPG}.jpg" is the new name.', 'You can cd Photos inside the script first, then loop over *.JPG', 'for f in *.JPG; do mv "$f" "${f%.JPG}.jpg"; done'],
          solve: [{ file: 'rename.sh', text: '#!/bin/bash\ncd ~/Photos\nfor f in *.JPG; do\n  mv "$f" "${f%.JPG}.jpg"\ndone\n' }, 'bash rename.sh'],
        },
      ],
    },

    {
      id: 'u11', title: 'Real-World Scripts', color: 'u5', part: 2,
      desc: 'Functions, tidy output with printf, dates, and a real backup tool.',
      cmds: ['name() { }', 'local', 'return', 'printf', 'date +%F'],
      lessons: [
        {
          id: 'u11l1', title: 'Functions', world: () => world(),
          steps: [
            { type: 'learn', title: 'Name a group of commands', body: '<p>A <b>function</b> is a mini script inside your script. Define it once, then call it by name as often as you like. It gets its own <code>$1</code>, <code>$2</code>...</p>', example: 'greet() {\n  echo "Hello, $1!"\n}\ngreet Ed\ngreet Amy' },
            T('Make a function called <code>hi</code> that prints <b>hi there</b>, then call it.', (c) => c.sh.env.funcs.has('hi') && c.out.includes('hi there'), 'hi() { echo "hi there"; }; hi', 'On one line: hi() { echo "hi there"; }; hi   (note the ; before })', { why: (c) => c.sh.env.funcs.has('hi') && !c.out.includes('hi there') ? 'the function exists now. call it by typing its name: hi' : c.out.includes('hi there') && !c.sh.env.funcs.has('hi') ? 'that printed the text, but make a function called hi first: hi() { echo "hi there"; }' : null }),
            T('Write <code>tools.sh</code> with a function <code>square</code> that prints the square of its first argument. At the end of the script, call <code>square 7</code>.', and(scriptHas('tools.sh', /square\s*\(\s*\)|function\s+square/), behaves('tools.sh', ['', [], (r) => lastLine(r.out) === '49', 'should print 49 as its last line'])), 'nano tools.sh', 'square() { echo $(( $1 * $1 )); }', NANO('tools.sh', '#!/bin/bash\nsquare() {\n  echo $(( $1 * $1 ))\n}\nsquare 7')),
            { type: 'learn', title: 'local', body: '<p>Variables in bash are shared by the whole script, even inside functions. <code>local</code> makes a variable that only exists inside its function, so it can\'t clash with anything else.</p>', example: 'add() {\n  local total=$(( $1 + $2 ))\n  echo $total\n}' },
            { type: 'quiz', q: 'Why use <code>local</code> inside a function?', choices: ['So the variable stays inside the function and can\'t clash with others', 'To make the function faster', 'Bash requires it', 'To share it with other scripts'], answer: 0 },
          ],
        },
        {
          id: 'u11l2', title: 'printf and dates', world: () => world(),
          steps: [
            { type: 'learn', title: 'printf', body: '<p><code>printf</code> prints text with a format, which is great for tidy columns and decimals. Unlike echo, it does not add a new line unless you write <code>\\n</code>.</p>', example: 'printf "%-8s %3d\\n" apples 3\napples     3\nprintf "%.2f\\n" 2.5\n2.50', explainParts: [['%s', 'text'], ['%d', 'whole number'], ['%.2f', 'number with 2 decimals'], ['%-8s', 'text, left-aligned in 8 spaces']] },
            T('Use printf to print pi (3.14159) rounded to 2 decimals.', (c) => ran('printf')(c) && c.out.trim() === '3.14', 'printf "%.2f\\n" 3.14159', 'printf "%.2f\\n" 3.14159', { why: (c) => ran('printf')(c) && /3\.14\d/.test(c.out) ? 'too many decimals: %.2f keeps exactly 2' : ran('printf')(c) && c.out.trim() === '3' ? 'that dropped the decimals: use %.2f, not %d' : null }),
            { type: 'learn', title: 'Dates in names', body: '<p><code>date +%F</code> prints today as <code>YYYY-MM-DD</code>. Those names sort in date order, which makes them perfect for backup folders and log files.</p>', example: 'mkdir "backup-$(date +%F)"' },
            T('Make a directory named <b>backup-</b> followed by today\'s date, using <code>$(date +%F)</code>.', (c) => isDir(H('backup-' + today()))(c), 'mkdir backup-$(date +%F)', 'mkdir backup-$(date +%F)'),
            { type: 'quiz', q: 'What does <code>printf "%5d|\\n" 42</code> print?', choices: ['   42|', '42   |', '42|', '00042|'], answer: 0, explain: '%5d pads the number to 5 characters, on the left.' },
          ],
        },
        {
          id: 'u11c', title: 'The backup script', challenge: true, world: () => world(),
          story: 'Time for a real tool. Write <code>backup.sh</code> that copies every <code>.txt</code> file in your home directory into <code>backups/DATE</code> (today\'s date, from <code>date +%F</code>), then prints <b>Backed up N files</b>.',
          ordered: false,
          goals: [
            { text: 'It uses <code>date +%F</code> for the folder name', check: scriptHas('backup.sh', /date \+%F/) },
            { text: 'Running it creates <code>backups/DATE</code> with your <code>.txt</code> files (hidden test)', check: behaves('backup.sh', ['', [], (r) => { const d = r.sh.fs.get(H('backups/' + today())); return !!d && !!d.children['notes.txt'] && !!d.children['todo.txt']; }]) },
            { text: 'It reports how many files it backed up (hidden test: 2)', check: behaves('backup.sh', ['', [], (r) => /backed up 2 files?/i.test(r.out)]) },
            { text: 'Run your backup for real', check: (c) => ranScript('backup.sh')(c) && isDir(H('backups/' + today()))(c) },
          ],
          hints: ['dest="backups/$(date +%F)"  then  mkdir -p "$dest"', 'Loop over *.txt, copy each one, and add 1 to a counter.', 'echo "Backed up $count files"'],
          solve: [{ file: 'backup.sh', text: '#!/bin/bash\ndest="backups/$(date +%F)"\nmkdir -p "$dest"\ncount=0\nfor f in *.txt; do\n  cp "$f" "$dest/"\n  count=$((count + 1))\ndone\necho "Backed up $count files"\n' }, 'bash backup.sh'],
        },
      ],
    },

    {
      id: 'u12', title: 'Text Processing', color: 'u6', part: 2,
      desc: 'Edit text with sed and slice columns and do sums with awk.',
      cmds: ['sed s/a/b/g', 'sed -i', 'awk', '$1 $2', '-F,', 'END'],
      lessons: [
        {
          id: 'u12l1', title: 'sed', world: () => world({ 'story.txt': STORY }),
          steps: [
            { type: 'learn', title: 'Find and replace', body: '<p><code>sed</code> (stream editor) changes text as it flows through. Its most famous command is <b>s</b>ubstitute:</p>', example: "sed 's/cat/dog/' story.txt", explainParts: [['s', 'substitute'], ['cat', 'what to find'], ['dog', 'what to put instead'], ['g (optional)', 'every match on a line, not just the first']] },
            T('Print <code>story.txt</code> with every <b>cat</b> changed to <b>dog</b>.', (c) => ran('sed')(c) && c.out.includes('dog') && !c.out.includes('cat'), "sed 's/cat/dog/g' story.txt", "sed 's/cat/dog/g' story.txt"),
            T('Print <code>story.txt</code> without the lines that mention <b>happy</b>. (<code>/happy/d</code> deletes them.)', (c) => ran('sed')(c) && !c.out.includes('happy') && c.out.includes('sat'), "sed '/happy/d' story.txt", "sed '/happy/d' story.txt"),
            T('Print only line 2 of <code>story.txt</code>. (<code>-n</code> stops the normal printing, <code>2p</code> prints line 2.)', (c) => ran('sed')(c) && c.out.trim() === 'The cat was happy.', "sed -n '2p' story.txt", "sed -n '2p' story.txt"),
            { type: 'learn', title: 'Editing the file itself', body: '<p>Normally sed only prints the changed text and leaves the file alone. <code>-i</code> edits the file <b>in place</b>.</p><p class="warn">-i overwrites the file. Try the command without -i first.</p>' },
            T('Change every <b>mat</b> to <b>rug</b> inside <code>story.txt</code> itself.', (c) => fileHas(H('story.txt'), 'rug')(c) && !content(c, H('story.txt')).includes('mat'), "sed -i 's/mat/rug/g' story.txt", "sed -i 's/mat/rug/g' story.txt"),
            { type: 'quiz', q: 'What does the <code>g</code> at the end of <code>s/a/b/g</code> do?', choices: ['Replaces every match on the line, not just the first', 'Searches the whole computer', 'Ignores uppercase', 'Goes to the next file'], answer: 0 },
          ],
        },
        {
          id: 'u12l2', title: 'awk columns', world: () => world({ 'sales.txt': SALES, 'people.csv': PEOPLE }),
          steps: [
            { type: 'learn', title: 'Columns', body: '<p><code>awk</code> splits every line into columns (fields): <code>$1</code> is the first, <code>$2</code> the second, <code>$0</code> the whole line. <code>sales.txt</code> has an item, a quantity and a price.</p>', example: "apples 3 1.50\nawk '{ print $1 }' sales.txt\napples" },
            T('Print just the item names (column 1) of <code>sales.txt</code>.', and(ran('awk'), outLines('apples', 'bread', 'apples', 'milk', 'bread')), "awk '{ print $1 }' sales.txt", "awk '{ print $1 }' sales.txt  (single quotes!)"),
            T('Print the item and the quantity, like <b>apples 3</b>.', (c) => ran('awk')(c) && lines(c.out)[0] === 'apples 3' && lines(c.out).length === 5, "awk '{ print $1, $2 }' sales.txt", 'A comma between $1 and $2 puts a space between them.'),
            { type: 'learn', title: 'Only some lines', body: '<p>Put a condition before the braces to pick lines. With no braces at all, awk prints the matching lines.</p>', example: "awk '$2 > 2' sales.txt\nawk '/bread/ { print $3 }' sales.txt" },
            T('Print the lines of <code>sales.txt</code> where the quantity (column 2) is more than 2.', and(ran('awk'), outLines('apples 3 1.50', 'milk 4 0.99')), "awk '$2 > 2' sales.txt", "awk '$2 > 2' sales.txt"),
            { type: 'learn', title: 'Other separators', body: '<p>By default columns are split on spaces. For CSV files, use <code>-F,</code> to split on commas. <code>NR</code> is the line number, so <code>NR &gt; 1</code> skips a header line.</p>' },
            T('Print the city column of <code>people.csv</code>, without the header line.', and(ran('awk'), outLines('Paris', 'Rome', 'Oslo')), "awk -F, 'NR > 1 { print $2 }' people.csv", 'Use -F, and NR > 1'),
          ],
        },
        {
          id: 'u12l3', title: 'awk math', world: () => world({ 'sales.txt': SALES }),
          steps: [
            { type: 'learn', title: 'Adding things up', body: '<p>awk variables start at 0. Add to one on every line, then print it in an <code>END</code> block, which runs after the last line.</p>', example: "awk '{ total += $2 } END { print total }' sales.txt" },
            T('Add up all the quantities (column 2) in <code>sales.txt</code>.', (c) => ran('awk')(c) && c.out.trim() === '12', "awk '{ total += $2 } END { print total }' sales.txt", 'total += $2, then print total in END'),
            T('Work out the total money: quantity times price on each line, all added up, printed with 2 decimals.', (c) => ran('awk')(c) && c.out.trim() === '18.21', "awk '{ total += $2 * $3 } END { printf \"%.2f\\n\", total }' sales.txt", 'Multiply $2 * $3, and use printf "%.2f\\n" in END'),
            { type: 'learn', title: 'Totals per item', body: '<p>Arrays let you keep a total for each different value. <code>count[$1] += $2</code> adds the quantity to that item\'s total. Then loop over them in END.</p>', example: "awk '{ count[$1] += $2 } END { for (k in count) print k, count[k] }' sales.txt" },
            T('Print the total quantity for each item, like <b>apples 5</b>.', (c) => ran('awk')(c) && /apples 5/.test(c.out) && /bread 3/.test(c.out) && /milk 4/.test(c.out), "awk '{ count[$1] += $2 } END { for (k in count) print k, count[k] }' sales.txt", 'Copy the example above, then run it.'),
            { type: 'quiz', q: 'In awk, what is <code>NR</code>?', choices: ['The number of the current line', 'The number of columns', 'The last column', 'A new record separator'], answer: 0, explain: 'NF is the number of fields (columns).' },
          ],
        },
        {
          id: 'u12c', title: 'Server report', challenge: true, world: () => world({}, { var: { log: { 'access.log': ACCESS } } }),
          story: 'Remember the web server log from Part 1, <code>/var/log/access.log</code>? Write <code>report.sh</code> that prints a short daily report: the <b>total</b> number of requests, how many were <b>404</b>s, and the <b>busiest IP</b> address.',
          ordered: false,
          goals: [
            { text: 'Create <code>report.sh</code> that uses <code>awk</code>', check: scriptHas('report.sh', /\bawk\b/) },
            { text: 'The report shows the total number of requests (hidden test)', check: behaves('report.sh', ['', [], (r) => new RegExp('\\b21\\b').test(r.out)]) },
            { text: 'It shows how many requests got a 404 (hidden test)', check: behaves('report.sh', ['', [], (r) => new RegExp('\\b' + ACCESS_404 + '\\b').test(r.out)]) },
            { text: 'It names the busiest IP address (hidden test)', check: behaves('report.sh', ['', [], (r) => r.out.includes(TOP_IP)]) },
            { text: 'Run your report', check: ranScript('report.sh') },
          ],
          hints: ['Total lines: wc -l < /var/log/access.log  (or awk \'END { print NR }\')', '404s: awk \'$NF == 404\' FILE | wc -l   ($NF is the last column)', 'Busiest IP: awk \'{ print $1 }\' FILE | sort | uniq -c | sort -n | tail -n 1'],
          solve: [{ file: 'report.sh', text: '#!/bin/bash\nlog=/var/log/access.log\necho "total: $(wc -l < $log)"\necho "404s: $(awk \'$NF == 404\' $log | wc -l)"\necho "busiest: $(awk \'{ print $1 }\' $log | sort | uniq -c | sort -n | tail -n 1)"\n' }, 'bash report.sh'],
        },
      ],
    },
  ];

  UNITS.push(...PART2);

  /* ---------- Versions of Part 2 questions (see ALTS in lessons.js) ---------- */
  const ALTS2 = {
    'u7l1#4': [
      Q('Which keys <b>exit</b> nano?', ['Ctrl+X', 'Ctrl+O', 'Ctrl+Q', 'Esc'], 0),
      Q('On a phone, how do you save in nano?', ['Tap the ^O Write Out button', 'Shake the phone', 'Tap the file name', 'You cannot save on a phone'], 0),
    ],
    'u7l1#5': [
      Q('What does <code>nano plan.txt</code> do if <code>plan.txt</code> does not exist yet?', ['Opens an empty file called plan.txt, created when you save', 'Shows an error', 'Creates a directory', 'Nothing'], 0),
      Q('You typed some text in nano and pressed <kbd>Ctrl</kbd>+<kbd>O</kbd>. What happened?', ['The file was saved', 'nano closed without saving', 'The text was deleted', 'A new file opened'], 0),
    ],
    'u7l2#5': [
      Q('A script has no <code>x</code> permission. Which of these still runs it?', ['bash script.sh', './script.sh', 'script.sh', 'run script.sh'], 0),
      Q('Which line is a <b>comment</b> in a bash script?', ['# check the disk', '#!/bin/bash', 'echo "#1"', '// check the disk'], 0, '#! on the first line is special. Other lines starting with # are comments.'),
    ],
    'u7l2#6': [
      F('Type the command that makes <code>tidy.sh</code> executable.', ['chmod +x tidy.sh', 'chmod u+x tidy.sh', 'chmod 755 tidy.sh', 'chmod a+x tidy.sh', 'chmod 744 tidy.sh', 'chmod 700 tidy.sh'], 'chmod with +x', { 'tidy.sh': '#!/bin/bash\necho tidy\n' }),
      F('Type the command that runs the executable script <code>tidy.sh</code> in this directory.', ['./tidy.sh', 'bash tidy.sh'], 'Dot, slash, then the file name.', { 'tidy.sh': { __file: '#!/bin/bash\necho tidy\n', mode: 'rwxr-xr-x' } }),
    ],
    'u8l1#3': [
      Q('Which line correctly sets <code>count</code> to 10?', ['count=10', 'count = 10', '$count=10', 'set count 10'], 0),
      Q('How do you <b>read</b> the value of the variable <code>city</code>?', ['$city', 'city', '%city%', '{city}'], 0),
    ],
    'u8l1#5': [
      Q('After <code>name=Ed</code>, what does <code>echo "Hi $name"</code> print?', ['Hi Ed', 'Hi $name', 'Hi', 'An error'], 0),
      Q('Which line stores the two words <b>big city</b> in a variable called <code>place</code>?', ['place="big city"', 'place=big city', 'place = "big city"', '$place="big city"'], 0, 'Quotes keep the two words together, and there are no spaces around =.'),
    ],
    'u8l2#5': [
      Q('A script runs <code>read city</code> and you type <b>Rome</b>. What is in <code>$city</code>?', ['Rome', 'city', 'Nothing', 'read'], 0),
      Q('What does <code>read</code> do?', ['Waits for a line of input and stores it in a variable', 'Prints a file', 'Reads your mind', 'Opens nano'], 0),
    ],
    'u8l3#3': [
      Q('You run <code>./greet.sh Ed Paris</code>. What is <code>$1</code>?', ['Ed', 'Paris', './greet.sh', '1'], 0),
      Q('You run <code>./zip.sh a b c</code>. What is <code>$#</code>?', ['3', '1', 'a', 'c'], 0),
    ],
    'u8l3#4': [
      Q('What does <code>$0</code> hold inside a script?', ['The script\'s own name', 'The first argument', 'How many arguments there are', 'Zero'], 0),
      Q('Which holds <b>all</b> the arguments?', ['$@', '$#', '$0', '$1'], 0),
    ],
    'u9l1#2': [
      Q('A command fails. What could <code>echo $?</code> print?', ['1', '0', 'yes', 'nothing'], 0, 'Any number except 0 means failure.'),
      Q('What does <code>$?</code> hold?', ['The exit code of the last command', 'The number of arguments', 'A random number', 'The last command\'s output'], 0),
    ],
    'u9l1#5': [
      Q('What does <code>mkdir logs &amp;&amp; echo done</code> do when <code>mkdir</code> works?', ['Makes logs, then prints done', 'Prints done only', 'Makes logs only', 'Nothing'], 0),
      Q('In <code>A || B</code>, when does B run?', ['Only when A fails', 'Only when A succeeds', 'Always', 'Never'], 0),
    ],
    'u9l2#3': [
      Q('Which tests whether <code>notes</code> is a <b>directory</b>?', ['[ -d notes ]', '[ -f notes ]', '[ -dir notes ]', '[ notes -d ]'], 0),
      Q('Which tests whether the text in <code>$a</code> and <code>$b</code> is the same?', ['[ "$a" = "$b" ]', '[ $a -eq $b ]', '[ "$a" == "$b" ', 'if $a is $b'], 0, '-eq is for numbers. For text, use =.'),
    ],
    'u9l2#6': [
      Object.assign(F('Type the test that checks whether <code>notes.txt</code> is a file that exists.', ['[ -f notes.txt ]', 'test -f notes.txt', '[ -e notes.txt ]'], '-f checks for a file.'), { usesTest: true }),
      Object.assign(F('Type the test that checks whether the number in <code>$n</code> equals 5.', ['[ $n -eq 5 ]', '[ "$n" -eq 5 ]', 'test $n -eq 5', '[ $n = 5 ]', '[ "$n" = 5 ]'], '-eq compares numbers.'), { usesTest: true }),
    ],
    'u9l3#4': [
      Q('What does <code>elif</code> mean?', ['"else if": check another condition', 'End the if block', 'Repeat the if', 'Print an error'], 0),
      Q('Which word ends an <code>if</code> block?', ['fi', 'end', 'done', 'endif'], 0),
    ],
    'u10l1#6': [
      Q('What does <code>for x in a b; do echo $x$x; done</code> print?', ['aa then bb', 'a b', 'ab', 'xx xx'], 0),
      Q('What does <code>{1..4}</code> expand to?', ['1 2 3 4', '1 4', '1..4', '4'], 0),
    ],
    'u10l2#5': [
      Q('What does <code>echo $((10 / 3))</code> print?', ['3', '3.33', '10/3', '1'], 0, 'Bash math uses whole numbers, so it drops the remainder.'),
      Q('What does <code>echo $((2 + 3 * 4))</code> print?', ['14', '20', '2 + 3 * 4', '234'], 0, 'Multiplication happens before addition, like in math class.'),
    ],
    'u10l3#2': [
      Q('What does <code>while read line; do echo "$line"; done &lt; f.txt</code> print?', ['Every line of f.txt', 'Only the first line', 'The word line', 'Nothing'], 0),
      Q('When does a <code>while read</code> loop stop?', ['When there are no more lines to read', 'After 10 lines', 'Never', 'When a line is empty'], 0),
    ],
    'u10l3#3': [
      F('Type the first line of a for loop that counts from 1 to 10 with the variable <code>i</code>.', ['for i in {1..10}; do', 'for i in {1..10} ; do', 'for i in {1..10}', 'for i in $(seq 1 10); do', 'for i in $(seq 10); do'], 'for VARIABLE in {START..END}; do'),
      F('Type the first line of a while loop that runs while <code>$n</code> is less than 5.', ['while [ $n -lt 5 ]; do', 'while [ "$n" -lt 5 ]; do', 'while [ $n -lt 5 ] ; do', 'while [ $n -lt 5 ]'], 'while [ TEST ]; do'),
    ],
    'u11l1#4': [
      Q('How do you call a function named <code>tidy</code> with the argument <code>logs</code>?', ['tidy logs', 'tidy(logs)', 'call tidy logs', '$tidy logs'], 0),
      Q('Inside a function, what is <code>$1</code>?', ['The function\'s first argument', 'The script\'s first argument, always', 'The function name', 'Nothing'], 0),
    ],
    'u11l2#4': [
      Q('What does <code>printf "%s-%s\\n" a b</code> print?', ['a-b', '%s-%s', 'a b', 'ab'], 0),
      Q('What does <code>date +%F</code> print on 4 July 2026?', ['2026-07-04', '07/04/2026', 'July 4', '4-7-26'], 0),
    ],
    'u12l1#6': [
      Q("What does <code>sed 's/a/b/'</code> change on the line <b>banana</b>?", ['Only the first a: bbnana', 'Every a: bbnbnb', 'Nothing', 'The whole line'], 0),
      Q('What does <code>sed -i</code> do?', ['Edits the file itself instead of just printing', 'Ignores case', 'Shows line numbers', 'Inserts a line'], 0),
    ],
    'u12l3#5': [
      Q('In awk, what is <code>$0</code>?', ['The whole line', 'The first column', 'The line number', 'Zero'], 0),
      Q('When does an awk <code>END</code> block run?', ['After the last line has been read', 'Before the first line', 'On every line', 'Only on errors'], 0),
    ],
  };
  const unused2 = global.ShellPathCourse.attachAlts(ALTS2);
  global.ShellPathCourse.unusedAlts.push(...unused2);
})(typeof window !== 'undefined' ? window : globalThis);
