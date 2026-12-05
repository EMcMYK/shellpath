/* ShellPath curriculum.
   Step types:
     learn     { title, body, example? }
     quiz      { q, choices, answer, explain? }
     fill      { q, answers, prompt? }                  type a command (not run)
     task      { goal, check(ctx), hint, answer }       run a command in the terminal
     challenge { story, goals:[{text, check}], ordered, hints }
   ctx passed to checks: { line, cmds:[{name,args}], code, out, sh }  */
(function (global) {
  'use strict';
  const HOME = '/home/learner';

  /* ---------- Worlds (starting file systems) ---------- */

  const SYSLOG = [
    'Nov 12 08:00:01 shellpath systemd[1]: Starting daily cleanup...',
    'Nov 12 08:00:02 shellpath systemd[1]: Finished daily cleanup.',
    'Nov 12 08:03:17 shellpath kernel: disk sda1 mounted read-write',
    'Nov 12 08:05:44 shellpath cron[311]: running backup job',
    'Nov 12 08:05:59 shellpath backup[902]: error: could not reach backup server',
    'Nov 12 08:06:10 shellpath backup[902]: retrying in 60 seconds',
    'Nov 12 08:07:10 shellpath backup[902]: connected to backup server',
    'Nov 12 08:12:31 shellpath sshd[1022]: Accepted login for learner',
    'Nov 12 08:15:02 shellpath kernel: disk sda1 is 81% full',
    'Nov 12 08:20:44 shellpath nginx[540]: started web server on port 80',
    'Nov 12 08:21:13 shellpath nginx[540]: ERROR page /old-page not found',
    'Nov 12 08:30:00 shellpath cron[311]: running hourly tasks',
    'Nov 12 08:34:12 shellpath wifi[220]: connected to network "home"',
    'Nov 12 08:40:51 shellpath printer[777]: error: paper jam in tray 2',
    'Nov 12 08:41:30 shellpath printer[777]: paper jam cleared',
    'Nov 12 08:45:00 shellpath kernel: CPU temperature normal',
    'Nov 12 08:52:19 shellpath nginx[540]: ERROR too many requests from 203.0.113.7',
    'Nov 12 09:00:00 shellpath cron[311]: running hourly tasks',
    'Nov 12 09:02:48 shellpath kernel: disk sdb1 connected (USB stick)',
    'Nov 12 09:10:05 shellpath sshd[1022]: session closed for learner',
    'Nov 12 09:14:37 shellpath updater[88]: 3 updates available',
    'Nov 12 09:20:11 shellpath updater[88]: updates installed',
    'Nov 12 09:30:00 shellpath cron[311]: running hourly tasks',
    'Nov 12 09:41:00 shellpath systemd[1]: all systems ok',
  ].join('\n') + '\n';

  const BASE_HOME = () => ({
    'notes.txt': 'Things to remember:\n- The terminal is just another way to talk to the computer.\n- Every command is a tiny program.\n- Practice a little every day.\n',
    'todo.txt': 'water the plants\nlearn the ls command\nbuy coffee\ncall grandma\nfinish the Linux course\n',
    Documents: {
      'letter.txt': 'Dear future me,\n\nI hope you know your way around the terminal by now.\n\nLove,\nPast me\n',
      recipes: {
        'pancakes.txt': 'PANCAKES\n2 eggs\n1 cup flour\n1 cup milk\na pinch of salt\n',
        'soup.txt': 'TOMATO SOUP\n6 tomatoes\n1 onion\n2 cups of water\nsalt and pepper\n',
      },
    },
    Pictures: { 'cat.jpg': '(image data)\n', 'beach.png': '(image data)\n', 'mountain.jpg': '(image data)\n' },
    projects: {
      'README.md': '# My projects\nA place for things I am building.\n',
      website: { 'index.html': '<h1>Hello, world</h1>\n', 'style.css': 'h1 { color: teal; }\n' },
    },
    '.secret': 'You found a hidden file! Names that start with a dot are hidden from plain ls.\n',
    '.bashrc': '# settings for your shell\nalias ll="ls -l"\n',
  });

  function merge(a, b) {
    for (const [k, v] of Object.entries(b)) {
      if (v && typeof v === 'object' && !('__file' in v) && !('__dir' in v) && a[k] && typeof a[k] === 'object' && !('__file' in a[k])) merge(a[k], v);
      else a[k] = v;
    }
    return a;
  }

  // Build a whole machine. extraHome is merged into /home/learner, extraRoot into /.
  function world(extraHome, extraRoot) {
    const spec = {
      home: { learner: merge(BASE_HOME(), extraHome || {}) },
      etc: {
        hostname: 'shellpath\n',
        passwd: 'root:x:0:0:root:/root:/bin/bash\nlearner:x:1000:1000:Learner:/home/learner:/bin/bash\n',
        shadow: { __file: 'root:$6$hidden:19000:0:99999:7:::\nlearner:$6$hidden:19000:0:99999:7:::\n', mode: 'rw-------' },
        'os-release': 'NAME="ShellPath Linux"\nVERSION="1.0"\n',
      },
      var: { log: { syslog: SYSLOG } },
      tmp: { __dir: true, mode: 'rwxrwxrwx', children: {} },
      usr: { bin: {}, share: {} },
      root: { __dir: true, mode: 'rwx------', children: { 'root-only.txt': 'Only root can read this.\n' } },
    };
    return merge(spec, extraRoot || {});
  }

  /* ---------- Check helpers ---------- */

  const norm = (p, sh) => sh.fs.norm(p, sh.cwd);
  const ranAny = (name, pred) => (c) => c.cmds.some((x) => x.name === name && (!pred || pred(x.args, c)));
  const ran = (name, pred) => (c) => c.code === 0 && ranAny(name, pred)(c);
  const argEnds = (s) => (args) => args.some((a) => a.replace(/\/$/, '').endsWith(s));
  const hasFlag = (letter) => (args) => args.some((a) => /^-[a-zA-Z]+$/.test(a) && a.includes(letter));
  const cwdIs = (p) => (c) => c.sh.cwd === p;
  const node = (c, p) => c.sh.fs.get(c.sh.fs.norm(p, HOME));
  const exists = (p) => (c) => !!node(c, p);
  const gone = (p) => (c) => !node(c, p);
  const isDir = (p) => (c) => { const n = node(c, p); return !!n && n.type === 'dir'; };
  const fileHas = (p, ...words) => (c) => { const n = node(c, p); return !!n && n.type === 'file' && words.every((w) => n.content.toLowerCase().includes(w.toLowerCase())); };
  const outHas = (s) => (c) => c.out.toLowerCase().includes(s.toLowerCase());
  const piped = (...names) => (c) => c.line.includes('|') && names.every((n) => c.cmds.some((x) => x.name === n));
  const and = (...fs) => (c) => fs.every((f) => f(c));
  const countIs = (n) => (args) => {
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-n' && parseInt(args[i + 1], 10) === n) return true;
      if (a === '-n' + n || a === '-' + n) return true;
    }
    return false;
  };
  // uniq -c style output with exactly these counts
  const counted = (want) => (c) => {
    const got = {};
    for (const l of c.out.split('\n')) { const m = /^\s*(\d+)\s+(\S+)\s*$/.exec(l); if (m) got[m[2]] = parseInt(m[1], 10); }
    return Object.keys(want).every((k) => got[k] === want[k]) && Object.keys(got).length === Object.keys(want).length;
  };
  const dirCount = (p, re) => (c) => { const n = node(c, p); return n && n.type === 'dir' ? Object.keys(n.children).filter((k) => re.test(k)).length : 0; };

  /* ---------- Access log for the detective challenge ---------- */
  const ACCESS = (() => {
    const rows = [
      ['198.51.100.23', '/', 200], ['203.0.113.7', '/login', 200], ['192.0.2.44', '/about', 200],
      ['203.0.113.7', '/admin', 404], ['203.0.113.7', '/wp-admin', 404], ['198.51.100.8', '/', 200],
      ['192.0.2.44', '/shop', 200], ['203.0.113.7', '/.env', 404], ['198.51.100.23', '/blog', 200],
      ['203.0.113.7', '/backup.zip', 404], ['198.51.100.23', '/old-page', 404], ['192.0.2.44', '/contact', 200],
      ['203.0.113.7', '/admin/login', 404], ['198.51.100.8', '/shop', 200], ['203.0.113.7', '/login', 401],
      ['198.51.100.23', '/about', 200], ['192.0.2.44', '/', 200], ['203.0.113.7', '/login', 401],
      ['198.51.100.8', '/blog', 200], ['203.0.113.7', '/login', 200], ['198.51.100.23', '/shop', 200],
    ];
    return rows.map(([ip, path, st], i) => `${ip} - - [12/Nov/2026:10:${String(i * 2 + 1).padStart(2, '0')}:07] "GET ${path} HTTP/1.1" ${st}`).join('\n') + '\n';
  })();
  const ACCESS_404 = ACCESS.split('\n').filter((l) => / 404$/.test(l)).length; // 7
  const TOP_IP = '203.0.113.7';

  const CLUES = Array.from({ length: 200 }, (_, i) => `line ${i + 1}: nothing to see here, keep scrolling...`).join('\n') +
    '\nCLUE 2: the next clue is in the hidden directory /tmp/.vault, in a file called code.txt\n';

  const LAUNCH = '#!/bin/bash\n# Rocket launcher. Needs fuel.txt in this directory.\necho "Checking fuel..."\ncat fuel.txt\necho "3... 2... 1... LIFTOFF!"\n';

  /* ---------- Units ---------- */

  const UNITS = [
    {
      id: 'u1', title: 'First Steps', color: 'u1',
      desc: 'Meet the terminal and type your first commands.',
      cmds: ['whoami', 'echo', 'pwd', 'ls', 'clear'],
      lessons: [
        {
          id: 'u1l1', title: 'Hello, terminal', world: () => world(),
          steps: [
            { type: 'learn', title: 'This is a terminal', body: '<p>A <b>terminal</b> is a window where you control the computer by typing instead of clicking. You type a <b>command</b>, press <kbd>Enter</kbd>, and the computer replies with text.</p><p>Programmers, scientists and system administrators use it every day because it is fast and precise. You are going to learn it one small step at a time.</p>' },
            { type: 'learn', title: 'Reading the prompt', body: '<p>When the terminal is ready for you, it shows a <b>prompt</b>. Yours looks like this:</p>', example: 'learner@shellpath:~$', explainParts: [['learner', 'your username'], ['shellpath', 'the computer\'s name'], ['~', 'where you are: your home folder'], ['$', 'ready for your command']] },
            { type: 'quiz', q: 'In the prompt <code>learner@shellpath:~$</code>, what is <code>learner</code>?', choices: ['Your username', 'The computer\'s name', 'A command', 'A folder'], answer: 0, explain: 'The part before the @ is the user you are logged in as.' },
            { type: 'task', goal: 'Ask the computer who you are. Type <code>whoami</code> and press <kbd>Enter</kbd>.', check: ran('whoami'), hint: 'Type the letters w h o a m i with no spaces, then press Enter.', answer: 'whoami', recall: { q: "Which command prints the username you are logged in as?", answers: ["whoami"] } },
            { type: 'learn', title: 'Commands and arguments', body: '<p>Most commands take extra words called <b>arguments</b>. They tell the command what to work on.</p><p>In <code>echo hello there</code>, <code>echo</code> is the command and <code>hello</code> and <code>there</code> are arguments. <code>echo</code> simply prints its arguments back to you.</p>' },
            { type: 'task', goal: 'Make the computer say hello. Run <code>echo hello</code>.', check: ran('echo', (a) => a.join(' ').toLowerCase().includes('hello')), hint: 'Type echo, a space, then hello.', answer: 'echo hello', recall: { q: "Print the word <b>hi</b> to the screen.", answers: ["echo hi"] } },
            { type: 'fill', q: 'Use <code>echo</code> to print the words <b>I love Linux</b>. Type the whole command.', answers: ['echo I love Linux'], hint: 'echo, a space, then the words you want printed.' },
            { type: 'task', goal: 'The screen is getting busy. Run <code>clear</code> to wipe it. You can also press <kbd>Ctrl</kbd>+<kbd>L</kbd>.', check: ran('clear'), hint: 'Just type clear and press Enter.', answer: 'clear', recall: { q: "Wipe the terminal screen clean.", answers: ["clear"] } },
          ],
        },
        {
          id: 'u1l2', title: 'Where am I?', world: () => world(),
          steps: [
            { type: 'learn', title: 'Folders inside folders', body: '<p>Files in Linux live in folders, which Linux people call <b>directories</b>. Directories can hold other directories, so they form a tree.</p><p>The very top of the tree is called the <b>root</b> and is written as a single slash: <code>/</code>.</p>', example: '/\n├── etc\n├── home\n│   └── learner   ← you live here\n├── tmp\n└── var' },
            { type: 'learn', title: 'pwd: print working directory', body: '<p>The directory you are in right now is your <b>working directory</b>. The <code>pwd</code> command prints it.</p>' },
            { type: 'task', goal: 'Find out where you are. Run <code>pwd</code>.', check: ran('pwd'), hint: 'Three letters: p w d.', answer: 'pwd', recall: { q: "Print the directory you are in right now.", answers: ["pwd"] } },
            { type: 'quiz', noReview: true, q: 'What did <code>pwd</code> print?', choices: ['/home/learner', '/', '/learner/home', 'learner@shellpath'], answer: 0, explain: '/home/learner is your home directory. The ~ in the prompt is short for it.' },
            { type: 'learn', title: 'ls: list', body: '<p><code>ls</code> lists what is inside a directory. Directories show up in <span class="t-dir">cyan</span> and ordinary files in plain text.</p>' },
            { type: 'task', goal: 'See what is in your home directory. Run <code>ls</code>.', check: ran('ls'), hint: 'Lowercase L, then s.', answer: 'ls' },
            { type: 'quiz', q: 'Which of these in your home directory is a <b>directory</b>?', choices: ['notes.txt', 'Documents', 'todo.txt', 'whoami'], answer: 1, explain: 'Documents was shown in cyan, which marks a directory.' },
            { type: 'task', goal: 'Peek inside a directory without going there. Run <code>ls Documents</code>.', check: ran('ls', argEnds('Documents')), hint: 'ls, a space, then the directory name. Capital D matters: Linux names are case-sensitive.', answer: 'ls Documents', recall: { q: "You are in your home directory, which contains a <code>Pictures</code> directory. List what is inside it without going there.", answers: ["ls Pictures", "ls Pictures/"] } },
          ],
        },
        {
          id: 'u1c', title: 'Look around', challenge: true, world: () => world(),
          story: 'A friend just gave you an account on their Linux machine. Have a look around before you touch anything.',
          goals: [
            { text: 'Print your username', check: ran('whoami') },
            { text: 'Print the directory you are in', check: ran('pwd') },
            { text: 'List what is inside <code>Pictures</code>', check: ran('ls', argEnds('Pictures')) },
            { text: 'List what is inside <code>projects</code>', check: ran('ls', argEnds('projects')) },
          ],
          hints: ['whoami tells you your username.', 'pwd prints the working directory.', 'ls followed by a directory name lists that directory: ls Pictures'],
        },
      ],
    },

    {
      id: 'u2', title: 'Getting Around', color: 'u2',
      desc: 'Move between directories and learn how paths work.',
      cmds: ['cd', '..', '~', '/', 'ls -a', 'ls -l'],
      lessons: [
        {
          id: 'u2l1', title: 'Changing directories', world: () => world(),
          steps: [
            { type: 'learn', title: 'cd: change directory', body: '<p><code>cd</code> moves you into another directory. <code>cd Documents</code> takes you into Documents.</p><p>Watch the prompt: the <code>~</code> will change to <code>~/Documents</code>.</p>' },
            { type: 'task', goal: 'Move into your Documents directory.', check: cwdIs(HOME + '/Documents'), hint: 'cd, a space, then Documents.', answer: 'cd Documents', recall: { q: "You are in your home directory, which contains a directory called <code>projects</code>. Move into it.", answers: ["cd projects", "cd projects/"] } },
            { type: 'task', goal: 'Now list what is in here.', check: and(ran('ls'), cwdIs(HOME + '/Documents')), hint: 'You know this one: two letters.', answer: 'ls' },
            { type: 'learn', title: 'Going back up', body: '<p>Two dots, <code>..</code>, always mean <b>the directory above this one</b> (its parent).</p><p><code>cd ..</code> moves you up one level.</p>' },
            { type: 'task', goal: 'Go back up to your home directory with <code>cd ..</code>', check: cwdIs(HOME), hint: 'cd, a space, then two dots.', answer: 'cd ..', recall: { q: "Move up one level, to the parent directory.", answers: ["cd ..", "cd ../"] } },
            { type: 'quiz', q: 'You are in <code>/home/learner/Documents/recipes</code>. Where does <code>cd ..</code> take you?', choices: ['/home/learner/Documents', '/home/learner', '/', 'Nowhere, it is an error'], answer: 0 },
            { type: 'learn', title: 'Several steps at once', body: '<p>You can go through several directories in one go by joining their names with <code>/</code>:</p>', example: 'cd Documents/recipes' },
            { type: 'task', goal: 'Go straight into <code>Documents/recipes</code> with one command.', check: cwdIs(HOME + '/Documents/recipes'), hint: 'cd Documents/recipes', answer: 'cd Documents/recipes' },
            { type: 'learn', title: 'There is no place like home', body: '<p>Lost? <code>cd</code> on its own always takes you home. So does <code>cd ~</code>, because <code>~</code> is short for your home directory.</p>' },
            { type: 'task', goal: 'Go home in one command.', check: and(ranAny('cd'), cwdIs(HOME)), hint: 'Just type cd and press Enter.', answer: 'cd', recall: { q: "Go straight back to your home directory.", answers: ["cd", "cd ~", "cd ~/", "cd /home/learner", "cd $HOME"] } },
          ],
        },
        {
          id: 'u2l2', title: 'Paths', world: () => world(),
          steps: [
            { type: 'learn', title: 'Two kinds of path', body: '<p>A <b>path</b> is the address of a file or directory.</p><ul><li>An <b>absolute path</b> starts with <code>/</code> and works from anywhere: <code>/home/learner/Documents</code></li><li>A <b>relative path</b> starts from where you are now: <code>Documents</code> or <code>../Pictures</code></li></ul>' },
            { type: 'quiz', q: 'Which of these is an <b>absolute</b> path?', choices: ['/etc/hostname', 'Documents/letter.txt', '../Pictures', 'recipes'], answer: 0, explain: 'Absolute paths begin with /, the root of the tree.' },
            { type: 'task', goal: 'Jump to the system settings directory using its absolute path: <code>cd /etc</code>', check: cwdIs('/etc'), hint: 'cd /etc', answer: 'cd /etc', recall: { q: "Go to the <code>/var/log</code> directory using its absolute path.", answers: ["cd /var/log", "cd /var/log/"] } },
            { type: 'task', goal: 'List what is in <code>/etc</code>.', check: and(ran('ls'), cwdIs('/etc')), hint: 'ls', answer: 'ls' },
            { type: 'task', goal: 'Without moving, list the log files in <code>/var/log</code>.', check: ran('ls', argEnds('/var/log')), hint: 'Give ls the absolute path.', answer: 'ls /var/log' },
            { type: 'task', goal: 'Go to your Pictures directory with one command, from right here.', check: cwdIs(HOME + '/Pictures'), hint: 'Start the path with ~ or /home/learner.', answer: 'cd ~/Pictures' },
            { type: 'quiz', q: 'You are in <code>/home/learner/Pictures</code>. Which command takes you to <code>/home/learner/Documents</code>?', choices: ['cd ../Documents', 'cd Documents', 'cd /Documents', 'cd ..Documents'], answer: 0, explain: '.. goes up to /home/learner, then /Documents goes down into Documents.' },
            { type: 'fill', q: 'Type a command that takes you to the <b>root</b> directory, the very top of the tree.', answers: ['cd /'], hint: 'Use cd. The root directory is written as a single slash.' },
          ],
        },
        {
          id: 'u2l3', title: 'Hidden files', world: () => world(),
          steps: [
            { type: 'learn', title: 'Options change behavior', body: '<p>Commands accept <b>options</b> (also called flags) that start with a dash. They change what the command does.</p><p><code>ls -a</code> lists <b>all</b> files, including hidden ones.</p>' },
            { type: 'task', goal: 'List everything in your home directory, hidden files included.', check: ran('ls', hasFlag('a')), hint: 'ls, a space, a dash, then a.', answer: 'ls -a', recall: { q: "List everything in the current directory, hidden files included.", answers: ["ls -a", "ls -la", "ls -al", "ls -A"] } },
            { type: 'learn', title: 'Dotfiles', body: '<p>Names that start with a dot, like <code>.bashrc</code>, are <b>hidden</b>. They usually hold settings, so they are kept out of the way.</p><p>You also saw <code>.</code> (this directory) and <code>..</code> (the parent).</p>' },
            { type: 'quiz', q: 'Why didn\'t <code>.secret</code> show up with a plain <code>ls</code>?', choices: ['Names starting with a dot are hidden', 'The file is empty', 'It is a directory', 'You are not allowed to see it'], answer: 0 },
            { type: 'task', goal: 'Now try the <b>long</b> listing: <code>ls -l</code>', check: ran('ls', hasFlag('l')), hint: 'That is a lowercase L, not the number one.', answer: 'ls -l' },
            { type: 'learn', title: 'Reading ls -l', body: '<p>Each line of <code>ls -l</code> tells you a lot:</p>', example: 'drwxr-xr-x 1 learner learner  4096 Nov 12 09:41 Documents\n-rw-r--r-- 1 learner learner   146 Nov 12 09:41 notes.txt', explainParts: [['d or -', 'd means directory, - means file'], ['rwxr-xr-x', 'permissions (Unit 6)'], ['learner', 'who owns it'], ['146', 'size in bytes'], ['Nov 12 09:41', 'when it last changed']] },
            { type: 'task', goal: 'Options can be combined. Run <code>ls -la</code> for a long listing of everything.', check: ran('ls', (a) => hasFlag('l')(a) && hasFlag('a')(a)), hint: 'ls -la is the same as ls -l -a.', answer: 'ls -la', recall: { q: "Show a long listing of every file here, hidden ones too.", answers: ["ls -la", "ls -al", "ls -l -a", "ls -a -l"] } },
            { type: 'quiz', q: 'In <code>ls -l</code> output, what does a line starting with <code>d</code> mean?', choices: ['It is a directory', 'It was deleted', 'It is a document', 'It is disabled'], answer: 0 },
          ],
        },
        {
          id: 'u2c', title: 'The hidden attic', challenge: true,
          world: () => world({
            '.attic': {
              'dust.txt': 'Achoo!\n',
              boxes: {
                'box-of-socks': { 'sock.txt': 'Just one sock. Where is the other one?\n' },
                'box-of-letters': { 'letter-1942.txt': 'If you are reading this, you found the attic. Well done, explorer.\n' },
                'box-of-cables': {},
              },
            },
          }),
          story: 'Rumor has it there is a hidden attic somewhere in your home directory. Inside, among the boxes, is a box of old letters.',
          ordered: true,
          goals: [
            { text: 'Go into the hidden attic', check: (c) => c.sh.cwd.startsWith(HOME + '/.attic') },
            { text: 'Find the box of letters and go inside it', check: cwdIs(HOME + '/.attic/boxes/box-of-letters') },
            { text: 'Print the full path of where you are', check: and(ran('pwd'), cwdIs(HOME + '/.attic/boxes/box-of-letters')) },
            { text: 'Go back home', check: cwdIs(HOME) },
          ],
          hints: ['Hidden names start with a dot. Use ls -a to see them.', 'cd .attic, then look around with ls.', 'Remember, cd on its own takes you home.'],
        },
      ],
    },

    {
      id: 'u3', title: 'Reading Files', color: 'u3',
      desc: 'Look inside files with cat, head, tail and wc.',
      cmds: ['cat', 'head', 'tail', 'wc', 'Tab'],
      lessons: [
        {
          id: 'u3l1', title: 'cat', world: () => world(),
          steps: [
            { type: 'learn', title: 'cat: show a file', body: '<p><code>cat</code> prints a file\'s contents to the screen. The name is short for <b>concatenate</b>, because it can also join files together.</p>' },
            { type: 'task', goal: 'Read your notes: <code>cat notes.txt</code>', check: ran('cat', argEnds('notes.txt')), hint: 'cat, a space, then notes.txt', answer: 'cat notes.txt', recall: { q: "The file <code>todo.txt</code> is in your current directory. Print its contents.", answers: ["cat todo.txt"] } },
            { type: 'task', goal: 'Read the letter in Documents without going there.', check: ran('cat', argEnds('letter.txt')), hint: 'Give cat the path: Documents/letter.txt', answer: 'cat Documents/letter.txt' },
            { type: 'quiz', q: 'What does <code>cat todo.txt</code> do?', choices: ['Prints what is in todo.txt', 'Deletes todo.txt', 'Creates todo.txt', 'Opens todo.txt in an editor'], answer: 0 },
            { type: 'learn', title: 'Tab saves typing', body: '<p>Typing long names is slow and easy to get wrong. Type the first few letters and press <kbd>Tab</kbd>: the terminal finishes the name for you.</p><p>If several names match, press <kbd>Tab</kbd> again to see them all.</p>', example: 'cat Doc⇥  →  cat Documents/' },
            { type: 'task', goal: 'Use <kbd>Tab</kbd> to help you read <code>Documents/recipes/pancakes.txt</code>.', check: ran('cat', argEnds('pancakes.txt')), hint: 'Type cat Doc, press Tab, type re, press Tab, type p, press Tab.', answer: 'cat Documents/recipes/pancakes.txt' },
            { type: 'task', goal: 'Join both recipes in one go: give <code>cat</code> two files.', check: ran('cat', (a) => a.filter((x) => /(pancakes|soup)\.txt$/.test(x)).length >= 2), hint: 'Put both paths after cat, separated by a space.', answer: 'cat Documents/recipes/pancakes.txt Documents/recipes/soup.txt' },
          ],
        },
        {
          id: 'u3l2', title: 'head and tail', world: () => world(),
          steps: [
            { type: 'learn', title: 'Long files', body: '<p>Some files have thousands of lines. Log files, where programs write down what they did, are like that.</p><p><code>head</code> shows the first 10 lines of a file. <code>tail</code> shows the last 10.</p>' },
            { type: 'task', goal: 'Show the start of the system log, <code>/var/log/syslog</code>.', check: ran('head', argEnds('syslog')), hint: 'head /var/log/syslog', answer: 'head /var/log/syslog' },
            { type: 'task', goal: 'Now show the end of the same file.', check: ran('tail', argEnds('syslog')), hint: 'Swap head for tail.', answer: 'tail /var/log/syslog', recall: { q: "Show the last 10 lines of <code>/var/log/syslog</code>.", answers: ["tail /var/log/syslog", "tail -n 10 /var/log/syslog", "tail -10 /var/log/syslog"] } },
            { type: 'learn', title: 'Choose how many', body: '<p>Add <code>-n</code> and a number to choose how many lines you get.</p>', example: 'tail -n 3 /var/log/syslog' },
            { type: 'task', goal: 'Show only the <b>first 3</b> lines of <code>/var/log/syslog</code>.', check: ran('head', (a) => countIs(3)(a) && argEnds('syslog')(a)), hint: 'head -n 3 then the file.', answer: 'head -n 3 /var/log/syslog', recall: { q: "<code>notes.txt</code> is in your current directory. Show only its first 5 lines.", answers: ["head -n 5 notes.txt", "head -5 notes.txt", "head -n5 notes.txt"] } },
            { type: 'quiz', q: 'Logs add new lines at the bottom. Which command shows the <b>most recent</b> entries?', choices: ['tail', 'head', 'pwd', 'ls -a'], answer: 0 },
            { type: 'fill', q: 'Type the command that shows the last 2 lines of <code>todo.txt</code>.', answers: ['tail -n 2 todo.txt', 'tail -2 todo.txt', 'tail -n2 todo.txt'], hint: 'tail -n NUMBER FILE' },
          ],
        },
        {
          id: 'u3l3', title: 'Counting with wc', world: () => world(),
          steps: [
            { type: 'learn', title: 'wc: word count', body: '<p><code>wc</code> counts the <b>lines</b>, <b>words</b> and <b>characters</b> in a file, in that order.</p>' },
            { type: 'task', goal: 'Count everything in <code>todo.txt</code>.', check: ran('wc', argEnds('todo.txt')), hint: 'wc todo.txt', answer: 'wc todo.txt' },
            { type: 'quiz', q: '<code>wc todo.txt</code> printed <code>5 15 86 todo.txt</code>. How many <b>lines</b> does it have?', choices: ['5', '15', '86', '1'], answer: 0, explain: 'Lines come first, then words, then characters.' },
            { type: 'learn', title: 'Just the lines', body: '<p><code>wc -l</code> prints only the number of lines. It is one of the most used commands in Linux.</p>' },
            { type: 'task', goal: 'Count the lines in <code>/var/log/syslog</code>.', check: ran('wc', (a) => hasFlag('l')(a) && argEnds('syslog')(a)), hint: 'wc -l /var/log/syslog', answer: 'wc -l /var/log/syslog', recall: { q: "<code>notes.txt</code> is in your current directory. Count just its lines.", answers: ["wc -l notes.txt"] } },
            { type: 'quiz', noReview: true, q: 'How many lines does <code>/var/log/syslog</code> have?', choices: ['24', '10', '100', '3'], answer: 0 },
          ],
        },
        {
          id: 'u3c', title: 'Follow the clues', challenge: true,
          world: () => world(
            { 'clue1.txt': 'Good start, detective.\nThe next clue is on the very LAST line of /var/log/clues.log\nIt is a long file. You do not want to read all of it.\n' },
            { var: { log: { 'clues.log': CLUES } }, tmp: { __dir: true, mode: 'rwxrwxrwx', children: { '.vault': { 'code.txt': 'CLUE 3: You made it! The password is: penguin\nSay it out loud with echo.\n' } } } },
          ),
          story: 'Someone left a trail of clues on this machine. The first one is in your home directory, in clue1.txt.',
          ordered: true,
          goals: [
            { text: 'Read <code>clue1.txt</code>', check: ran('cat', argEnds('clue1.txt')) },
            { text: 'Read the last line of <code>/var/log/clues.log</code>', check: (c) => c.code === 0 && ranAny('tail', argEnds('clues.log'))(c) },
            { text: 'Open the file the second clue points to', check: ran('cat', argEnds('code.txt')) },
            { text: 'Say the password with <code>echo</code>', check: ran('echo', (a) => a.join(' ').toLowerCase().includes('penguin')) },
          ],
          hints: ['cat clue1.txt', 'tail shows the end of a file. tail -n 1 shows just the last line.', 'Hidden directories start with a dot. Use the full path: cat /tmp/.vault/code.txt'],
        },
      ],
    },

    {
      id: 'u4', title: 'Making Things', color: 'u4',
      desc: 'Create, copy, move and delete files and directories.',
      cmds: ['mkdir', 'touch', '>', '>>', 'cp', 'mv', 'rm', '*'],
      lessons: [
        {
          id: 'u4l1', title: 'mkdir and touch', world: () => world(),
          steps: [
            { type: 'learn', title: 'mkdir: make directory', body: '<p><code>mkdir</code> makes a new, empty directory.</p>' },
            { type: 'task', goal: 'Make a directory called <code>games</code>.', check: isDir(HOME + '/games'), hint: 'mkdir games', answer: 'mkdir games', recall: { q: "Make a new directory called <code>music</code>.", answers: ["mkdir music"] } },
            { type: 'learn', title: 'touch: make an empty file', body: '<p><code>touch</code> creates an empty file. If the file already exists, it only updates the time it was last changed.</p>' },
            { type: 'task', goal: 'Create an empty file called <code>chess.txt</code> inside <code>games</code>.', check: exists(HOME + '/games/chess.txt'), hint: 'touch games/chess.txt', answer: 'touch games/chess.txt', recall: { q: "Create an empty file called <code>ideas.txt</code>.", answers: ["touch ideas.txt"] } },
            { type: 'task', goal: 'Check it worked: list the <code>games</code> directory.', check: ran('ls', argEnds('games')), hint: 'ls games', answer: 'ls games' },
            { type: 'learn', title: 'Many levels at once', body: '<p>Need directories inside directories? <code>mkdir -p</code> makes every missing directory along the path.</p>', example: 'mkdir -p school/2026/math' },
            { type: 'task', goal: 'Make <code>school/2026/math</code> in one command.', check: isDir(HOME + '/school/2026/math'), hint: 'mkdir -p school/2026/math', answer: 'mkdir -p school/2026/math', recall: { q: "Make <code>a/b/c</code> in one command, creating the missing parent directories too.", answers: ["mkdir -p a/b/c"] } },
            { type: 'quiz', q: 'What does <code>touch notes.txt</code> do when <code>notes.txt</code> already exists?', choices: ['Updates its time and keeps the contents', 'Empties the file', 'Shows an error', 'Makes a copy'], answer: 0 },
            { type: 'learn', title: 'Spaces in names', body: '<p>Spaces separate arguments, so <code>mkdir my games</code> makes <b>two</b> directories: <code>my</code> and <code>games</code>.</p><p>Use quotes, <code>mkdir "my games"</code>, or better, avoid spaces: <code>my-games</code>.</p>' },
            { type: 'quiz', q: 'How many directories does <code>mkdir red blue green</code> create?', choices: ['3', '1', '0, it is an error', '2'], answer: 0 },
          ],
        },
        {
          id: 'u4l2', title: 'Writing with echo', world: () => world(),
          steps: [
            { type: 'learn', title: '> sends output to a file', body: '<p>Normally a command prints to the screen. Add <code>&gt;</code> and a file name, and the output goes into that file instead.</p><p><code>echo milk &gt; shopping.txt</code> creates <code>shopping.txt</code> containing <code>milk</code>.</p><p class="warn"><code>&gt;</code> <b>replaces</b> whatever was in the file before.</p>' },
            { type: 'task', goal: 'Start a shopping list: put <code>milk</code> into <code>shopping.txt</code>.', check: fileHas(HOME + '/shopping.txt', 'milk'), hint: 'echo milk > shopping.txt', answer: 'echo milk > shopping.txt', recall: { q: "Write the word <b>hello</b> into <code>greeting.txt</code>, replacing anything already in it.", answers: ["echo hello > greeting.txt"] } },
            { type: 'learn', title: '>> adds to the end', body: '<p><code>&gt;&gt;</code> appends: it adds the output to the end of the file and keeps what was already there.</p>' },
            { type: 'task', goal: 'Add <code>eggs</code> to the end of <code>shopping.txt</code>.', check: fileHas(HOME + '/shopping.txt', 'milk', 'eggs'), hint: 'echo eggs >> shopping.txt (two arrows!)', answer: 'echo eggs >> shopping.txt', recall: { q: "Add the line <b>bread</b> to the end of <code>shopping.txt</code>, keeping what is there.", answers: ["echo bread >> shopping.txt"] } },
            { type: 'task', goal: 'Read your shopping list.', check: ran('cat', argEnds('shopping.txt')), hint: 'cat shopping.txt', answer: 'cat shopping.txt' },
            { type: 'quiz', q: '<code>shopping.txt</code> contains milk and eggs. You run <code>echo bread &gt; shopping.txt</code>. What is in the file now?', choices: ['Only bread', 'milk, eggs and bread', 'milk and eggs', 'Nothing'], answer: 0, explain: 'A single > replaces the whole file.' },
            { type: 'task', goal: 'Any command\'s output can go to a file. Save a list of your home directory into <code>files.txt</code>.', check: fileHas(HOME + '/files.txt', 'notes.txt'), hint: 'ls > files.txt', answer: 'ls > files.txt' },
            { type: 'fill', q: 'Type the command that adds the line <b>call mom</b> to the end of <code>todo.txt</code>.', answers: ['echo call mom >> todo.txt'], hint: 'echo the text, then two arrows (>>) and the file name.' },
          ],
        },
        {
          id: 'u4l3', title: 'Copy, move, rename', world: () => world(),
          steps: [
            { type: 'learn', title: 'cp: copy', body: '<p><code>cp SOURCE DESTINATION</code> copies a file.</p>', example: 'cp notes.txt notes-backup.txt' },
            { type: 'task', goal: 'Make a backup copy of <code>notes.txt</code> called <code>notes-backup.txt</code>.', check: and(exists(HOME + '/notes.txt'), exists(HOME + '/notes-backup.txt')), hint: 'cp notes.txt notes-backup.txt', answer: 'cp notes.txt notes-backup.txt', recall: { q: "<code>todo.txt</code> is in your current directory. Copy it to a new file called <code>todo-old.txt</code>.", answers: ["cp todo.txt todo-old.txt"] } },
            { type: 'learn', title: 'mv: move and rename', body: '<p><code>mv</code> moves a file. If you "move" a file to a new name in the same place, you have renamed it. Linux has no separate rename command.</p>' },
            { type: 'task', goal: 'Rename <code>notes-backup.txt</code> to <code>old-notes.txt</code>.', check: and(exists(HOME + '/old-notes.txt'), gone(HOME + '/notes-backup.txt')), hint: 'mv notes-backup.txt old-notes.txt', answer: 'mv notes-backup.txt old-notes.txt', recall: { q: "<code>draft.txt</code> is in your current directory. Rename it to <code>final.txt</code>.", answers: ["mv draft.txt final.txt"], setup: { 'draft.txt': 'first draft\n' } } },
            { type: 'task', goal: 'Move <code>old-notes.txt</code> into the <code>Documents</code> directory.', check: and(exists(HOME + '/Documents/old-notes.txt'), gone(HOME + '/old-notes.txt')), hint: 'When the destination is a directory, the file goes inside it.', answer: 'mv old-notes.txt Documents' },
            { type: 'learn', title: 'Wildcards', body: '<p>The star <code>*</code> matches any characters. <code>*.jpg</code> means "every name ending in .jpg".</p><p>The shell swaps the pattern for the matching names before the command runs, so it works with any command.</p>', example: 'ls Pictures/*.jpg\nPictures/cat.jpg  Pictures/mountain.jpg' },
            { type: 'quiz', q: 'Which names does <code>*.txt</code> match?', choices: ['notes.txt and todo.txt', 'Only a file literally called *.txt', 'txt.md', 'Every file'], answer: 0 },
            { type: 'task', goal: 'Copy every <code>.txt</code> file in your home directory into <code>Documents</code> with one command.', check: and(exists(HOME + '/Documents/notes.txt'), exists(HOME + '/Documents/todo.txt')), hint: 'cp *.txt Documents', answer: 'cp *.txt Documents', recall: { q: "Your current directory has some <code>.jpg</code> files and a <code>Pictures</code> directory. Copy every <code>.jpg</code> file into <code>Pictures</code> in one command.", answers: ["cp *.jpg Pictures", "cp *.jpg Pictures/"], setup: { 'cat.jpg': '(image)\n', 'dog.jpg': '(image)\n' } } },
            { type: 'learn', title: 'Copying directories', body: '<p>To copy a directory and everything in it, add <code>-r</code> (recursive).</p>' },
            { type: 'task', goal: 'Copy the <code>projects</code> directory to <code>projects-copy</code>.', check: isDir(HOME + '/projects-copy/website'), hint: 'cp -r projects projects-copy', answer: 'cp -r projects projects-copy', recall: { q: "Your current directory contains a directory called <code>photos</code>. Copy it, and everything in it, to <code>backup</code>.", answers: ["cp -r photos backup", "cp -R photos backup"], setup: { photos: { 'a.jpg': '(image)\n', 'b.jpg': '(image)\n' } } } },
          ],
        },
        {
          id: 'u4l4', title: 'Deleting',
          world: () => world({ 'junk.txt': 'nothing useful\n', 'temp.txt': 'scratch\n', 'trash.log': 'old log\n', 'old-stuff': { 'a.txt': 'old\n', 'b.txt': 'older\n' }, 'old-toys': { 'yo-yo.txt': 'up and down\n' }, 'old-bills': { 'march.txt': '$40\n', 'april.txt': '$42\n' }, 'empty-box': {}, 'empty-drawer': {}, 'empty-jar': {} }),
          steps: [
            { type: 'learn', title: 'rm: remove', body: '<p><code>rm</code> removes files.</p><p class="warn">There is no trash can to restore it from. Once a file is removed, it is gone. Read the command again before you press Enter.</p>' },
            { type: 'task', goal: 'Delete <code>junk.txt</code>.', check: gone(HOME + '/junk.txt'), hint: 'rm junk.txt', answer: 'rm junk.txt', recall: { q: "<code>temp.txt</code> is in your current directory. Delete it.", answers: ["rm temp.txt"], setup: { 'temp.txt': 'scratch\n' } } },
            { type: 'learn', title: 'rmdir: remove an empty directory', body: '<p><code>rmdir</code> removes a directory, but only if it is empty. That makes it a safe choice.</p>' },
            { type: 'task', goal: 'Remove the empty directory <code>empty-box</code>.', check: gone(HOME + '/empty-box'), hint: 'rmdir empty-box', answer: 'rmdir empty-box', recall: { q: "Your current directory contains an <b>empty</b> directory called <code>drafts</code>. Remove it the safe way.", answers: ["rmdir drafts"], setup: { drafts: {} } } },
            { type: 'task', goal: 'Now try <code>rmdir old-stuff</code>. It has files in it, so expect an error. That is fine!', check: ranAny('rmdir', argEnds('old-stuff')), hint: 'rmdir old-stuff', answer: 'rmdir old-stuff' },
            { type: 'learn', title: 'rm -r', body: '<p><code>rm -r</code> removes a directory <b>and everything inside it</b>. Powerful, so double-check the name.</p>' },
            { type: 'task', goal: 'Remove <code>old-stuff</code> and its contents.', check: gone(HOME + '/old-stuff'), hint: 'rm -r old-stuff', answer: 'rm -r old-stuff', recall: { q: "Your current directory contains a directory called <code>old</code>. Delete it and everything inside it.", answers: ["rm -r old", "rm -rf old", "rm -fr old", "rm -R old"], setup: { old: { 'a.txt': 'old\n', 'b.txt': 'older\n' } } } },
            { type: 'quiz', q: 'Which command deletes the directory <code>photos</code> and everything in it?', choices: ['rm -r photos', 'rmdir photos', 'rm photos', 'del photos'], answer: 0 },
            { type: 'learn', title: 'A word of warning', body: '<p>You may see jokes online telling people to run <code>sudo rm -rf /</code>. It tries to delete the entire system.</p><p>Never run a command you do not understand, especially one from a stranger.</p>' },
          ],
        },
        {
          id: 'u4c', title: 'Clean up downloads', challenge: true,
          world: () => world({ Downloads: { 'IMG_001.jpg': '(image)\n', 'IMG_002.jpg': '(image)\n', 'IMG_003.jpg': '(image)\n', 'report.pdf': '(pdf)\n', 'invoice.pdf': '(pdf)\n', 'setup.tmp': '\n', 'cache.tmp': '\n', 'song.mp3': '(audio)\n' } }),
          story: 'Your Downloads directory is a mess of photos, documents and leftover temporary files. Sort it out. You can do the goals in any order.',
          ordered: false,
          goals: [
            { text: 'Create a directory <code>Downloads/photos</code>', check: isDir(HOME + '/Downloads/photos') },
            { text: 'Move all three <code>.jpg</code> files into <code>photos</code>', check: (c) => dirCount(HOME + '/Downloads/photos', /\.jpg$/)(c) === 3 && dirCount(HOME + '/Downloads', /\.jpg$/)(c) === 0 },
            { text: 'Put both <code>.pdf</code> files in a new <code>Downloads/documents</code> directory', check: (c) => dirCount(HOME + '/Downloads/documents', /\.pdf$/)(c) === 2 },
            { text: 'Delete every <code>.tmp</code> file', check: (c) => isDir(HOME + '/Downloads')(c) && dirCount(HOME + '/Downloads', /\.tmp$/)(c) === 0 },
            { text: 'Keep <code>song.mp3</code> safe', check: (c) => exists(HOME + '/Downloads/song.mp3')(c) && dirCount(HOME + '/Downloads', /\.tmp$/)(c) === 0 && dirCount(HOME + '/Downloads/documents', /\.pdf$/)(c) === 2 && dirCount(HOME + '/Downloads/photos', /\.jpg$/)(c) === 3 },
          ],
          hints: ['Start with cd Downloads so you can use short names.', 'Wildcards save typing: mv *.jpg photos', 'rm *.tmp deletes every name ending in .tmp. Check with ls first!'],
        },
      ],
    },

    {
      id: 'uf', title: 'Options and Flags', color: 'u2',
      desc: 'How options work, where they go, combining them, and the ones you will use every day.',
      cmds: ['-a', '--all', '-la', '-n 3', '--help', '-r', '-v', '-f'],
      lessons: [
        {
          id: 'ufl1', title: 'Anatomy of a command', world: () => world(),
          steps: [
            { type: 'learn', title: 'Three kinds of parts', body: '<p>Almost every command line is built from three kinds of parts. <b>Options</b> (also called <b>flags</b>) change <i>how</i> a command behaves. They start with a dash, so the command can tell them apart from file names.</p>', example: 'ls -l Documents', explainParts: [['ls', 'the command: what to run'], ['-l', 'an option: how to run it (long listing)'], ['Documents', 'an argument: what to run it on']] },
            { type: 'quiz', q: 'In <code>grep -i coffee todo.txt</code>, which part is the <b>option</b>?', choices: ['-i', 'grep', 'coffee', 'todo.txt'], answer: 0, explain: 'It is the part that starts with a dash.' },
            { type: 'learn', title: 'Short and long spellings', body: '<p>Most options have two spellings: a <b>short</b> one with one dash and a letter, and a <b>long</b> one with two dashes and a word. They do exactly the same thing.</p><p>Short ones are quick to type. Long ones are easier to understand when you read them later, for example in a script.</p>', example: 'ls -a\nls --all        (the same thing)' },
            { type: 'task', goal: 'List everything in your home directory, hidden files too, using the <b>long</b> spelling of <code>-a</code>.', check: ran('ls', (a) => a.includes('--all')), hint: 'Two dashes, then the word all.', answer: 'ls --all', recall: { q: 'List everything in the current directory, hidden files too, using the <b>long</b> option name.', answers: ['ls --all'] } },
            { type: 'learn', title: 'Where options go', body: '<p>Put options right after the command, before the arguments: <code>ls -l Documents</code>.</p><p>Many Linux commands also accept them later (<code>ls Documents -l</code>), but options-first always works, so that is the habit to build.</p>' },
            { type: 'quiz', q: 'Which is the usual way to write it?', choices: ['ls -l Documents', '-l ls Documents', 'ls Documents- l', 'ls -Documents l'], answer: 0 },
            { type: 'learn', title: '--help', body: '<p>Nobody remembers every option. Almost every command lists its own options when you add <code>--help</code>.</p><p class="warn"><code>-h</code> is not short for <code>--help</code>. Most commands have no <code>-h</code>, and on some it means something else: <code>ls -h</code> shows human-readable sizes.</p>', example: 'rm --help\nUsage: rm [OPTION]... FILE...\n  -f, --force        ignore files that don\'t exist, never ask\n  -r, --recursive    remove directories and their contents\n  ...' },
            { type: 'task', goal: 'Ask <code>rm</code> which options it has.', check: ran('rm', (a) => a.includes('--help')), hint: 'rm, a space, then --help', answer: 'rm --help' },
            { type: 'quiz', q: 'According to <code>rm --help</code>, what does <code>-f</code> do?', choices: ['Ignores files that do not exist and never asks', 'Finds files', 'Formats the disk', 'Shows file sizes'], answer: 0 },
          ],
        },
        {
          id: 'ufl2', title: 'Combining options', world: () => world(),
          steps: [
            { type: 'learn', title: 'More than one option', body: '<p>A command can take several options. All of these mean the same thing:</p><p>The order does not matter, and short options can be squashed together behind a single dash.</p>', example: 'ls -l -a\nls -la\nls -al' },
            { type: 'task', goal: 'Run a long listing of everything, giving <code>-l</code> and <code>-a</code> as two <b>separate</b> options.', check: ran('ls', (a) => a.includes('-l') && a.includes('-a')), hint: 'ls, then -l, then -a, with spaces between.', answer: 'ls -l -a' },
            { type: 'task', goal: 'Now squash them together behind one dash, with <code>a</code> first.', check: ran('ls', (a) => a.includes('-al')), hint: 'One dash, then a, then l.', answer: 'ls -al' },
            { type: 'quiz', q: 'Which one is <b>not</b> the same as <code>ls -la</code>?', choices: ['ls -l a', 'ls -al', 'ls -a -l', 'ls -l -a'], answer: 0, explain: 'Without a dash, a is just the name of a file to list.' },
            { type: 'learn', title: 'Options that take a value', body: '<p>Some options need a value, which goes right after them. In <code>head -n 3 notes.txt</code>, the <code>3</code> belongs to <code>-n</code>.</p><p>Long options usually join the value with <code>=</code>: <code>head --lines=3 notes.txt</code>.</p>', example: 'head -n 3 notes.txt', explainParts: [['head', 'the command'], ['-n 3', 'an option and its value: 3 lines'], ['notes.txt', 'the argument']] },
            { type: 'task', goal: 'Show the first 2 lines of <code>todo.txt</code> using the <b>long</b> option <code>--lines</code>.', check: (c) => ran('head', (a) => a.includes('--lines=2'))(c) && c.out.split('\n').length === 2, hint: '--lines=2, with an equals sign and no spaces.', answer: 'head --lines=2 todo.txt' },
            { type: 'learn', title: 'When an option does not exist', body: '<p>If you give a command an option it does not have, it tells you, and points you to <code>--help</code>:</p>', example: "ls -z\nls: invalid option -- 'z'\nTry 'ls --help' for more information." },
            { type: 'task', goal: 'Try it: run <code>ls</code> with an option that does not exist, like <code>-z</code>. Expect an error!', check: (c) => ranAny('ls', (a) => a.some((x) => /^-\w*z/.test(x)))(c) && c.code !== 0, hint: 'ls -z', answer: 'ls -z' },
            { type: 'quiz', q: 'Each option belongs to the command right before it. In <code>sort fruit.txt | uniq -c</code>, which command gets <code>-c</code>?', choices: ['uniq', 'sort', 'Both of them', 'Neither'], answer: 0 },
          ],
        },
        {
          id: 'ufl3', title: 'Everyday options', world: () => world(),
          steps: [
            { type: 'learn', title: 'Options worth knowing', body: '<p>Two letters show up again and again: <code>-r</code> usually means <b>recursive</b> (go into directories and everything inside them), and <code>-v</code> means <b>verbose</b> (tell me what you did).</p><p>Not every command has every option. <code>rmdir</code> has no <code>-r</code>: it only ever removes <b>empty</b> directories. To delete a directory with things in it, use <code>rm -r</code>.</p>', example: 'ls     -l long listing   -a all, hidden too\n       -h human sizes (with -l)\n       -t newest first   -r reverse the order\ncp     -r directories    -v say what was copied\nmv     -v say what was moved\nrm     -r directories    -f no errors, no questions\n       -v say what was removed\nmkdir  -p parents too    -v say what was made\nwc     -l lines   -w words   -c bytes\nhead   -n NUM how many lines (tail too)' },
            { type: 'task', goal: 'Show the files in <code>/var/log</code> as a long listing with human-friendly sizes.', check: ran('ls', (a) => hasFlag('l')(a) && hasFlag('h')(a) && argEnds('/var/log')(a)), hint: 'Combine -l and -h.', answer: 'ls -lh /var/log' },
            { type: 'task', goal: 'Make <code>trip/day1/photos</code> in one command, and have mkdir report each directory it creates.', check: and(isDir(HOME + '/trip/day1/photos'), ran('mkdir', (a) => hasFlag('p')(a) && hasFlag('v')(a))), hint: '-p for parents, -v for verbose.', answer: 'mkdir -pv trip/day1/photos', recall: { q: 'Make <code>a/b/c</code> in one command, and have mkdir report each directory it creates.', answers: ['mkdir -pv a/b/c'] } },
            { type: 'task', goal: 'Copy the <code>Documents</code> directory to <code>docs-backup</code>, and make cp tell you what it copied.', check: and(isDir(HOME + '/docs-backup/recipes'), ran('cp', (a) => (hasFlag('r')(a) || hasFlag('R')(a)) && hasFlag('v')(a))), hint: '-r to copy a directory, -v to report.', answer: 'cp -rv Documents docs-backup' },
            { type: 'task', goal: 'Delete <code>docs-backup</code> and everything in it, and have rm list what it removes.', check: and(gone(HOME + '/docs-backup'), ran('rm', (a) => (hasFlag('r')(a) || hasFlag('R')(a)) && hasFlag('v')(a))), hint: '-r for the directory, -v to report.', answer: 'rm -rv docs-backup', recall: { q: 'Your current directory has a directory called <code>old</code>. Delete it and everything in it, and have rm list each thing it removes.', answers: ['rm -rv old'], setup: { old: { 'a.txt': 'old\n', 'b.txt': 'older\n' } } } },
            { type: 'quiz', q: 'What does <code>-v</code> usually mean?', choices: ['Verbose: report what is happening', 'Version', 'Very fast', 'Visible files only'], answer: 0 },
            { type: 'quiz', q: 'What does <code>-r</code> usually mean for <code>cp</code> and <code>rm</code>?', choices: ['Recursive: include directories and everything in them', 'Reverse', 'Read-only', 'Remove'], answer: 0 },
            { type: 'fill', q: 'Type the command that counts only the <b>words</b> in <code>notes.txt</code>.', answers: ['wc -w notes.txt', 'wc --words notes.txt'], hint: 'wc with the option for words.' },
          ],
        },
        {
          id: 'ufc', title: 'Help yourself', challenge: true,
          world: () => world({ 'numbers.txt': '5\n100\n42\n7\n' }),
          story: 'Nobody memorizes every option. Real pros read <code>--help</code>. Use it to discover options you have not been taught yet.',
          ordered: false,
          goals: [
            { text: 'Read the help for <code>ls</code>', check: ranAny('ls', (a) => a.includes('--help')) },
            { text: 'Use an option you found there to list your home directory by <b>size</b>, largest first', check: ran('ls', (a) => hasFlag('S')(a) && !hasFlag('r')(a)) },
            { text: 'Read the help for <code>sort</code>', check: ranAny('sort', (a) => a.includes('--help')) },
            { text: 'Sort <code>numbers.txt</code> from the <b>biggest</b> number to the smallest (you need two options)', check: (c) => ran('sort')(c) && c.out.split('\n').join(' ') === '100 42 7 5' },
            { text: 'Find the <code>wc</code> option that counts <b>characters</b>, and count the characters in <code>notes.txt</code>', check: (c) => ran('wc', (a) => hasFlag('m')(a) || hasFlag('c')(a) || a.includes('--chars') || a.includes('--bytes'))(c) && /\b146\b/.test(c.out) && !/\b4\b/.test(c.out) },
          ],
          hints: ['ls --help lists every option. Look for the word "size".', 'sort -n sorts numbers. Another option reverses the order. You can combine them.', 'wc --help: look for "characters".'],
          solve: ['ls --help', 'ls -S', 'sort --help', 'sort -nr numbers.txt', 'wc --help', 'wc -m notes.txt'],
        },
      ],
    },

    {
      id: 'u5', title: 'Search and Pipes', color: 'u5',
      desc: 'Find text with grep, find files, and chain commands together.',
      cmds: ['grep', '|', 'sort', 'uniq', 'find', 'cut'],
      lessons: [
        {
          id: 'u5l1', title: 'grep', world: () => world(),
          steps: [
            { type: 'learn', title: 'grep: search inside files', body: '<p><code>grep WORD FILE</code> prints every line of the file that contains the word. Matches are highlighted.</p>', example: 'grep error /var/log/syslog' },
            { type: 'task', goal: 'Find the lines in <code>/var/log/syslog</code> that contain <code>error</code>.', check: ran('grep', (a) => a.some((x) => /error/i.test(x)) && argEnds('syslog')(a)), hint: 'grep error /var/log/syslog', answer: 'grep error /var/log/syslog', recall: { q: "<code>todo.txt</code> is in your current directory. Show every line of it that contains <b>buy</b>.", answers: ["grep buy todo.txt"] } },
            { type: 'learn', title: 'Ignore case', body: '<p>grep cares about uppercase and lowercase: <code>error</code> and <code>ERROR</code> are different. The <code>-i</code> option ignores case.</p>' },
            { type: 'task', goal: 'Search again for <code>error</code>, ignoring case. You should see more lines.', check: ran('grep', (a) => hasFlag('i')(a) && argEnds('syslog')(a)), hint: 'grep -i error /var/log/syslog', answer: 'grep -i error /var/log/syslog', recall: { q: "<code>notes.txt</code> is in your current directory. Search it for <b>linux</b>, ignoring uppercase and lowercase.", answers: ["grep -i linux notes.txt"] } },
            { type: 'quiz', q: 'Which option makes grep ignore uppercase and lowercase?', choices: ['-i', '-c', '-n', '-l'], answer: 0 },
            { type: 'learn', title: 'Count and number', body: '<p><code>-c</code> prints how many lines matched instead of the lines. <code>-n</code> adds line numbers in front of each match.</p>' },
            { type: 'task', goal: 'Count how many lines in the syslog contain <code>disk</code>.', check: ran('grep', (a) => hasFlag('c')(a) && a.includes('disk')), hint: 'grep -c disk /var/log/syslog', answer: 'grep -c disk /var/log/syslog', recall: { q: "Count how many lines of <code>/var/log/syslog</code> contain <b>cron</b>.", answers: ["grep -c cron /var/log/syslog", "grep cron /var/log/syslog | wc -l"] } },
            { type: 'task', goal: 'Find which line of <code>todo.txt</code> mentions <code>coffee</code>, with its line number.', check: ran('grep', (a) => hasFlag('n')(a) && a.includes('coffee')), hint: 'grep -n coffee todo.txt', answer: 'grep -n coffee todo.txt' },
          ],
        },
        {
          id: 'u5l2', title: 'Pipes',
          world: () => world({ 'fruit.txt': 'apple\nbanana\napple\ncherry\nbanana\napple\n', 'colors.txt': 'red\nblue\nred\ngreen\nblue\nred\nred\n', 'pets.txt': 'cat\ndog\ncat\nfish\ndog\ncat\n', 'visits.txt': 'ed home\nal shop\ned shop\njo home\ned blog\nal home\n' }),
          steps: [
            { type: 'learn', title: 'The pipe: |', body: '<p>The pipe symbol <code>|</code> takes the output of one command and feeds it into the next one. Small commands snap together like building blocks.</p>', example: 'ls | wc -l\n9', explainParts: [['ls', 'lists the names, one per line'], ['|', 'passes them along'], ['wc -l', 'counts the lines']] },
            { type: 'task', goal: 'Count how many things are in your home directory: <code>ls | wc -l</code>', check: piped('ls', 'wc'), hint: 'On most keyboards | is Shift + backslash.', answer: 'ls | wc -l', recall: { q: "Count how many entries are in the current directory, using a pipe.", answers: ["ls | wc -l", "ls -1 | wc -l"] } },
            { type: 'learn', title: 'sort', body: '<p><code>sort</code> puts lines in alphabetical order. <code>sort -r</code> reverses it, and <code>sort -n</code> sorts numbers properly.</p>' },
            { type: 'task', goal: 'Show <code>todo.txt</code> in alphabetical order.', check: ran('sort'), hint: 'sort todo.txt', answer: 'sort todo.txt' },
            { type: 'learn', title: 'uniq', body: '<p><code>uniq</code> removes repeated lines, but only when they are next to each other. That is why you usually <code>sort</code> first.</p><p><code>uniq -c</code> also counts how many times each line appeared. Remember: an option belongs to the command right before it, so in <code>sort fruit.txt | uniq -c</code> the <code>-c</code> is for <code>uniq</code>.</p>', example: 'sort fruit.txt | uniq -c\n      3 apple\n      2 banana\n      1 cherry' },
            { type: 'task', goal: 'Count how many times each fruit appears in <code>fruit.txt</code>. Two steps joined by a pipe: <code>sort</code> the file (no options needed), then send it into <code>uniq -c</code>.', check: and(piped('sort', 'uniq'), counted({ apple: 3, banana: 2, cherry: 1 })), hint: 'sort fruit.txt, then a pipe, then uniq -c', answer: 'sort fruit.txt | uniq -c', recall: { q: "<code>names.txt</code> is in your current directory. Count how many times each line appears in it: sort it, then pipe it into uniq.", answers: ["sort names.txt | uniq -c", "cat names.txt | sort | uniq -c"], setup: { 'names.txt': 'ed\nal\ned\njo\n' } } },
            { type: 'quiz', q: 'In <code>grep error /var/log/syslog | wc -l</code>, what does <code>wc -l</code> count?', choices: ['The lines grep found', 'All lines in the syslog', 'How many times the letter e appears', 'The number of files'], answer: 0 },
            { type: 'task', goal: 'Use a pipe to count how many syslog lines contain <code>hourly</code>.', check: and(piped('grep', 'wc'), (c) => c.cmds.some((x) => x.name === 'grep' && x.args.includes('hourly'))), hint: 'grep hourly /var/log/syslog | wc -l', answer: 'grep hourly /var/log/syslog | wc -l' },
          ],
        },
        {
          id: 'u5l2b', title: 'Chains and cut',
          world: () => world({ 'fruit.txt': 'apple\nbanana\napple\ncherry\nbanana\napple\n', 'colors.txt': 'red\nblue\nred\ngreen\nblue\nred\nred\n', 'pets.txt': 'cat\ndog\ncat\nfish\ndog\ncat\n', 'visits.txt': 'ed home\nal shop\ned shop\njo home\ned blog\nal home\n' }),
          steps: [
            { type: 'learn', title: 'Longer chains', body: '<p>You can join as many commands as you like. Each one works on what the one before it produced. Adding <code>sort -n</code> at the end puts the counts in order, so the most common line comes last.</p>', example: 'sort fruit.txt | uniq -c | sort -n\n      1 cherry\n      2 banana\n      3 apple', explainParts: [['sort', 'puts equal lines next to each other'], ['uniq -c', 'counts each group'], ['sort -n', 'orders by the count, smallest first']] },
            { type: 'task', goal: 'Which pet is most common in <code>pets.txt</code>? Count each pet, then sort by the count so the winner is last.', check: (c) => ranAny('uniq')(c) && /^\s*3 cat$/.test(c.out.trim().split('\n').pop()), hint: 'Three commands: sort, uniq -c, sort -n', answer: 'sort pets.txt | uniq -c | sort -n' },
            { type: 'learn', title: 'cut: pick out one column', body: '<p>Each line of <code>visits.txt</code> has a name, a space, then a page. <code>cut</code> prints just the part you ask for.</p>', example: 'cut -d " " -f 1 visits.txt\ned\nal\ned\n...', explainParts: [['-d " "', 'the delimiter: split each line at spaces'], ['-f 1', 'the field: keep the 1st part']] },
            { type: 'task', goal: 'Print just the names (the first column) from <code>visits.txt</code>.', check: (c) => ran('cut')(c) && c.out.split('\n').join(' ') === 'ed al ed jo ed al', hint: 'cut -d " " -f 1 visits.txt', answer: 'cut -d " " -f 1 visits.txt' },
            { type: 'task', goal: 'Who visited most often? Chain <code>cut</code>, <code>sort</code>, <code>uniq -c</code> and <code>sort -n</code>.', check: (c) => ranAny('cut')(c) && ranAny('uniq')(c) && /^\s*3 ed$/.test(c.out.trim().split('\n').pop()), hint: 'Start with the cut command from the last step, then add | sort | uniq -c | sort -n', answer: 'cut -d " " -f 1 visits.txt | sort | uniq -c | sort -n' },
            { type: 'quiz', q: 'In <code>cut -d "," -f 2 people.csv</code>, what does <code>-f 2</code> mean?', choices: ['Keep the 2nd field of each line', 'Read 2 files', 'Skip 2 lines', 'Split at the number 2'], answer: 0 },
            { type: 'quiz', q: 'Why does <code>sort -n</code> often go at the end of a counting chain?', choices: ['It orders the lines by their count, so the biggest ends up last', 'It removes duplicates', 'It counts the lines', 'It is required after uniq'], answer: 0 },
          ],
        },
        {
          id: 'u5l3', title: 'find', world: () => world(),
          steps: [
            { type: 'learn', title: 'find: search for files', body: '<p><code>grep</code> searches <i>inside</i> files. <code>find</code> searches for files by <i>name</i>, looking through every directory below a starting point.</p>', example: 'find . -name letter.txt\n./Documents/letter.txt', explainParts: [['.', 'start here'], ['-name letter.txt', 'match this name']] },
            { type: 'task', goal: 'Find where <code>soup.txt</code> is hiding, starting from your home directory.', check: ran('find', (a) => a.includes('-name') && a.includes('soup.txt')), hint: 'find . -name soup.txt', answer: 'find . -name soup.txt', recall: { q: "<code>letter.txt</code> is somewhere below your current directory, but you do not know where. Find it.", answers: ["find . -name letter.txt", "find -name letter.txt"] } },
            { type: 'learn', title: 'Patterns need quotes', body: '<p>To find every <code>.txt</code> file, give find a pattern. Wrap it in quotes so the shell hands the <code>*</code> to find instead of expanding it first.</p>', example: 'find . -name "*.txt"' },
            { type: 'task', goal: 'Find every <code>.txt</code> file under your home directory.', check: ran('find', (a) => a.includes('-name') && a.some((x) => x.includes('*'))), hint: 'find . -name "*.txt"', answer: 'find . -name "*.txt"', recall: { q: "Find every <code>.log</code> file under <code>/var</code>.", answers: ["find /var -name \"*.log\"", "find /var -name *.log"] } },
            { type: 'learn', title: 'Only directories', body: '<p><code>-type d</code> finds only directories. <code>-type f</code> finds only files.</p>' },
            { type: 'task', goal: 'List every directory under your home directory.', check: ran('find', (a) => a.includes('-type') && a.includes('d')), hint: 'find ~ -type d', answer: 'find ~ -type d' },
            { type: 'quiz', q: 'Which command finds all <code>.md</code> files under <code>/home</code>?', choices: ['find /home -name "*.md"', 'grep .md /home', 'ls *.md /home', 'find -md /home'], answer: 0 },
          ],
        },
        {
          id: 'u5c', title: 'Log detective', challenge: true,
          world: () => world({}, { var: { log: { 'access.log': ACCESS } } }),
          story: 'Someone has been poking at your web server. Its log is <code>/var/log/access.log</code>. Each line starts with the visitor\'s IP address and ends with a status code: 200 means OK, 404 means "not found".',
          ordered: true,
          goals: [
            { text: 'Show only the requests that got a <code>404</code>', check: ran('grep', (a) => a.includes('404')) },
            { text: 'Count how many requests got a <code>404</code>', check: (c) => c.cmds.some((x) => x.args.includes('404')) && new RegExp('(^|\\s)' + ACCESS_404 + '(\\s|$)').test(c.out.trim()) },
            { text: 'List just the IP addresses, the first word of each line', check: (c) => ranAny('cut')(c) && c.out.split('\n').length === 21 && c.out.split('\n')[0].trim() === '198.51.100.23' },
            { text: 'Count the requests from each IP and find the busiest one', check: (c) => ranAny('uniq')(c) && c.out.includes(TOP_IP) },
            { text: 'Save that IP address into <code>~/suspect.txt</code>', check: fileHas(HOME + '/suspect.txt', TOP_IP) },
          ],
          hints: ['grep 404 /var/log/access.log', 'Add -c to grep, or pipe into wc -l.', 'Just like visits.txt in the Pipes lesson: cut -d " " -f 1 /var/log/access.log', 'Add the same counting chain as before: | sort | uniq -c | sort -n. The busiest IP ends up on the last line.', 'echo, then the IP, then > ~/suspect.txt'],
        },
      ],
    },

    {
      id: 'u6', title: 'Permissions and Power', color: 'u6',
      desc: 'Who can read, write and run what, and how to use root safely.',
      cmds: ['rwx', 'chmod', './', 'sudo'],
      lessons: [
        {
          id: 'u6l1', title: 'Who can do what',
          world: () => world({ 'hello.sh': '#!/bin/bash\necho "Hello from a script!"\nwhoami\n' }),
          steps: [
            { type: 'learn', title: 'Read, write, execute', body: '<p>Every file has <b>permissions</b>: who may <b>r</b>ead it, <b>w</b>rite (change) it, and e<b>x</b>ecute (run) it.</p><p><code>ls -l</code> shows them as nine letters, like <code>rwxr-xr-x</code>. A dash means "not allowed".</p>' },
            { type: 'learn', title: 'Three groups of three', body: '<p>The nine letters are three groups:</p>', example: 'rw-  r--  r--', explainParts: [['rw-', 'the owner: read and write'], ['r--', 'the group: read only'], ['r--', 'everyone else: read only']] },
            { type: 'task', goal: 'Look at the permissions on the files in your home directory.', check: ran('ls', hasFlag('l')), hint: 'ls -l', answer: 'ls -l' },
            { type: 'quiz', q: 'A file shows <code>-rwxr-x---</code>. Can <b>everyone else</b> read it?', choices: ['No', 'Yes', 'Only on weekends', 'Only if it is a directory'], answer: 0, explain: 'The last group is ---, so everyone else can do nothing.' },
            { type: 'quiz', q: 'What does the <code>x</code> permission allow for a file?', choices: ['Running it as a program', 'Deleting it', 'Hiding it', 'Copying it'], answer: 0 },
            { type: 'task', goal: '<code>/etc/shadow</code> holds password data, so normal users are not allowed to read it. Try <code>cat /etc/shadow</code> and see what happens.', check: ranAny('cat', argEnds('shadow')), hint: 'cat /etc/shadow', answer: 'cat /etc/shadow' },
          ],
        },
        {
          id: 'u6l2', title: 'Running scripts',
          world: () => world({ 'hello.sh': '#!/bin/bash\necho "Hello from a script!"\nwhoami\n', 'diary.txt': 'Dear diary, today I learned chmod.\n' }),
          steps: [
            { type: 'learn', title: 'Scripts', body: '<p>A <b>script</b> is a text file full of commands that run one after another. Script names often end in <code>.sh</code>.</p>' },
            { type: 'task', goal: 'Read the script <code>hello.sh</code> to see what it does.', check: ran('cat', argEnds('hello.sh')), hint: 'cat hello.sh', answer: 'cat hello.sh' },
            { type: 'task', goal: 'Run it with <code>./hello.sh</code>. The <code>./</code> means "the file right here". Expect an error!', check: ranAny('./hello.sh'), hint: 'Dot, slash, then the file name.', answer: './hello.sh', recall: { q: "<code>backup.sh</code> is an executable script in your current directory. Run it.", answers: ["./backup.sh"], setup: { 'backup.sh': { __file: '#!/bin/bash\necho "backup done"\n', mode: 'rwxr-xr-x' } } } },
            { type: 'learn', title: 'chmod +x', body: '<p>"Permission denied" means the file is not marked as executable. <code>chmod</code> changes permissions, and <code>chmod +x</code> adds the execute permission.</p>' },
            { type: 'task', goal: 'Make <code>hello.sh</code> executable.', check: (c) => { const n = node(c, HOME + '/hello.sh'); return !!n && n.mode[2] === 'x'; }, hint: 'chmod +x hello.sh', answer: 'chmod +x hello.sh', recall: { runnable: 'run.sh', q: "<code>run.sh</code> is in your current directory. Make it executable.", answers: ["chmod +x run.sh", "chmod u+x run.sh", "chmod a+x run.sh", "chmod 755 run.sh", "chmod 744 run.sh", "chmod 700 run.sh"], setup: { 'run.sh': '#!/bin/bash\necho running\n' } } },
            { type: 'task', goal: 'Now run it again.', check: (c) => c.code === 0 && ranAny('./hello.sh')(c), hint: './hello.sh', answer: './hello.sh' },
            { type: 'learn', title: 'Permissions as numbers', body: '<p>You will often see permissions written as three digits, one for each group. Add up: <b>r = 4</b>, <b>w = 2</b>, <b>x = 1</b>.</p>', example: '7 = 4+2+1 = rwx\n6 = 4+2   = rw-\n5 = 4+1   = r-x\n4 = 4     = r--\n0         = ---\n\nchmod 755 file  →  rwxr-xr-x' },
            { type: 'quiz', q: 'What permissions does <code>chmod 600 diary.txt</code> give?', choices: ['rw-------', 'rwxrwxrwx', 'r--------', 'rw-rw-rw-'], answer: 0, explain: '6 = rw- for the owner, 0 = --- for the group and everyone else.' },
            { type: 'task', goal: 'Make <code>diary.txt</code> private: only you can read and write it.', check: (c) => { const n = node(c, HOME + '/diary.txt'); return !!n && n.mode === 'rw-------'; }, hint: 'chmod 600 diary.txt', answer: 'chmod 600 diary.txt', recall: { q: "<code>secrets.txt</code> is in your current directory. Use numbers to set it so only you can read and write it.", answers: ["chmod 600 secrets.txt"], setup: { 'secrets.txt': 'shh\n' } } },
          ],
        },
        {
          id: 'u6l3', title: 'sudo', world: () => world(),
          steps: [
            { type: 'learn', title: 'Meet root', body: '<p>Every Linux system has one all-powerful user called <b>root</b>. System files, such as those in <code>/etc</code>, belong to root, so ordinary users cannot change them. This protects the system from mistakes.</p>' },
            { type: 'task', goal: 'Try to create a file in <code>/etc</code>: <code>touch /etc/motd</code>. It will be refused.', check: ranAny('touch', (a) => a.some((x) => x.startsWith('/etc'))), hint: 'touch /etc/motd', answer: 'touch /etc/motd' },
            { type: 'learn', title: 'sudo: superuser do', body: '<p>Put <code>sudo</code> in front of a command to run just that one command as root. On a real system it asks for your password first.</p><p class="warn">Root can break anything. Only use sudo when a task really needs it.</p>' },
            { type: 'task', goal: 'See who you become with sudo: <code>sudo whoami</code>', check: and(ran('sudo'), outHas('root')), hint: 'sudo whoami', answer: 'sudo whoami', recall: { q: "Run <code>whoami</code> as the root user.", answers: ["sudo whoami"] } },
            { type: 'task', goal: 'Now create <code>/etc/motd</code> as root.', check: exists('/etc/motd'), hint: 'sudo touch /etc/motd', answer: 'sudo touch /etc/motd' },
            { type: 'quiz', q: 'When should you use <code>sudo</code>?', choices: ['Only when a task needs admin rights', 'Before every command', 'Never', 'To make commands run faster'], answer: 0 },
          ],
        },
        {
          id: 'u6c', title: 'Launch day', challenge: true,
          world: () => world({ rocket: { 'launch.sh': { __file: LAUNCH, mode: 'rw-r--r--' }, 'checklist.txt': 'LAUNCH CHECKLIST\n1. Fuel up: fuel.txt must contain the word full\n2. Make launch.sh executable\n3. Run launch.sh\n' } }),
          story: 'The rocket in <code>~/rocket</code> is ready to fly, but nobody finished the launch checklist. Everything you have learned comes together here.',
          ordered: true,
          goals: [
            { text: 'Go into the <code>rocket</code> directory', check: (c) => c.sh.cwd.startsWith(HOME + '/rocket') },
            { text: 'Read the checklist', check: ran('cat', argEnds('checklist.txt')) },
            { text: 'Create <code>fuel.txt</code> containing the word <code>full</code>', check: fileHas(HOME + '/rocket/fuel.txt', 'full') },
            { text: 'Make <code>launch.sh</code> executable', check: (c) => { const n = node(c, HOME + '/rocket/launch.sh'); return !!n && n.mode[2] === 'x'; } },
            { text: 'Launch!', check: (c) => c.code === 0 && c.out.includes('LIFTOFF') },
          ],
          hints: ['cd rocket, then cat checklist.txt', 'echo full > fuel.txt', 'chmod +x launch.sh, then ./launch.sh'],
        },
      ],
    },
  ];


  /* ---------- Lesson versions ----------
     Replaying a lesson picks a different version, so players can't just memorize answers.
     ALTS['lessonId#stepIndex'] = [version 1, version 2]; each version overrides fields of the
     original step (version 0). null means "same as the original" for that version. Steps that
     build on each other (a file created in one step and used in the next) change together,
     because the whole lesson uses one version number. */
  const Q = (q, choices, answer, explain) => ({ q, choices, answer: answer || 0, explain });
  const F = (q, answers, hint, setup) => ({ q, answers, hint, setup });
  const T = (goal, check, answer, hint) => ({ goal, check, answer, hint });
  const H = (p) => HOME + '/' + p;
  const ALTS = {
    // 1.1 Hello, terminal
    'u1l1#2': [
      Q('In the prompt <code>learner@shellpath:~$</code>, what is <code>shellpath</code>?', ['The computer\'s name', 'Your username', 'A command', 'A folder'], 0, 'The part after the @ is the name of the computer.'),
      Q('In the prompt <code>learner@shellpath:~$</code>, what does <code>~</code> tell you?', ['You are in your home folder', 'The last command failed', 'The computer is busy', 'You are the root user'], 0),
    ],
    'u1l1#5': [
      T('Make the computer say <b>hi there</b>.', ran('echo', (a) => a.join(' ').toLowerCase().includes('hi there')), 'echo hi there', 'echo, a space, then the words.'),
      T('Make the computer say <b>good morning</b>.', ran('echo', (a) => a.join(' ').toLowerCase().includes('good morning')), 'echo good morning', 'echo, a space, then the words.'),
    ],
    'u1l1#6': [
      F('Use <code>echo</code> to print the words <b>Linux is fun</b>. Type the whole command.', ['echo Linux is fun'], 'echo, a space, then the words you want printed.'),
      F('Use <code>echo</code> to print the words <b>hello world</b>. Type the whole command.', ['echo hello world'], 'echo, a space, then the words you want printed.'),
    ],
    // 1.2 Where am I?
    'u1l2#3': [
      Q('Your home directory is <code>/home/learner</code>. Which directory is it inside?', ['/home', '/', '/learner', '/usr'], 0),
      Q('What does <code>pwd</code> stand for?', ['print working directory', 'password', 'power down', 'print web document'], 0),
    ],
    'u1l2#6': [
      Q('Which of these in your home directory is a <b>directory</b>?', ['todo.txt', 'Pictures', 'notes.txt', 'pwd'], 1, 'Pictures was shown in cyan, which marks a directory.'),
      Q('Which of these in your home directory is a <b>directory</b>?', ['notes.txt', 'todo.txt', 'projects', 'ls'], 2, 'projects was shown in cyan, which marks a directory.'),
    ],
    'u1l2#7': [
      T('Peek inside <code>Pictures</code> without going there.', ran('ls', argEnds('Pictures')), 'ls Pictures', 'ls, a space, then the directory name. Capital P matters.'),
      T('Peek inside <code>projects</code> without going there.', ran('ls', argEnds('projects')), 'ls projects', 'ls, a space, then the directory name.'),
    ],
    // 2.1 Changing directories
    'u2l1#1': [
      T('Move into your Pictures directory.', cwdIs(H('Pictures')), 'cd Pictures', 'cd, a space, then Pictures.'),
      T('Move into your projects directory.', cwdIs(H('projects')), 'cd projects', 'cd, a space, then projects.'),
    ],
    'u2l1#2': [
      { check: and(ran('ls'), cwdIs(H('Pictures'))) },
      { check: and(ran('ls'), cwdIs(H('projects'))) },
    ],
    'u2l1#5': [
      Q('You are in <code>/home/learner/projects/website</code>. Where does <code>cd ..</code> take you?', ['/home/learner/projects', '/home/learner', '/', 'Nowhere, it is an error'], 0),
      Q('You are in <code>/etc</code>. Where does <code>cd ..</code> take you?', ['/', '/home', '/home/learner', 'Nowhere, it is an error'], 0, '/etc sits right under the root, /.'),
    ],
    'u2l1#7': [
      T('Go straight into <code>projects/website</code> with one command.', cwdIs(H('projects/website')), 'cd projects/website', 'Join the names with /.'),
      null,
    ],
    // 2.2 Paths
    'u2l2#1': [
      Q('Which of these is an <b>absolute</b> path?', ['/var/log/syslog', 'Pictures/cat.jpg', '../Documents', 'website'], 0, 'Absolute paths begin with /, the root of the tree.'),
      Q('Which of these is an <b>absolute</b> path?', ['/home/learner/notes.txt', 'notes.txt', './notes.txt', '../notes.txt'], 0, 'Absolute paths begin with /, the root of the tree.'),
    ],
    'u2l2#2': [
      T('Jump to the log directory using its absolute path: <code>cd /var/log</code>', cwdIs('/var/log'), 'cd /var/log', 'cd /var/log'),
      T('Jump to the programs directory using its absolute path: <code>cd /usr</code>', cwdIs('/usr'), 'cd /usr', 'cd /usr'),
    ],
    'u2l2#3': [
      T('List what is in here.', and(ran('ls'), cwdIs('/var/log')), 'ls', 'ls'),
      T('List what is in here.', and(ran('ls'), cwdIs('/usr')), 'ls', 'ls'),
    ],
    'u2l2#4': [
      T('Without moving, list what is in <code>/etc</code>.', ran('ls', argEnds('/etc')), 'ls /etc', 'Give ls the absolute path.'),
      null,
    ],
    'u2l2#5': [
      T('Go to your Documents directory with one command, from right here.', cwdIs(H('Documents')), 'cd ~/Documents', 'Start the path with ~ or /home/learner.'),
      T('Go to your projects directory with one command, from right here.', cwdIs(H('projects')), 'cd ~/projects', 'Start the path with ~ or /home/learner.'),
    ],
    'u2l2#6': [
      Q('You are in <code>/home/learner/Documents</code>. Which command takes you to <code>/home/learner/projects</code>?', ['cd ../projects', 'cd projects', 'cd /projects', 'cd ..projects'], 0, '.. goes up to /home/learner, then /projects goes down into projects.'),
      Q('You are in <code>/home/learner/Documents/recipes</code>. Which command takes you to <code>/home/learner</code>?', ['cd ../..', 'cd ..', 'cd /', 'cd ~/..'], 0, 'Each .. goes up one level, so ../.. goes up two.'),
    ],
    'u2l2#7': [
      F('Type a command that takes you to your <b>home</b> directory, from anywhere.', ['cd', 'cd ~', 'cd ~/', 'cd /home/learner', 'cd $HOME'], 'There is a short way and a long way. Both use cd.'),
      F('Type a command that takes you <b>up one level</b>, to the parent directory.', ['cd ..', 'cd ../'], 'Two dots mean the parent directory.'),
    ],
    // 2.3 Hidden files
    'u2l3#3': [
      Q('Which of these files would a plain <code>ls</code> hide?', ['.bashrc', 'bashrc.txt', 'notes.txt', 'Documents'], 0),
      Q('What does <code>ls -a</code> add to the listing?', ['Hidden files, whose names start with a dot', 'File sizes', 'Only directories', 'The date each file changed'], 0),
    ],
    'u2l3#7': [
      Q('In <code>ls -l</code> output, what does a line starting with <code>-</code> mean?', ['It is a regular file', 'It is a directory', 'It was deleted', 'It is hidden'], 0),
      Q('What does <code>ls -la</code> show?', ['A long listing that includes hidden files', 'Only the hidden files', 'Files in reverse order', 'Nothing, it is an error'], 0),
    ],
    // 3.1 cat
    'u3l1#1': [
      T('Read your to-do list: <code>cat todo.txt</code>', ran('cat', argEnds('todo.txt')), 'cat todo.txt', 'cat, a space, then todo.txt'),
      T('Read the hidden file <code>.secret</code>.', ran('cat', argEnds('.secret')), 'cat .secret', 'cat, a space, then the name, dot included.'),
    ],
    'u3l1#2': [
      T('Read the README in <code>projects</code> without going there.', ran('cat', argEnds('README.md')), 'cat projects/README.md', 'Give cat the path: projects/README.md'),
      T('Read the CSS file in <code>projects/website</code> without going there.', ran('cat', argEnds('style.css')), 'cat projects/website/style.css', 'Give cat the full path from here.'),
    ],
    'u3l1#3': [
      Q('What does <code>cat notes.txt todo.txt</code> do?', ['Prints both files, one after the other', 'Prints only notes.txt', 'Copies notes.txt into todo.txt', 'Shows an error'], 0),
      Q('Where does the name <code>cat</code> come from?', ['concatenate', 'category', 'catalog', 'It is named after a cat'], 0),
    ],
    'u3l1#5': [
      T('Use <kbd>Tab</kbd> to help you read <code>Documents/recipes/soup.txt</code>.', ran('cat', argEnds('soup.txt')), 'cat Documents/recipes/soup.txt', 'Type cat Doc, press Tab, type re, press Tab, type s, press Tab.'),
      T('Use <kbd>Tab</kbd> to help you read <code>projects/website/index.html</code>.', ran('cat', argEnds('index.html')), 'cat projects/website/index.html', 'Type cat pro, press Tab, type w, press Tab, type i, press Tab.'),
    ],
    'u3l1#6': [
      T('Read <code>projects/README.md</code> and <code>notes.txt</code> with one <code>cat</code> command.', ran('cat', (a) => argEnds('README.md')(a) && argEnds('notes.txt')(a)), 'cat projects/README.md notes.txt', 'Put both paths after cat, separated by a space.'),
      T('Read <code>todo.txt</code> and <code>notes.txt</code> with one <code>cat</code> command.', ran('cat', (a) => argEnds('todo.txt')(a) && argEnds('notes.txt')(a)), 'cat todo.txt notes.txt', 'Put both names after cat, separated by a space.'),
    ],
    // 3.2 head and tail
    'u3l2#4': [
      T('Show only the <b>last 4</b> lines of <code>/var/log/syslog</code>.', ran('tail', (a) => countIs(4)(a) && argEnds('syslog')(a)), 'tail -n 4 /var/log/syslog', 'tail -n 4 then the file.'),
      T('Show only the <b>first 2</b> lines of <code>/var/log/syslog</code>.', ran('head', (a) => countIs(2)(a) && argEnds('syslog')(a)), 'head -n 2 /var/log/syslog', 'head -n 2 then the file.'),
    ],
    'u3l2#5': [
      Q('Which command shows the <b>first</b> 10 lines of a file?', ['head', 'tail', 'wc', 'pwd'], 0),
      Q('What does <code>tail -n 1 notes.txt</code> show?', ['The last line of notes.txt', 'The first line of notes.txt', 'How many lines notes.txt has', 'Nothing, it is an error'], 0),
    ],
    'u3l2#6': [
      F('Type the command that shows the first 3 lines of <code>notes.txt</code>.', ['head -n 3 notes.txt', 'head -3 notes.txt', 'head -n3 notes.txt'], 'head -n NUMBER FILE'),
      F('Type the command that shows the very last line of <code>/var/log/syslog</code>.', ['tail -n 1 /var/log/syslog', 'tail -1 /var/log/syslog', 'tail -n1 /var/log/syslog'], 'tail -n NUMBER FILE'),
    ],
    // 3.3 Counting with wc
    'u3l3#1': [
      T('Count everything in <code>notes.txt</code>.', ran('wc', argEnds('notes.txt')), 'wc notes.txt', 'wc notes.txt'),
      T('Count everything in <code>Documents/letter.txt</code>.', ran('wc', argEnds('letter.txt')), 'wc Documents/letter.txt', 'Give wc the path.'),
    ],
    'u3l3#2': [
      Q('<code>wc notes.txt</code> printed <code>4 28 146 notes.txt</code>. How many <b>words</b> does it have?', ['28', '4', '146', '1'], 0, 'Lines come first, then words, then characters.'),
      Q('<code>wc letter.txt</code> printed <code>6 17 85 letter.txt</code>. How many <b>characters</b> does it have?', ['85', '6', '17', '108'], 0, 'Lines come first, then words, then characters.'),
    ],
    'u3l3#4': [
      T('Count the lines in <code>/etc/passwd</code>, the list of users.', ran('wc', (a) => hasFlag('l')(a) && argEnds('passwd')(a)), 'wc -l /etc/passwd', 'wc -l /etc/passwd'),
      T('Count the lines in <code>Documents/letter.txt</code>.', ran('wc', (a) => hasFlag('l')(a) && argEnds('letter.txt')(a)), 'wc -l Documents/letter.txt', 'wc -l then the path.'),
    ],
    'u3l3#5': [
      Q('How many lines does <code>/etc/passwd</code> have?', ['2', '1', '24', '10'], 0, 'One line per user: root and learner.'),
      Q('How many lines does <code>Documents/letter.txt</code> have?', ['6', '5', '17', '85'], 0, 'Blank lines count too.'),
    ],
    // 4.1 mkdir and touch
    'u4l1#1': [
      T('Make a directory called <code>music</code>.', isDir(H('music')), 'mkdir music', 'mkdir music'),
      T('Make a directory called <code>art</code>.', isDir(H('art')), 'mkdir art', 'mkdir art'),
    ],
    'u4l1#3': [
      T('Create an empty file called <code>song.txt</code> inside <code>music</code>.', exists(H('music/song.txt')), 'touch music/song.txt', 'touch music/song.txt'),
      T('Create an empty file called <code>sketch.txt</code> inside <code>art</code>.', exists(H('art/sketch.txt')), 'touch art/sketch.txt', 'touch art/sketch.txt'),
    ],
    'u4l1#4': [
      T('Check it worked: list the <code>music</code> directory.', ran('ls', argEnds('music')), 'ls music', 'ls music'),
      T('Check it worked: list the <code>art</code> directory.', ran('ls', argEnds('art')), 'ls art', 'ls art'),
    ],
    'u4l1#6': [
      T('Make <code>work/2026/reports</code> in one command.', isDir(H('work/2026/reports')), 'mkdir -p work/2026/reports', 'mkdir with the -p option.'),
      T('Make <code>trips/europe/photos</code> in one command.', isDir(H('trips/europe/photos')), 'mkdir -p trips/europe/photos', 'mkdir with the -p option.'),
    ],
    'u4l1#7': [
      Q('What does <code>touch ideas.txt</code> do when <code>ideas.txt</code> does not exist?', ['Creates an empty file called ideas.txt', 'Shows an error', 'Opens it in an editor', 'Creates a directory'], 0),
      Q('Which command makes a new, empty <b>file</b>?', ['touch', 'mkdir', 'cat', 'pwd'], 0),
    ],
    'u4l1#9': [
      Q('How many directories does <code>mkdir "summer photos"</code> create?', ['1', '2', '0, it is an error', '3'], 0, 'The quotes keep the two words together as one name.'),
      Q('What does <code>mkdir -p a/b/c</code> do when none of them exist?', ['Creates a, then b inside it, then c inside that', 'Shows an error', 'Creates only c', 'Creates a, b and c side by side'], 0),
    ],
    // 4.2 Writing with echo
    'u4l2#1': [
      T('Start a packing list: put <code>socks</code> into <code>packing.txt</code>.', fileHas(H('packing.txt'), 'socks'), 'echo socks > packing.txt', 'echo the word, then > and the file name.'),
      T('Start a guest list: put <code>alice</code> into <code>guests.txt</code>.', fileHas(H('guests.txt'), 'alice'), 'echo alice > guests.txt', 'echo the name, then > and the file name.'),
    ],
    'u4l2#3': [
      T('Add <code>toothbrush</code> to the end of <code>packing.txt</code>.', fileHas(H('packing.txt'), 'socks', 'toothbrush'), 'echo toothbrush >> packing.txt', 'Two arrows (>>) add to the end.'),
      T('Add <code>bob</code> to the end of <code>guests.txt</code>.', fileHas(H('guests.txt'), 'alice', 'bob'), 'echo bob >> guests.txt', 'Two arrows (>>) add to the end.'),
    ],
    'u4l2#4': [
      T('Read your packing list.', ran('cat', argEnds('packing.txt')), 'cat packing.txt', 'cat packing.txt'),
      T('Read your guest list.', ran('cat', argEnds('guests.txt')), 'cat guests.txt', 'cat guests.txt'),
    ],
    'u4l2#5': [
      Q('<code>notes.txt</code> has 4 lines. You run <code>echo hi &gt;&gt; notes.txt</code>. How many lines does it have now?', ['5', '1', '4', '0'], 0, '>> adds one line to the end.'),
      Q('Which one keeps what is already in the file and adds to the end?', ['>>', '>', '<', '|'], 0),
    ],
    'u4l2#6': [
      T('Save the output of <code>pwd</code> into a file called <code>where.txt</code>.', fileHas(H('where.txt'), '/home/learner'), 'pwd > where.txt', 'Run pwd, and send its output into the file with >.'),
      T('Save a list of what is in <code>/etc</code> into a file called <code>etc.txt</code>.', fileHas(H('etc.txt'), 'hostname'), 'ls /etc > etc.txt', 'Run ls /etc, and send its output into the file with >.'),
    ],
    'u4l2#7': [
      F('Type the command that writes the line <b>done</b> into <code>status.txt</code>, replacing whatever is in it.', ['echo done > status.txt'], 'One arrow replaces.'),
      F('Type the command that adds the line <b>buy milk</b> to the end of <code>todo.txt</code>.', ['echo buy milk >> todo.txt'], 'Two arrows add to the end.'),
    ],
    // 4.3 Copy, move, rename
    'u4l3#1': [
      T('Make a backup copy of <code>todo.txt</code> called <code>todo-backup.txt</code>.', and(exists(H('todo.txt')), exists(H('todo-backup.txt'))), 'cp todo.txt todo-backup.txt', 'cp, then the original, then the new name.'),
      T('Copy <code>Documents/letter.txt</code> into your home directory as <code>letter-copy.txt</code>.', and(exists(H('Documents/letter.txt')), exists(H('letter-copy.txt'))), 'cp Documents/letter.txt letter-copy.txt', 'cp, then the original path, then the new name.'),
    ],
    'u4l3#3': [
      T('Rename <code>todo-backup.txt</code> to <code>old-todo.txt</code>.', and(exists(H('old-todo.txt')), gone(H('todo-backup.txt'))), 'mv todo-backup.txt old-todo.txt', 'mv, then the old name, then the new name.'),
      T('Rename <code>letter-copy.txt</code> to <code>draft.txt</code>.', and(exists(H('draft.txt')), gone(H('letter-copy.txt'))), 'mv letter-copy.txt draft.txt', 'mv, then the old name, then the new name.'),
    ],
    'u4l3#4': [
      T('Move <code>old-todo.txt</code> into the <code>projects</code> directory.', and(exists(H('projects/old-todo.txt')), gone(H('old-todo.txt'))), 'mv old-todo.txt projects', 'When the destination is a directory, the file goes inside it.'),
      T('Move <code>draft.txt</code> into the <code>Documents</code> directory.', and(exists(H('Documents/draft.txt')), gone(H('draft.txt'))), 'mv draft.txt Documents', 'When the destination is a directory, the file goes inside it.'),
    ],
    'u4l3#6': [
      Q('In <code>Pictures</code>, which names does <code>*.jpg</code> match?', ['cat.jpg and mountain.jpg', 'beach.png', 'Every file', 'Only a file literally called *.jpg'], 0),
      Q('Which names does <code>a*</code> match?', ['apple.txt and ant.jpg', 'Only a file literally called a*', 'banana.txt', 'Every file'], 0, '* stands for any characters, so a* is anything that starts with a.'),
    ],
    'u4l3#7': [
      T('Copy every <code>.jpg</code> file in <code>Pictures</code> into <code>projects</code> with one command.', and(exists(H('projects/cat.jpg')), exists(H('projects/mountain.jpg'))), 'cp Pictures/*.jpg projects', 'cp Pictures/*.jpg then the destination.'),
      T('Copy every <code>.txt</code> file in <code>Documents/recipes</code> into your home directory with one command.', and(exists(H('pancakes.txt')), exists(H('soup.txt'))), 'cp Documents/recipes/*.txt ~', 'Use *.txt in the path, and ~ (or .) as the destination.'),
    ],
    'u4l3#9': [
      T('Copy the <code>Documents</code> directory to <code>Documents-backup</code>.', isDir(H('Documents-backup/recipes')), 'cp -r Documents Documents-backup', 'Directories need cp -r.'),
      T('Copy the <code>Pictures</code> directory to <code>Pictures-old</code>.', exists(H('Pictures-old/cat.jpg')), 'cp -r Pictures Pictures-old', 'Directories need cp -r.'),
    ],
    // 4.4 Deleting
    'u4l4#1': [
      T('Delete <code>temp.txt</code>.', gone(H('temp.txt')), 'rm temp.txt', 'rm temp.txt'),
      T('Delete <code>trash.log</code>.', gone(H('trash.log')), 'rm trash.log', 'rm trash.log'),
    ],
    'u4l4#3': [
      T('Remove the empty directory <code>empty-drawer</code>.', gone(H('empty-drawer')), 'rmdir empty-drawer', 'rmdir empty-drawer'),
      T('Remove the empty directory <code>empty-jar</code>.', gone(H('empty-jar')), 'rmdir empty-jar', 'rmdir empty-jar'),
    ],
    'u4l4#4': [
      T('Now try <code>rmdir old-toys</code>. It has files in it, so expect an error. That is fine!', ranAny('rmdir', argEnds('old-toys')), 'rmdir old-toys', 'rmdir old-toys'),
      T('Now try <code>rmdir old-bills</code>. It has files in it, so expect an error. That is fine!', ranAny('rmdir', argEnds('old-bills')), 'rmdir old-bills', 'rmdir old-bills'),
    ],
    'u4l4#6': [
      T('Remove <code>old-toys</code> and its contents.', gone(H('old-toys')), 'rm -r old-toys', 'rm with the -r option.'),
      T('Remove <code>old-bills</code> and its contents.', gone(H('old-bills')), 'rm -r old-bills', 'rm with the -r option.'),
    ],
    'u4l4#7': [
      Q('Which command safely removes an <b>empty</b> directory called <code>drafts</code>?', ['rmdir drafts', 'rm drafts', 'delete drafts', 'mv drafts'], 0, 'rmdir refuses to remove a directory that still has files in it.'),
      Q('You deleted a file with <code>rm</code>. How do you get it back?', ['You can\'t. rm does not use a trash can', 'Run undo', 'Look in the trash can', 'Run rm -r'], 0),
    ],
    // 5.1 grep
    'u5l1#1': [
      T('Find the lines in <code>/var/log/syslog</code> that contain <code>cron</code>.', ran('grep', (a) => a.includes('cron') && argEnds('syslog')(a)), 'grep cron /var/log/syslog', 'grep, the word, then the file.'),
      T('Find the lines in <code>/var/log/syslog</code> that contain <code>nginx</code>.', ran('grep', (a) => a.includes('nginx') && argEnds('syslog')(a)), 'grep nginx /var/log/syslog', 'grep, the word, then the file.'),
    ],
    'u5l1#4': [
      Q('Which lines does <code>grep -i error</code> find?', ['Lines with error, Error or ERROR', 'Only lines with error in lowercase', 'Only lines with ERROR in capitals', 'Lines without error'], 0),
      Q('Which command finds coffee, Coffee or COFFEE in <code>todo.txt</code>?', ['grep -i coffee todo.txt', 'grep coffee todo.txt', 'grep COFFEE todo.txt', 'grep -coffee todo.txt'], 0),
    ],
    'u5l1#6': [
      T('Count how many lines in the syslog contain <code>cron</code>.', ran('grep', (a) => hasFlag('c')(a) && a.includes('cron')), 'grep -c cron /var/log/syslog', 'grep with the -c option.'),
      T('Count how many lines in the syslog contain <code>nginx</code>.', ran('grep', (a) => hasFlag('c')(a) && a.includes('nginx')), 'grep -c nginx /var/log/syslog', 'grep with the -c option.'),
    ],
    'u5l1#7': [
      T('Find which line of <code>todo.txt</code> mentions <code>grandma</code>, with its line number.', ran('grep', (a) => hasFlag('n')(a) && a.includes('grandma')), 'grep -n grandma todo.txt', 'grep with the -n option.'),
      T('Find which line of <code>todo.txt</code> mentions <code>plants</code>, with its line number.', ran('grep', (a) => hasFlag('n')(a) && a.includes('plants')), 'grep -n plants todo.txt', 'grep with the -n option.'),
    ],
    // 5.2 Pipes
    'u5l2#1': [
      T('Count how many things are in <code>/etc</code>, using a pipe.', and(piped('ls', 'wc'), (c) => c.cmds.some((x) => x.name === 'ls' && argEnds('/etc')(x.args))), 'ls /etc | wc -l', 'ls /etc, a pipe, then wc -l'),
      T('Count the lines of <code>todo.txt</code> using <code>cat</code> and a pipe.', and(piped('cat', 'wc'), (c) => c.cmds.some((x) => x.name === 'cat' && argEnds('todo.txt')(x.args))), 'cat todo.txt | wc -l', 'cat todo.txt, a pipe, then wc -l'),
    ],
    'u5l2#3': [
      T('Show <code>fruit.txt</code> in alphabetical order.', ran('sort', argEnds('fruit.txt')), 'sort fruit.txt', 'sort fruit.txt'),
      T('Show <code>notes.txt</code> in alphabetical order.', ran('sort', argEnds('notes.txt')), 'sort notes.txt', 'sort notes.txt'),
    ],
    'u5l2#5': [
      T('Count how many times each color appears in <code>colors.txt</code>. Two steps joined by a pipe: <code>sort</code> the file (no options needed), then send it into <code>uniq -c</code>.', and(piped('sort', 'uniq'), counted({ red: 4, blue: 2, green: 1 })), 'sort colors.txt | uniq -c', 'sort colors.txt, then a pipe, then uniq -c'),
      T('Count how many times each pet appears in <code>pets.txt</code>. Two steps joined by a pipe: <code>sort</code> the file (no options needed), then send it into <code>uniq -c</code>.', and(piped('sort', 'uniq'), counted({ cat: 3, dog: 2, fish: 1 })), 'sort pets.txt | uniq -c', 'sort pets.txt, then a pipe, then uniq -c'),
    ],
    'u5l2#6': [
      Q('What does the pipe <code>|</code> do?', ['Sends one command\'s output into the next command', 'Saves output to a file', 'Runs two unrelated commands at once', 'Deletes the output'], 0),
      Q('Why do you usually <code>sort</code> before <code>uniq</code>?', ['uniq only removes repeats that are next to each other', 'uniq only works on numbers', 'sort makes the text uppercase', 'You don\'t, it makes no difference'], 0),
    ],
    'u5l2#7': [
      T('Use a pipe to count how many syslog lines contain <code>cron</code>.', and(piped('grep', 'wc'), (c) => c.cmds.some((x) => x.name === 'grep' && x.args.includes('cron'))), 'grep cron /var/log/syslog | wc -l', 'grep cron /var/log/syslog | wc -l'),
      T('Use a pipe to count how many syslog lines contain <code>nginx</code>.', and(piped('grep', 'wc'), (c) => c.cmds.some((x) => x.name === 'grep' && x.args.includes('nginx'))), 'grep nginx /var/log/syslog | wc -l', 'grep nginx /var/log/syslog | wc -l'),
    ],
    // 5.3 find
    'u5l3#1': [
      T('Find where <code>style.css</code> is hiding, starting from your home directory.', ran('find', (a) => a.includes('-name') && a.includes('style.css')), 'find . -name style.css', 'find . -name style.css'),
      T('Find where <code>pancakes.txt</code> is hiding, starting from your home directory.', ran('find', (a) => a.includes('-name') && a.includes('pancakes.txt')), 'find . -name pancakes.txt', 'find . -name pancakes.txt'),
    ],
    'u5l3#3': [
      T('Find every <code>.jpg</code> file under your home directory.', ran('find', (a) => a.includes('-name') && a.some((x) => x.includes('*') && x.includes('jpg'))), 'find . -name "*.jpg"', 'find . -name "*.jpg" (keep the quotes)'),
      T('Find every <code>.md</code> file under your home directory.', ran('find', (a) => a.includes('-name') && a.some((x) => x.includes('*') && x.includes('md'))), 'find . -name "*.md"', 'find . -name "*.md" (keep the quotes)'),
    ],
    'u5l3#5': [
      T('List every <b>file</b> (not directory) under your home directory.', ran('find', (a) => a.includes('-type') && a.includes('f')), 'find ~ -type f', 'find ~ -type f'),
      T('List every directory under <code>/var</code>.', ran('find', (a) => a.includes('-type') && a.includes('d') && a.includes('/var')), 'find /var -type d', 'find /var -type d'),
    ],
    'u5l3#6': [
      Q('Which command finds all <b>directories</b> under <code>/etc</code>?', ['find /etc -type d', 'find /etc -name d', 'ls -d /etc', 'grep -d /etc'], 0),
      Q('What is the difference between <code>grep</code> and <code>find</code>?', ['grep searches inside files, find searches for files by name', 'They do the same thing', 'find searches inside files, grep searches by name', 'grep only works on directories'], 0),
    ],
    // 6.1 Who can do what
    'u6l1#3': [
      Q('A file shows <code>-rw-r--r--</code>. Can the <b>owner</b> run it as a program?', ['No', 'Yes', 'Only on weekends', 'Only if it is a directory'], 0, 'There is no x anywhere, so nobody can run it.'),
      Q('A file shows <code>-rwxrwxrwx</code>. Who can change it?', ['Everyone', 'Only the owner', 'Nobody', 'Only the group'], 0, 'Every group has w.'),
    ],
    'u6l1#4': [
      Q('What does the <code>w</code> permission allow?', ['Changing the file', 'Running it', 'Reading it', 'Hiding it'], 0),
      Q('In <code>rw-r--r--</code>, who can <b>write</b> to the file?', ['Only the owner', 'Everyone', 'Only the group', 'Nobody'], 0),
    ],
    // 6.2 Running scripts
    'u6l2#7': [
      Q('What permissions does <code>chmod 755 script.sh</code> give?', ['rwxr-xr-x', 'rw-r--r--', 'rwxrwxrwx', 'r-xr-xr-x'], 0, '7 = rwx for the owner, 5 = r-x for everyone else.'),
      Q('Which digit means <code>rw-</code>?', ['6', '7', '4', '5'], 0, 'r = 4 plus w = 2 makes 6.'),
    ],
    'u6l2#8': [
      T('Make <code>diary.txt</code> read-only for you, and off-limits to everyone else.', (c) => { const n = node(c, H('diary.txt')); return !!n && n.mode === 'r--------'; }, 'chmod 400 diary.txt', 'Read only = 4. Nothing = 0.'),
      T('Let yourself read and write <code>diary.txt</code>, let your group read it, and give everyone else nothing.', (c) => { const n = node(c, H('diary.txt')); return !!n && n.mode === 'rw-r-----'; }, 'chmod 640 diary.txt', 'rw- = 6, r-- = 4, --- = 0.'),
    ],
    // 6.3 sudo
    'u6l3#1': [
      T('Try to create a file in <code>/etc</code>: <code>touch /etc/banner</code>. It will be refused.', ranAny('touch', (a) => a.some((x) => x.startsWith('/etc'))), 'touch /etc/banner', 'touch /etc/banner'),
      T('Try to create a file in <code>/etc</code>: <code>touch /etc/welcome</code>. It will be refused.', ranAny('touch', (a) => a.some((x) => x.startsWith('/etc'))), 'touch /etc/welcome', 'touch /etc/welcome'),
    ],
    'u6l3#4': [
      T('Now create <code>/etc/banner</code> as root.', exists('/etc/banner'), 'sudo touch /etc/banner', 'Put sudo in front of the touch command.'),
      T('Now create <code>/etc/welcome</code> as root.', exists('/etc/welcome'), 'sudo touch /etc/welcome', 'Put sudo in front of the touch command.'),
    ],
    'u6l3#5': [
      Q('What is <b>root</b>?', ['The all-powerful admin user', 'Your home folder', 'A command that lists files', 'A kind of file'], 0),
      Q('What does <code>sudo whoami</code> print?', ['root', 'learner', 'sudo', 'Nothing'], 0, 'sudo runs the command as root, so whoami says root.'),
    ],
  };

  Object.assign(ALTS, {
    'ufl1#1': [
      Q('In <code>ls -a Pictures</code>, which part is the <b>argument</b> (what it works on)?', ['Pictures', 'ls', '-a', 'There is none'], 0),
      Q('In <code>wc -l todo.txt</code>, which part is the <b>command</b>?', ['wc', '-l', 'todo.txt', 'l'], 0),
    ],
    'ufl1#5': [
      Q('Which is written the usual way?', ['cat -n notes.txt', '-n cat notes.txt', 'cat n- notes.txt', 'cat -notes.txt n'], 0),
      Q('Why do options start with a dash?', ['So the command can tell them apart from file names', 'Because they are negative numbers', 'To hide them', 'They do not need one'], 0),
    ],
    'ufl1#8': [
      Q('How do you see every option <code>ls</code> has?', ['ls --help', 'ls -help-all', 'help ls --options', 'ls ?'], 0),
      Q('What is the long spelling of <code>ls -a</code>?', ['ls --all', 'ls -all', 'ls --a', 'ls -A-L-L'], 0),
    ],
    'ufl2#3': [
      Q('Which one means the same as <code>ls -l -h</code>?', ['ls -lh', 'ls -l h', 'ls lh', 'ls - lh'], 0),
      Q('Do <code>-la</code> and <code>-al</code> mean different things?', ['No, the order does not matter', 'Yes, the first letter runs first', 'Yes, -al is an error', 'Only with three or more letters'], 0),
    ],
    'ufl2#8': [
      Q('In <code>ls -l | wc -l</code>, what does the second <code>-l</code> do?', ['Tells wc to count lines', 'Gives a long listing', 'Nothing', 'Lists hidden files'], 0, 'Each option belongs to the command right before it.'),
      Q('In <code>head -n 5 notes.txt</code>, what is the <code>5</code>?', ['The value for -n: how many lines', 'A file name', 'A second command', 'The 5th file'], 0),
    ],
    'ufl3#5': [
      Q('What does adding <code>-v</code> to <code>mkdir</code> do?', ['Prints a message for each directory it creates', 'Shows the version', 'Makes hidden directories', 'Nothing'], 0),
      Q('Which <code>ls</code> option shows sizes like <code>2.9K</code>?', ['-h, together with -l', '-t', '-r', '-a'], 0),
    ],
    'ufl3#6': [
      Q('What does <code>rm -f</code> do?', ['Never complains about missing files and never asks', 'Finds the files first', 'Deletes only files, never directories', 'Deletes faster'], 0),
      Q('Which command copies a whole directory?', ['cp -r Documents backup', 'cp Documents backup', 'cp -v Documents backup', 'mv -r Documents backup'], 0),
    ],
    'ufl3#7': [
      F('Type the command that counts only the <b>lines</b> in <code>todo.txt</code>.', ['wc -l todo.txt', 'wc --lines todo.txt'], 'wc with the option for lines.'),
      F('Type the command that copies the directory <code>Pictures</code> to <code>pics</code>, and says what it copies.', ['cp -rv Pictures pics'], '-r for a directory, -v to report.'),
    ],
  });

  // Attach versions to their steps, and give every lesson a function that builds one version.
  const VERSIONS = 3;
  for (const u of UNITS) for (const l of u.lessons) {
    (l.steps || []).forEach((s, i) => { const a = ALTS[l.id + '#' + i]; if (a) { s.alt = a; delete ALTS[l.id + '#' + i]; } });
  }
  const unusedAlts = Object.keys(ALTS);
  // Version v of a step: v = 0 is the original. Always returns a fresh copy.
  function stepVersion(s, v) {
    const alt = v > 0 && s.alt ? s.alt[v - 1] : null;
    return Object.assign({}, s, alt || {}, { _order: null, version: alt ? v : 0 });
  }
  function lessonVersion(l, v) { return (l.steps || []).map((s) => stepVersion(s, v)); }

  // Attach versions for lessons added later (Part 2 lives in lessons2.js).
  function attachAlts(alts) {
    for (const u of UNITS) for (const l of u.lessons) {
      (l.steps || []).forEach((st, i) => { const a = alts[l.id + '#' + i]; if (a) { st.alt = a; delete alts[l.id + '#' + i]; } });
    }
    return Object.keys(alts);
  }
  /* ---------- Grading typed answers ----------
     A typed answer is right if it matches an accepted answer, or if it starts with the same
     command and does exactly the same thing when tried on a copy of the lesson's files:
     same output, same files, same working directory. So "echo hello world." and
     "ls -al" count, but "cd ~/var/log" (a different place) does not. */
  function gradeFill(step, input, worldFn) {
    const { Shell, stripMarks } = global.ShellPathOS;
    const norm = (x) => x.trim().replace(/["']/g, '').replace(/\s+/g, ' ').toLowerCase();
    if (step.answers.some((a) => norm(a) === norm(input))) return { ok: true };
    if (!worldFn) return { ok: false };
    const tryIt = (cmd) => {
      const sh = new Shell(worldFn(), HOME);
      const r = sh.run(cmd, { replay: true });
      const text = (k) => r.chunks.filter((c) => c.k === k).map((c) => stripMarks(c.t)).join('\n');
      return { sh, r, out: text('out'), err: text('err') };
    };
    const cleanOut = (o) => o.trim().toLowerCase().replace(/[.!?]+$/, '');
    const tree = (sh) => JSON.stringify(sh.fs.root, (k, v) => (k === 'mtime' ? undefined : v));
    let got;
    const firstWord = (x) => x.trim().split(/\s+/)[0];
    if (step.setup) { const base = worldFn; worldFn = () => { const w = base(); merge(w.home.learner, JSON.parse(JSON.stringify(step.setup))); return w; }; }
    try { got = tryIt(input); } catch (e) { return { ok: false }; }
    // "Make it executable" questions: any chmod that lets you run the file counts (700, u+x, 755...).
    if (step.runnable && firstWord(input) === firstWord(step.answers[0]) && got.r.code === 0) {
      const f = got.sh.fs.get(HOME + '/' + step.runnable);
      if (f && f.type === 'file' && f.mode[2] === 'x') return { ok: true, got };
    }
    // "Type the test" questions: a complete command built around the right test also counts,
    // like  if [ -z "$name" ]; then echo empty; fi  or  [ -z "$name" ] && echo empty
    if (step.usesTest && !/syntax error|unexpected end of file/.test(got.err) && step.answers.some((a) => norm(input).includes(norm(a)))) return { ok: true, got };
    try {
      const want = tryIt(step.answers[0]);
      const same = firstWord(input) === firstWord(step.answers[0]) && want.r.code === 0 && got.r.code === 0 &&
        !got.r.needInput && !got.r.editor && cleanOut(want.out) === cleanOut(got.out) &&
        want.sh.cwd === got.sh.cwd && tree(want.sh) === tree(got.sh);
      return { ok: same, got };
    } catch (e) { return { ok: false, got }; }
  }

  // Is a wrong typed answer just a spelling slip of an accepted one? Every word must match
  // except names (not options) that are one or two typos away. Returns the word they meant.
  function nearMiss(answers, input) {
    const { typoDistance, COMMANDS } = global.ShellPathOS;
    const toks = (x) => x.trim().replace(/["']/g, '').split(/\s+/);
    const got = toks(input);
    for (const a of answers) {
      const want = toks(a);
      if (want.length !== got.length) continue;
      const diffs = [];
      for (let k = 0; k < want.length; k++) if (want[k] !== got[k]) diffs.push(k);
      if (!diffs.length || diffs.length > 2) continue;
      const slips = diffs.every((k) => {
        const w = want[k], g = got[k];
        if (w.startsWith('-') || g.startsWith('-') || w.length < 3) return false;
        if (k === 0 && COMMANDS.includes(g)) return false; // a different real command is not a typo
        return typoDistance(w.toLowerCase(), g.toLowerCase()) <= (w.length >= 8 ? 2 : 1);
      });
      if (slips) return { typed: got[diffs[0]], meant: want[diffs[0]] };
    }
    return null;
  }

  UNITS.forEach((u) => { u.part = u.part || 1; });
  global.ShellPathCourse = {
    UNITS, HOME, VERSIONS, stepVersion, lessonVersion, unusedAlts, attachAlts, gradeFill, nearMiss,
    helpers: { world, merge, ran, ranAny, argEnds, hasFlag, cwdIs, node, exists, gone, isDir, fileHas, outHas, piped, and, countIs, dirCount, ACCESS, ACCESS_404, TOP_IP, Q, F, T },
  };
})(typeof window !== 'undefined' ? window : globalThis);
