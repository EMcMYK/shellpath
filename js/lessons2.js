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
        { id: 'u7r', title: 'Unit review', reviewOf: 'u7', world: () => world(), steps: [] },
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
            { type: 'learn', title: 'Several commands on one line', body: '<p>Put a <code>;</code> between commands to run them one after another on a single line. It does the same as pressing <kbd>Enter</kbd> after each one.</p><p>Typing them on separate lines works just as well: a variable you set stays set for your next command. The <code>;</code> just saves time.</p>', example: 'color=green; echo $color\ngreen', explainParts: [['color=green', 'runs first'], [';', 'then, when it finishes...'], ['echo $color', '...this runs']] },
            T('Change <code>color</code> to <code>red</code>, then print it again. Try it on one line with <code>;</code>.', (c) => c.sh.getVar('color') === 'red' && c.out.trim() === 'red', 'color=red; echo $color', 'Set it the same way as before, then echo $color.', { why: (c) => (c.out.trim() === 'red' && c.sh.getVar('color') !== 'red' ? 'it printed red, but color still holds the old value: color=red first' : null) }),
            { type: 'quiz', q: 'After <code>fruit=apple</code>, what does <code>echo fruit</code> print?', choices: ['fruit', 'apple', '$fruit', 'Nothing'], answer: 0, explain: 'Without the $, it is just the word fruit.' },
          ],
        },
        {
          id: 'u8q', title: 'Quotes and $( )', world: () => world(),
          steps: [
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
        { id: 'u8r', title: 'Unit review', reviewOf: 'u8', world: () => world(), steps: [] },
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
          id: 'u9s', title: 'Comparing text', world: () => world(),
          steps: [
            { type: 'learn', title: 'Text or numbers?', body: '<p><code>[ ]</code> compares text and numbers with different operators. Use <code>=</code> and <code>!=</code> for text, and <code>-eq</code>, <code>-lt</code>, <code>-gt</code>... for numbers.</p>', example: '[ "$name" = Ed ]      text is the same\n[ "$name" != Ed ]     text is different\n[ -z "$name" ]        text is empty\n[ $age -ge 18 ]       number is 18 or more' },
            T('Set <code>name</code> to <code>Ed</code>, then print <b>match</b> only if <code>$name</code> is <code>Ed</code>.', (c) => c.out.trim() === 'match' && /\bif\b|&&/.test(c.line) && /=/.test(c.line.replace(/name=Ed/, '')), 'name=Ed; if [ "$name" = Ed ]; then echo match; fi', 'if [ "$name" = Ed ]; then echo match; fi', { recall: { q: 'Print <b>hi</b> only if the variable <code>user</code> holds the text <code>ada</code>.', answers: ['if [ "$user" = ada ]; then echo hi; fi', '[ "$user" = ada ] && echo hi'] } }),
            T('Set <code>answer</code> to <code>no</code>, then print <b>not yes</b> if it is anything other than <code>yes</code>.', (c) => c.out.trim() === 'not yes' && /!=/.test(c.line), 'answer=no; if [ "$answer" != yes ]; then echo "not yes"; fi', 'Use != inside the test.', { why: (c) => (c.out.trim() === 'not yes' && !/!=/.test(c.line) ? 'right output, but this step is about !=, which means "is different"' : null) }),
            { type: 'learn', title: 'Why the quotes?', body: '<p>Remember running <code>grade.sh</code> without a score? An empty variable written without quotes <b>disappears</b>, so <code>[ $name = Ed ]</code> turns into <code>[ = Ed ]</code>, which is an error.</p><p>With quotes, <code>[ "$name" = Ed ]</code> becomes <code>[ "" = Ed ]</code>: still a proper test, and simply false. So quote your variables inside <code>[ ]</code>.</p>' },
            T('Write <code>yesno.sh</code>: it prints <b>ok</b> if its first argument is <code>yes</code>, <b>stop</b> if it is <code>no</code>, and <b>what?</b> for anything else (including nothing).', behaves('yesno.sh', ['yes', [], (r) => lastLine(r.out) === 'ok', 'should print ok'], ['no', [], (r) => lastLine(r.out) === 'stop', 'should print stop'], ['maybe', [], (r) => lastLine(r.out) === 'what?', 'should print what?'], ['', [], (r) => lastLine(r.out) === 'what?' && !r.err, 'should print what? with no error (quote "$1")']), 'nano yesno.sh', 'if [ "$1" = yes ]; then ... elif [ "$1" = no ]; then ... else ... fi', Object.assign({ tryArgs: 'yes' }, NANO('yesno.sh', '#!/bin/bash\nif [ "$1" = yes ]; then\n  echo ok\nelif [ "$1" = no ]; then\n  echo stop\nelse\n  echo "what?"\nfi'))),
            { type: 'quiz', q: 'Which one compares <b>text</b>?', choices: ['[ "$a" = "$b" ]', '[ $a -eq $b ]', '[ $a -gt $b ]', '[ $a -lt $b ]'], answer: 0 },
            { type: 'quiz', q: 'Why write <code>"$1"</code> with quotes inside <code>[ ]</code>?', choices: ['So an empty value stays in place and the test still makes sense', 'Quotes turn it into a number', 'It runs faster', 'Bash requires quotes around everything'], answer: 0 },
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
        { id: 'u9r', title: 'Unit review', reviewOf: 'u9', world: () => world(), steps: [] },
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
      cmds: ['for', 'in', 'do', 'done', '{1..5}', '$(( ))', '%', 'while', 'break', 'total', 'read line'],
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
          id: 'u10m', title: 'Math with $(( ))', world: () => world(),
          steps: [
            { type: 'learn', title: 'Doing math', body: '<p>Bash can do math inside <code>$(( ))</code>. Whatever is inside gets worked out, and the answer takes its place.</p>', example: 'echo $((3 + 4))\n7\necho $((10 - 3))\n7\necho $((6 * 2))\n12\necho $((20 / 4))\n5', explainParts: [['+  -', 'add, subtract'], ['*', 'multiply'], ['/', 'divide']] },
            T('Print the result of 6 times 7 using <code>$(( ))</code>.', (c) => /\$\(\(/.test(c.line) && c.out.trim() === '42', 'echo $((6 * 7))', 'echo $((6 * 7))', { why: (c) => c.out.trim() === '42' && !/\$\(\(/.test(c.line) ? 'right answer, but this step is about doing the math with $(( )): echo $((6 * 7))' : null }),
            { type: 'learn', title: 'Whole numbers only', body: '<p>Bash math only uses whole numbers. Division drops anything after the point, it does not round.</p><p><code>%</code> gives the <b>remainder</b> left over after dividing.</p>', example: 'echo $((10 / 3))\n3\necho $((10 % 3))\n1' },
            { type: 'quiz', q: 'What does <code>echo $((17 / 5))</code> print?', choices: ['3', '3.4', '4', '17 / 5'], answer: 0, explain: '17 / 5 is 3.4, and bash keeps only the whole number, 3.' },
            { type: 'learn', title: 'Variables in math', body: '<p>You can use variables inside <code>$(( ))</code>. You do not even need the <code>$</code> there, though it works with it too.</p>', example: 'price=4\nqty=3\necho $((price * qty))\n12' },
            T('Make a variable <code>price</code> set to 4 and <code>qty</code> set to 3, then print the total cost using <code>$(( ))</code>.', (c) => c.out.trim() === '12' && /\$\(\(/.test(c.line) && c.sh.getVar('price') === '4' && c.sh.getVar('qty') === '3', 'price=4; qty=3; echo $((price * qty))', 'Set both variables, then echo $((price * qty)). Type them one at a time, or join them on one line with ;', { why: (c) => (c.out.trim() === '12' && !/\$\(\(/.test(c.line) ? 'right answer, but work it out with $(( )) using the variables' : c.sh.getVar('price') !== '4' || c.sh.getVar('qty') !== '3' ? 'make the two variables first: price=4 and qty=3 (no spaces around =)' : null) }),
            { type: 'learn', title: 'Updating a variable', body: '<p>To change a number stored in a variable, work out the new value and store it back in the same variable. This is how counters work.</p>', example: 'n=5\nn=$((n + 1))\necho $n\n6' },
            T('Set <code>score</code> to 10, then add 5 to it, so <code>score</code> becomes 15. Then print it.', (c) => c.sh.getVar('score') === '15' && c.out.trim() === '15', 'score=10; score=$((score + 5)); echo $score', 'score=$((score + 5)) stores the new value back in score.', { why: (c) => (c.out.trim() === '15' && c.sh.getVar('score') !== '15' ? 'it printed 15, but score itself is not 15 yet. store the new value back: score=$((score + 5))' : null) }),
            { type: 'quiz', q: 'After <code>n=3</code> and <code>n=$((n * 2))</code>, what is in <code>n</code>?', choices: ['6', '3', 'n * 2', '32'], answer: 0 },
          ],
        },
        {
          id: 'u10l2', title: 'while loops', world: () => world(),
          steps: [
            { type: 'learn', title: 'while loops', body: '<p>A <code>while</code> loop keeps going <b>as long as its test succeeds</b>. Here the test is <code>[ $n -le 3 ]</code> (n is less than or equal to 3), and each round adds 1 to n, so after 3 rounds the test fails and the loop stops.</p>', example: 'n=1\nwhile [ $n -le 3 ]; do\n  echo $n\n  n=$((n + 1))\ndone' },
            T('Type that loop in the terminal (on one line) to count from 1 to 3.', (c) => lines(c.out).join(' ') === '1 2 3' && /\bwhile\b/.test(c.line), 'n=1; while [ $n -le 3 ]; do echo $n; n=$((n + 1)); done', 'n=1; while [ $n -le 3 ]; do echo $n; n=$((n + 1)); done', { why: (c) => (/\bwhile\b/.test(c.line) && /stopped after/.test(c.err || '') ? 'the loop never stopped: n has to grow each round, so add n=$((n + 1)) inside it' : /\bwhile\b/.test(c.line) && !c.out.trim() ? 'nothing printed: set n=1 first, so the test [ $n -le 3 ] is true at the start' : null) }),
            { type: 'learn', title: 'Making it stop', body: '<p>A while loop stops when its test fails, so something inside the loop must change what the test checks. Forget the <code>n=$((n + 1))</code> and n stays 1 forever: an <b>infinite loop</b>.</p><p>In a real terminal you stop a runaway loop with <kbd>Ctrl</kbd>+<kbd>C</kbd>. ShellPath stops it for you after 20,000 steps.</p><p>To leave a loop early, use <code>break</code>.</p>', example: 'n=1\nwhile true; do\n  echo $n\n  if [ $n -eq 3 ]; then break; fi\n  n=$((n + 1))\ndone' },
            T('Write <code>countdown.sh</code>: count down from 5 to 1 with a <code>while</code> loop, then print <b>Liftoff!</b>', and(scriptHas('countdown.sh', /\bwhile\b/), behaves('countdown.sh', ['', [], (r) => { const l = lines(r.out); return l.length === 6 && l.slice(0, 5).join(' ') === '5 4 3 2 1' && /liftoff/i.test(l[5]); }, 'should print 5, 4, 3, 2, 1, then Liftoff!, each on its own line'])), 'nano countdown.sh', 'Start at n=5, loop while [ $n -ge 1 ], and subtract 1 each time.', NANO('countdown.sh', '#!/bin/bash\nn=5\nwhile [ $n -ge 1 ]; do\n  echo $n\n  n=$((n - 1))\ndone\necho "Liftoff!"')),
            T('Run it.', ranScript('countdown.sh'), 'bash countdown.sh', 'bash countdown.sh, or chmod +x it and use ./countdown.sh'),
            { type: 'quiz', q: 'What is wrong with: <code>n=1; while [ $n -le 3 ]; do echo $n; done</code>?', choices: ['n never changes, so it loops forever', '-le is not a real test', 'while needs then', 'Nothing'], answer: 0, explain: 'ShellPath stops runaway loops for you. In a real terminal, press Ctrl+C.' },
          ],
        },
        {
          id: 'u10t', title: 'Counters and totals', world: () => world(),
          steps: [
            { type: 'learn', title: 'A running total', body: '<p>Loops and math work great together. Start a total at 0, then add to it each time round the loop:</p>', example: 'total=0\nfor i in 1 2 3 4; do\n  total=$((total + i))\ndone\necho $total\n10', explainParts: [['total=0', 'start at zero, before the loop'], ['total=$((total + i))', 'add this round\'s number'], ['echo $total', 'print it once, after the loop']] },
            T('Add up all the numbers from 1 to 10 with a for loop and a total.', (c) => c.out.trim() === '55' && /\bfor\b/.test(c.line), 'total=0; for i in {1..10}; do total=$((total + i)); done; echo $total', 'Like the example, but loop over {1..10}.', { why: (c) => (/\bfor\b/.test(c.line) && lines(c.out).length > 1 ? 'the echo is inside the loop, so it prints every round. move it after done' : /\bfor\b/.test(c.line) && c.out.trim() === '10' ? 'that is the total of the last number only: total=$((total + i)) adds to the old total, total=$((i)) replaces it' : null) }),
            { type: 'learn', title: 'Counting things', body: '<p>A counter is a total that goes up by 1 each round. Loop over the things you want to count:</p>', example: 'count=0\nfor f in *.txt; do\n  count=$((count + 1))\ndone\necho "$count text files"\n2 text files' },
            T('Count how many things are in <code>Pictures</code> using a for loop and a counter.', (c) => /\bfor\b/.test(c.line) && lines(c.out).length === 1 && /\b3\b/.test(c.out), 'count=0; for f in Pictures/*; do count=$((count + 1)); done; echo $count', 'Loop over Pictures/* and add 1 each round.', { why: (c) => (/\bfor\b/.test(c.line) && lines(c.out).length > 1 ? 'the echo is inside the loop, so it prints every round. move it after done' : /\bfor\b/.test(c.line) && /\b1\b/.test(c.out.trim()) && !/Pictures\/\*/.test(c.line) ? 'only 1 counted: loop over Pictures/* (with the /*), so each picture is a separate round' : null) }),
            T('Write <code>sum.sh</code>: it adds up all the numbers given as arguments. <code>bash sum.sh 2 3 5</code> should print <b>10</b>.', behaves('sum.sh', ['2 3 5', [], (r) => lastLine(r.out) === '10', 'should print 10'], ['10 20', [], (r) => lastLine(r.out) === '30', 'should print 30'], ['', [], (r) => lastLine(r.out) === '0', 'should print 0 (no numbers given)']), 'nano sum.sh', 'Loop over all the arguments with for n in "$@", and add each one to a total.', Object.assign({ tryArgs: '2 3 5' }, NANO('sum.sh', '#!/bin/bash\ntotal=0\nfor n in "$@"; do\n  total=$((total + n))\ndone\necho $total'))),
            { type: 'quiz', q: 'After <code>total=0; for i in 1 2 3; do total=$((total + i)); done</code>, what is in <code>total</code>?', choices: ['6', '3', '0', '123'], answer: 0 },
          ],
        },
        {
          id: 'u10l3', title: 'Line by line', world: () => world(),
          steps: [
            { type: 'learn', title: 'read takes one line', body: '<p>Remember <code>read</code> from the input lesson? It takes <b>one line</b> of input and stores it in a variable. Until now, you typed that line yourself.</p>', example: 'read line\nhello there        (you type this)\necho "$line"\nhello there' },
            { type: 'learn', title: 'Feeding in a file with <', body: '<p>Instead of typing, you can hand a command a file as its input with <code>&lt;</code>. It points the other way from <code>&gt;</code>: <code>&gt;</code> sends output <i>into</i> a file, <code>&lt;</code> feeds a file <i>into</i> a command.</p><p>So <code>read line &lt; todo.txt</code> reads the <b>first line</b> of <code>todo.txt</code>.</p>' },
            T('Read the first line of <code>todo.txt</code> into <code>line</code>, then print it.', (c) => c.out.trim() === 'water the plants' && /</.test(c.line), 'read line < todo.txt; echo "$line"', 'read line < todo.txt   then   echo "$line"   (one at a time, or joined on one line with ;)', { why: (c) => (c.out.includes('water the plants') && c.out.trim() !== 'water the plants' ? 'that printed more than the first line. read takes just one line: read line < todo.txt; echo "$line"' : null) }),
            { type: 'learn', title: 'Every line: while read', body: '<p>One <code>read</code> gets one line. To get <b>every</b> line, repeat it with <code>while</code>. Each time round the loop, <code>read</code> takes the next line. When the file runs out, <code>read</code> fails and the loop stops.</p><p>The <code>&lt; todo.txt</code> goes <b>after</b> <code>done</code>, so the whole loop reads from the file.</p>', example: 'while read line; do\n  echo "> $line"\ndone < todo.txt\n> water the plants\n> learn the ls command\n...', explainParts: [['while read line', 'keep reading lines, one per round, until there are none left'], ['do ... done', 'what to do with each line'], ['< todo.txt', 'the file the loop reads from']] },
            T('Run that loop in the terminal: print every line of <code>todo.txt</code> with <code>&gt;</code> in front.', (c) => { const l = lines(c.out); return l.length === 5 && l.every((x) => x.startsWith('>')) && /while/.test(c.line); }, 'while read line; do echo "> $line"; done < todo.txt', 'On one line: while read line; do echo "> $line"; done < todo.txt', { why: (c) => (/while/.test(c.line) && !/done\s*<\s*\S/.test(c.line) ? 'put the file after done: ... done < todo.txt' : null) }),
            { type: 'learn', title: 'Counting as you go', body: '<p>To number the lines, keep a <b>counter</b>: start it at 0 before the loop, and add 1 to it inside the loop with <code>$(( ))</code>, which you learned in the last lesson.</p>', example: 'n=0\nwhile read line; do\n  n=$((n + 1))\n  echo "$n: $line"\ndone < todo.txt\n1: water the plants\n2: learn the ls command\n...' },
            T('Now put it together. Write <code>numbered.sh</code>: it reads <code>todo.txt</code> line by line and prints each line with its number in front, so the output starts <b>1: water the plants</b>, then <b>2: learn the ls command</b>, and so on.', behaves('numbered.sh', ['', [], (r) => { const l = lines(r.out); const want = ['water the plants', 'learn the ls command', 'buy coffee', 'call grandma', 'finish the Linux course']; return l.length === 5 && l.every((x, k) => x.startsWith(String(k + 1)) && x.includes(want[k])); }, 'should print the 5 lines of todo.txt, each starting with its number']), 'nano numbered.sh', 'Keep a counter n, add 1 inside the loop, and echo "$n: $line"', NANO('numbered.sh', '#!/bin/bash\nn=0\nwhile read line; do\n  n=$((n + 1))\n  echo "$n: $line"\ndone < todo.txt'), { why: (c) => { const n = node(c, H('numbered.sh')); if (!n) return null; const r = trial(c, 'bash numbered.sh'); const l = lines(r.out); if (l.length === 5 && l[0].includes('water the plants') && !/^1/.test(l[0])) return 'every line printed, but each needs its number in front: keep a counter, add 1 to it inside the loop, and echo "$n: $line"'; if (l.length === 5 && /^1/.test(l[0]) && !/^2/.test(l[1])) return 'the first number is right, but the counter is not going up: inside the loop, add n=$((n + 1))'; if (l.length === 1 && l[0].includes('water')) return 'only the first line printed: use while read line; do ...; done < todo.txt so it repeats for every line'; return null; } }),
            { type: 'quiz', q: 'In <code>done &lt; todo.txt</code>, what does <code>&lt;</code> do?', choices: ['Feeds the file into the loop as its input', 'Compares two numbers', 'Writes the output into todo.txt', 'Nothing'], answer: 0 },
            { type: 'fill', q: 'Type the first line of a for loop that goes over every <code>.log</code> file, using the variable <code>f</code>.', answers: ['for f in *.log; do', 'for f in *.log ; do', 'for f in *.log'], hint: 'for VARIABLE in PATTERN; do' },
          ],
        },
        { id: 'u10r', title: 'Unit review', reviewOf: 'u10', world: () => world(), steps: [] },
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
          id: 'u11a', title: 'Function arguments', world: () => world(),
          steps: [
            { type: 'learn', title: 'Giving a function values', body: '<p>Words after a function\'s name become its arguments, just like a script\'s. Inside the function, <code>$1</code> is the function\'s first argument, <code>$2</code> its second, and so on.</p>', example: 'greet() {\n  echo "Hello, $1"\n}\ngreet Ada\nHello, Ada' },
            T('Make a function <code>greet</code> that prints <b>Hello,</b> and its first argument, then call it with <code>Ada</code>.', (c) => c.sh.env.funcs.has('greet') && c.out.trim() === 'Hello, Ada', 'greet() { echo "Hello, $1"; }; greet Ada', 'On one line: greet() { echo "Hello, $1"; }; greet Ada', { why: (c) => (c.sh.env.funcs.has('greet') && !c.out.trim() ? 'the function exists. now call it: greet Ada' : c.sh.env.funcs.has('greet') && /hello,?\s*$/i.test(c.out.trim()) ? 'the name is missing: call it with an argument, greet Ada, and use $1 inside' : null), recall: { q: 'Make a function <code>shout</code> that prints its first argument, then call it with <code>hey</code>.', answers: ['shout() { echo $1; }; shout hey', 'shout() { echo "$1"; }; shout hey'] } }),
            T('Make a function <code>add</code> that prints the sum of its two arguments, then call <code>add 2 3</code>.', (c) => c.sh.env.funcs.has('add') && c.out.trim() === '5', 'add() { echo $(( $1 + $2 )); }; add 2 3', 'Use $(( $1 + $2 )) inside the function.'),
            { type: 'learn', title: 'Keeping the answer', body: '<p>A function\'s output can be saved with <code>$( )</code>, exactly like a command\'s output:</p>', example: 'total=$(add 2 3)\necho "The total is $total"\nThe total is 5' },
            T('Write <code>area.sh</code>: it has a function <code>area</code> that prints width times height (its two arguments). At the end, the script calls <code>area</code> with the script\'s own first two arguments, so <code>bash area.sh 3 4</code> prints <b>12</b>.', and(scriptHas('area.sh', /area\s*\(\s*\)|function\s+area/), behaves('area.sh', ['3 4', [], (r) => lastLine(r.out) === '12', 'should print 12'], ['5 5', [], (r) => lastLine(r.out) === '25', 'should print 25'])), 'nano area.sh', 'area() { echo $(( $1 * $2 )); }   then on the last line:   area $1 $2', Object.assign({ tryArgs: '3 4' }, NANO('area.sh', '#!/bin/bash\narea() {\n  echo $(( $1 * $2 ))\n}\narea $1 $2'))),
            { type: 'quiz', q: 'A function is called as <code>add 7 8</code>. Inside it, what is <code>$2</code>?', choices: ['8', '7', 'add', '15'], answer: 0 },
            { type: 'quiz', q: 'How do you save the output of the function <code>today</code> in a variable?', choices: ['d=$(today)', 'd=today', 'd=${today}', 'today > d'], answer: 0 },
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
        { id: 'u11r', title: 'Unit review', reviewOf: 'u11', world: () => world(), steps: [] },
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
          ],
        },
        {
          id: 'u12i', title: 'sed -i: editing in place', world: () => world({ 'story.txt': STORY }),
          steps: [
            { type: 'learn', title: 'Editing the file itself', body: '<p>Normally sed only prints the changed text and leaves the file alone. <code>-i</code> edits the file <b>in place</b>.</p><p class="warn">-i overwrites the file. Try the command without -i first.</p>' },
            T('Change every <b>mat</b> to <b>rug</b> inside <code>story.txt</code> itself.', (c) => fileHas(H('story.txt'), 'rug')(c) && !content(c, H('story.txt')).includes('mat'), "sed -i 's/mat/rug/g' story.txt", "sed -i 's/mat/rug/g' story.txt"),
            { type: 'quiz', q: 'What does the <code>g</code> at the end of <code>s/a/b/g</code> do?', choices: ['Replaces every match on the line, not just the first', 'Searches the whole computer', 'Ignores uppercase', 'Goes to the next file'], answer: 0 },
            T('Now delete, for real, every line of <code>story.txt</code> that mentions <b>happy</b>.', (c) => { const t = content(c, H('story.txt')); return t !== null && !t.includes('happy') && t.includes('sat'); }, "sed -i '/happy/d' story.txt", 'Same /happy/d command as before, with -i.'),
            T('Check what is left in <code>story.txt</code>.', ran('cat', argEnds('story.txt')), 'cat story.txt', 'cat story.txt'),
            { type: 'quiz', q: 'You want to <b>see</b> what a sed command would change, without changing the file. What do you leave out?', choices: ['-i', '-n', 's', 'the file name'], answer: 0 },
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
        { id: 'u12r', title: 'Unit review', reviewOf: 'u12', world: () => world(), steps: [] },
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

  /* ---------- More review for scripting ----------
     Part 2 introduces a new idea in almost every step, so each hands-on task also gets a
     recall question (it can come back later as review), and each lesson ends with extra
     quiz questions. RECALL2: lesson -> [[text from the task's goal, recall], ...]. */
  const SAMPLE = { STORY: { 'story.txt': STORY }, SALES: { 'sales.txt': SALES }, PEOPLE: { 'people.csv': PEOPLE } };
  const EXEC = (name, body) => ({ [name]: { __file: '#!/bin/bash\n' + body + '\n', mode: 'rwxr-xr-x' } });
  const R = (q, answers, setup) => ({ q, answers, setup });
  const RECALL2 = {
    u7l1: [['Open nano on a new file', R('Open the file <code>plan.txt</code> in the nano editor.', ['nano plan.txt'])]],
    u7l2: [
      ['Create <code>hello.sh</code>', R('Type the line every bash script should start with.', ['#!/bin/bash', '#!/usr/bin/env bash'])],
      ['Make <code>hello.sh</code> executable', Object.assign(R('Make the script <code>start.sh</code> executable.', ['chmod +x start.sh', 'chmod u+x start.sh', 'chmod 755 start.sh'], { 'start.sh': '#!/bin/bash\necho start\n' }), { runnable: 'start.sh' })],
      ['Run it.', R('Run the executable script <code>start.sh</code> in this directory.', ['./start.sh', 'bash start.sh'], EXEC('start.sh', 'echo start'))],
    ],
    u8l1: [
      ['Make a variable called <code>color</code>', R('Make a variable called <code>pet</code> with the value <code>cat</code>.', ['pet=cat'])],
      ['Print it with echo', R('The variable <code>pet</code> holds a value. Print it.', ['echo $pet', 'echo ${pet}'])],
    ],
    u8q: [
      ['<b>good night</b>', R('Store the two words <b>big city</b> in a variable called <code>place</code>.', ['place="big city"'])],
      ['Store the number of lines', R('Store the number of lines in <code>notes.txt</code> in a variable called <code>n</code>.', ['n=$(wc -l < notes.txt)', 'n=$(cat notes.txt | wc -l)'])],
    ],
    u8l2: [
      ['Try it: run <code>read', R('Show the question <b>Age?</b> and store the answer in a variable called <code>age</code>.', ['read -p "Age? " age'])],
      ['Greet yourself', R('Print <b>Hi,</b> followed by the value of the variable <code>name</code>.', ['echo "Hi, $name"'])],
      ['Write <code>greet.sh</code>', R('Type the line that waits for the user to type a line and stores it in <code>answer</code>.', ['read answer', 'read -r answer'])],
    ],
    u8l3: [
      ['Write <code>hi.sh</code>', R('Inside a script, print its first argument.', ['echo $1', 'echo "$1"'])],
      ['Run it with your own name', R('Run <code>hi.sh</code> with the argument <code>Zed</code>.', ['bash hi.sh Zed', './hi.sh Zed'], EXEC('hi.sh', 'echo "Hi, $1"'))],
      ['Write <code>count.sh</code>', R('Inside a script, print how many arguments it was given.', ['echo $#', 'echo "$#"'])],
    ],
    u9l1: [
      ['then print <code>$?</code>', R('Print the exit code of the last command.', ['echo $?', 'echo "$?"'])],
      ['<b>found it</b>', R('Print <b>found</b>, but only if <code>grep -q tea todo.txt</code> succeeds.', ['grep -q tea todo.txt && echo found'])],
    ],
    u9l2: [
      ['Type it on one line', R('Print <b>yes</b>, but only if <code>todo.txt</code> is a file, using <code>if</code>.', ['if [ -f todo.txt ]; then echo yes; fi'])],
      ['Write <code>check.sh</code>', Object.assign(R('Type the test that checks whether the first argument is a file that exists.', ['[ -f "$1" ]', '[ -f $1 ]', 'test -f "$1"']), { usesTest: true })],
    ],
    u9l3: [
      ['Write <code>grade.sh</code>', Object.assign(R('Type the test that checks whether <code>$1</code> is 90 or more.', ['[ $1 -ge 90 ]', '[ "$1" -ge 90 ]']), { usesTest: true })],
      ['Improve <code>grade.sh</code>', R('Type the line that stops a script right away and reports failure.', ['exit 1'])],
    ],
    u10l1: [
      ['<b>red</b>, <b>green</b>', R('Print <b>a</b>, <b>b</b> and <b>c</b> on separate lines with a for loop.', ['for x in a b c; do echo $x; done'])],
      ['Count from 1 to 5', R('Print the numbers 1 to 3 with a for loop and a range.', ['for i in {1..3}; do echo $i; done'])],
      ['<b>file: NAME</b>', R('Print the name of every <code>.txt</code> file here, using a for loop.', ['for f in *.txt; do echo $f; done'])],
    ],
    u10m: [
      ['6 times 7', R('Print the result of 8 times 9 using <code>$(( ))</code>.', ['echo $((8 * 9))'])],
      ['Set <code>score</code> to 10', R('Add 1 to the number stored in <code>n</code>.', ['n=$((n + 1))', 'n=$((n+1))', 'n=$(($n + 1))'])],
    ],
    u10l2: [
      ['count from 1 to 3', R('Count from 1 to 3 with a <code>while</code> loop.', ['n=1; while [ $n -le 3 ]; do echo $n; n=$((n + 1)); done'])],
      ['Write <code>countdown.sh</code>', R('Type the first line of a while loop that runs while <code>$n</code> is 1 or more.', ['while [ $n -ge 1 ]; do', 'while [ "$n" -ge 1 ]; do'])],
    ],
    u10t: [
      ['Add up all the numbers from 1 to 10', R('Add up the numbers 1 to 5 with a for loop, then print the total.', ['total=0; for i in {1..5}; do total=$((total + i)); done; echo $total'])],
      ['Write <code>sum.sh</code>', R('Type the first line of a for loop over every argument of a script, using the variable <code>n</code>.', ['for n in "$@"; do', 'for n in $@; do'])],
    ],
    u10l3: [
      ['Read the first line', R('Read the first line of <code>notes.txt</code> into the variable <code>line</code>.', ['read line < notes.txt'])],
      ['Run that loop', R('Print every line of <code>notes.txt</code> using a <code>while read</code> loop.', ['while read line; do echo "$line"; done < notes.txt'])],
    ],
    u11l1: [
      ['called <code>hi</code>', R('Make a function called <code>hello</code> that prints <b>hello</b>.', ['hello() { echo hello; }'])],
      ['Write <code>tools.sh</code>', R('Inside a function, print the square of its first argument.', ['echo $(( $1 * $1 ))', 'echo $(($1 * $1))'])],
    ],
    u11l2: [
      ['pi (3.14159)', R('Print <code>2.5</code> with exactly 2 decimals, using <code>printf</code>.', ['printf "%.2f\\n" 2.5'])],
      ['<b>backup-</b>', R('Make a directory named <b>log-</b> followed by today\'s date.', ['mkdir log-$(date +%F)', 'mkdir "log-$(date +%F)"'])],
    ],
    u12l1: [
      ['every <b>cat</b> changed', R('Print <code>story.txt</code> with every <b>cat</b> changed to <b>dog</b>.', ["sed 's/cat/dog/g' story.txt"], SAMPLE.STORY)],
      ['<b>happy</b>', R('Print <code>story.txt</code> without the lines that mention <b>happy</b>.', ["sed '/happy/d' story.txt"], SAMPLE.STORY)],
      ['only line 2', R('Print only line 3 of <code>story.txt</code>, using sed.', ["sed -n '3p' story.txt"], SAMPLE.STORY)],
    ],
    u12i: [['<b>mat</b> to <b>rug</b>', R('Change every <b>mat</b> to <b>rug</b> inside <code>story.txt</code> itself.', ["sed -i 's/mat/rug/g' story.txt"], SAMPLE.STORY)]],
    u12l2: [
      ['just the item names', R('Print the first column of <code>sales.txt</code>, using awk.', ["awk '{ print $1 }' sales.txt"], SAMPLE.SALES)],
      ['quantity (column 2) is more than 2', R('Print the lines of <code>sales.txt</code> where column 3 is more than 1.', ["awk '$3 > 1' sales.txt"], SAMPLE.SALES)],
      ['city column', R('Print the first column of <code>people.csv</code>, which separates columns with commas.', ["awk -F, '{ print $1 }' people.csv"], SAMPLE.PEOPLE)],
    ],
    u12l3: [['Add up all the quantities', R('Add up column 2 of <code>sales.txt</code> with awk.', ["awk '{ s += $2 } END { print s }' sales.txt"], SAMPLE.SALES)]],
  };
  const EXTRA_QUIZ = {
    u7l1: [{ type: 'quiz', q: 'What is <code>nano</code>?', choices: ['A simple text editor that runs in the terminal', 'A file browser', 'A web browser', 'A programming language'], answer: 0 }],
    u7l2: [{ type: 'quiz', q: 'You run <code>./hello.sh</code> and get <b>Permission denied</b>. What fixes it?', choices: ['chmod +x hello.sh', 'sudo hello.sh', 'rm hello.sh', 'nano hello.sh'], answer: 0 }],
    u8l1: [{ type: 'quiz', q: 'What does the <code>;</code> do in <code>cd Documents; ls</code>?', choices: ['Runs cd, then ls, one after the other', 'Sends the output of cd into ls', 'Turns ls into a comment', 'Runs ls only if cd fails'], answer: 0 }],
    u8l2: [{ type: 'quiz', q: 'Which line asks <b>Color?</b> and stores the answer in <code>color</code>?', choices: ['read -p "Color? " color', 'read color "Color?"', 'echo "Color?" > color', 'color = read'], answer: 0 }],
    u8l3: [{ type: 'quiz', q: 'A script is run as <code>./a.sh x y z</code>. What is <code>$3</code>?', choices: ['z', 'y', '3', 'a.sh'], answer: 0 }],
    u9l1: [{ type: 'quiz', q: 'What does <code>false &amp;&amp; echo hi</code> print?', choices: ['Nothing', 'hi', 'false', 'An error'], answer: 0, explain: 'false always fails, so && skips the echo.' }],
    u9l2: [{ type: 'quiz', q: 'What does <code>fi</code> do?', choices: ['Ends an if block', 'Starts an if block', 'Means "file"', 'Repeats the test'], answer: 0 }],
    u9l3: [{ type: 'quiz', q: 'In an <code>if / elif / else</code>, how many branches run?', choices: ['Only the first one whose test succeeds', 'All of them', 'Every branch whose test succeeds', 'Always the last one'], answer: 0 }],
    u10l1: [{ type: 'quiz', q: 'What does <code>for f in *.txt</code> loop over?', choices: ['Every .txt file in the current directory', 'The text *.txt', 'Every file', 'Only the first .txt file'], answer: 0 }],
    u10l2: [{ type: 'quiz', q: 'When does a <code>while</code> loop stop?', choices: ['When its test fails', 'After 10 rounds', 'When it reaches done', 'Never'], answer: 0 }],
    u10t: [{ type: 'quiz', q: 'Why start a total at 0 before the loop?', choices: ['So the first round has a number to add to', 'Bash needs every variable set to 0', 'It makes the loop faster', 'It is not needed'], answer: 0 }],
    u11l1: [{ type: 'quiz', q: 'Which line defines a function called <code>greet</code>?', choices: ['greet() { echo hi; }', 'function: greet', 'def greet():', 'greet = { echo hi }'], answer: 0 }],
    u11l2: [{ type: 'quiz', q: 'What does <code>%-10s</code> do in printf?', choices: ['Prints text left-aligned in 10 spaces', 'Prints 10 copies', 'Prints a negative number', 'Cuts 10 letters off'], answer: 0 }],
    u12l1: [{ type: 'quiz', q: "What does <code>sed 's/a/b/'</code> turn the line <b>aaa</b> into?", choices: ['baa', 'bbb', 'aab', 'aaa'], answer: 0, explain: 'Without g, only the first match on each line changes.' }],
    u12l2: [{ type: 'quiz', q: "What does <code>awk '{ print $2 }'</code> print for the line <b>apples 3 1.50</b>?", choices: ['3', 'apples', '1.50', 'apples 3'], answer: 0 }],
  };
  for (const u of PART2) for (const l of u.lessons) {
    for (const [text, recall] of (RECALL2[l.id] || [])) {
      const st = (l.steps || []).find((x) => x.type === 'task' && x.goal.includes(text) && !x.recall);
      if (!st) throw new Error(`recall for ${l.id}: no task mentions ${text}`);
      st.recall = recall;
    }
    if (EXTRA_QUIZ[l.id]) l.steps.push(...EXTRA_QUIZ[l.id]);
  }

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
      Object.assign(F('Type the command that makes <code>tidy.sh</code> executable.', ['chmod +x tidy.sh', 'chmod u+x tidy.sh', 'chmod 755 tidy.sh', 'chmod a+x tidy.sh', 'chmod 744 tidy.sh', 'chmod 700 tidy.sh'], 'chmod with +x', { 'tidy.sh': '#!/bin/bash\necho tidy\n' }), { runnable: 'tidy.sh' }),
      F('Type the command that runs the executable script <code>tidy.sh</code> in this directory.', ['./tidy.sh', 'bash tidy.sh'], 'Dot, slash, then the file name.', { 'tidy.sh': { __file: '#!/bin/bash\necho tidy\n', mode: 'rwxr-xr-x' } }),
    ],
    'u8l1#3': [
      Q('Which line correctly sets <code>count</code> to 10?', ['count=10', 'count = 10', '$count=10', 'set count 10'], 0),
      Q('How do you <b>read</b> the value of the variable <code>city</code>?', ['$city', 'city', '%city%', '{city}'], 0),
    ],
    'u8q#1': [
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
    'u10m#3': [
      Q('What does <code>echo $((9 / 2))</code> print?', ['4', '4.5', '5', '9 / 2'], 0, 'Bash keeps only the whole number.'),
      Q('What does <code>echo $((10 % 4))</code> print?', ['2', '2.5', '0', '40'], 0, '% is the remainder: 10 is 4 + 4 with 2 left over.'),
    ],
    'u10m#8': [
      Q('After <code>n=10</code> and <code>n=$((n - 4))</code>, what is in <code>n</code>?', ['6', '10', '-4', 'n - 4'], 0),
      Q('Which line adds 1 to the number in <code>count</code>?', ['count=$((count + 1))', 'count + 1', 'count=count+1', '$count=$count+1'], 0),
    ],
    'u10t#5': [
      Q('A loop runs 4 times, and each time does <code>count=$((count + 1))</code>. If <code>count</code> started at 0, what is it now?', ['4', '1', '0', '5'], 0),
      Q('Where should <code>echo $total</code> go, to print the total just once?', ['After done, outside the loop', 'Inside the loop', 'Before the loop', 'It does not matter'], 0),
    ],
    'u10l3#7': [
      Q('What does <code>while read line; do echo "$line"; done &lt; f.txt</code> print?', ['Every line of f.txt', 'Only the first line', 'The word line', 'Nothing'], 0),
      Q('When does a <code>while read</code> loop stop?', ['When there are no more lines to read', 'After 10 lines', 'Never', 'When a line is empty'], 0),
    ],
    'u10l3#8': [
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
    'u12i#2': [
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
