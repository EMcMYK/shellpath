/* ShellPath simulated Linux: a tiny in-memory file system and a bash-like shell.
   Nothing here touches a real computer. */
(function (global) {
  'use strict';

  const HOME = '/home/learner';
  // Output color markers. They are stripped when output goes to a pipe or a file.
  const C = { dir: '\x01d', exe: '\x01x', match: '\x01m', end: '\x02' };
  const stripMarks = (s) => s.replace(/\x01./g, '').replace(/\x02/g, '');

  /* ---------- File system ---------- */

  function mkDir(owner, mode) {
    return { type: 'dir', children: {}, mode: mode || 'rwxr-xr-x', owner, mtime: Date.now() };
  }
  function mkFile(content, owner, mode) {
    return { type: 'file', content: content || '', mode: mode || 'rw-r--r--', owner, mtime: Date.now() };
  }
  const ownerFor = (abs) => (abs === HOME || abs.startsWith(HOME + '/') ? 'learner' : 'root');

  // spec: { name: "file content" | { __file, mode } | { __dir, mode, children } | { ...children } }
  function build(spec, abs) {
    const d = mkDir(ownerFor(abs || '/'));
    for (const [name, v] of Object.entries(spec)) {
      const p = (abs === '/' || !abs ? '' : abs) + '/' + name;
      if (typeof v === 'string') d.children[name] = mkFile(v, ownerFor(p));
      else if (v && v.__file !== undefined) d.children[name] = mkFile(v.__file, ownerFor(p), v.mode);
      else if (v && v.__dir) {
        const sub = build(v.children || {}, p);
        sub.mode = v.mode || sub.mode;
        d.children[name] = sub;
      } else d.children[name] = build(v, p);
    }
    return d;
  }

  class FS {
    constructor(spec) { this.root = build(spec, '/'); }
    norm(path, cwd) {
      if (path === undefined || path === '') path = '.';
      if (path === '~' || path.startsWith('~/')) path = HOME + path.slice(1);
      const parts = (path.startsWith('/') ? path : cwd + '/' + path).split('/');
      const out = [];
      for (const p of parts) {
        if (!p || p === '.') continue;
        if (p === '..') out.pop(); else out.push(p);
      }
      return '/' + out.join('/');
    }
    get(abs) {
      if (abs === '/') return this.root;
      let n = this.root;
      for (const p of abs.split('/').slice(1)) {
        if (!n || n.type !== 'dir') return null;
        n = n.children[p];
      }
      return n || null;
    }
    split(abs) {
      const i = abs.lastIndexOf('/');
      return [abs.slice(0, i) || '/', abs.slice(i + 1)];
    }
  }

  /* ---------- Helpers ---------- */

  const linesOf = (t) => (t === '' ? [] : t.replace(/\n$/, '').split('\n'));
  const res = (out, err, code) => ({ out: out || '', err: err || '', code: code === undefined ? (err ? 1 : 0) : code });

  // Long option names and the short letter each one means.
  const LONG = {
    all: 'a', recursive: 'r', force: 'f', parents: 'p', 'ignore-case': 'i', count: 'c', 'line-number': 'n',
    'invert-match': 'v', reverse: 'r', 'numeric-sort': 'n', unique: 'u', lines: 'l', words: 'w', bytes: 'c',
    chars: 'm', verbose: 'v', 'human-readable': 'h', quiet: 'q', silent: 'q', number: 'n', 'files-with-matches': 'l',
    'word-regexp': 'w', check: 'c', repeated: 'd', interactive: 'i',
  };
  const badOpt = (cmd, msg) => res('', `${cmd}: ${msg}\nTry '${cmd} --help' for more information.`, 2);

  // Split args into option letters and everything else. "-la" -> l, a. "--all" -> a.
  // With `allowed`, an option the command doesn't have is an error, like real Linux.
  function flags(args, allowed, cmd) {
    const f = new Set(); const rest = [];
    let done = false;
    for (const a of args) {
      if (!done && a === '--') { done = true; continue; }
      if (!done && a.startsWith('--') && a.length > 2) {
        const letter = LONG[a.slice(2)];
        if (!letter || (allowed && !allowed.includes(letter))) {
          if (allowed) return { f, rest, err: badOpt(cmd, `unrecognized option '${a}'`) };
          rest.push(a); continue;
        }
        f.add(letter); continue;
      }
      const digitsOnly = /^-\d+$/.test(a);
      if (!done && /^-[a-zA-Z0-9]+$/.test(a) && (!digitsOnly || (allowed && [...a.slice(1)].every((c) => allowed.includes(c))) || (!allowed && a === '-1'))) {
        for (const c of a.slice(1)) {
          if (allowed && !allowed.includes(c)) return { f, rest, err: badOpt(cmd, `invalid option -- '${c}'`) };
          f.add(c);
        }
        continue;
      }
      rest.push(a);
    }
    return { f, rest };
  }

  // head/tail style "-n 5", "-n5", "-5"
  function countArg(args, def) {
    let n = def; const rest = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-n') { n = parseInt(args[++i], 10); }
      else if (/^--lines=\d+$/.test(a)) n = parseInt(a.slice(8), 10);
      else if (/^-n\d+$/.test(a)) n = parseInt(a.slice(2), 10);
      else if (/^-\d+$/.test(a)) n = parseInt(a.slice(1), 10);
      else rest.push(a);
    }
    return { n, rest };
  }

  function globToRe(pat) {
    return new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
  }

  function modeFromOctal(o) {
    return o.split('').map((d) => {
      const v = parseInt(d, 10);
      return (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-');
    }).join('');
  }

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const pad2 = (n) => String(n).padStart(2, '0');

  const MAN = {
    pwd: 'print working directory: show where you are',
    ls: 'list directory contents.  -a all (hidden too)  -l long format',
    cd: 'change directory.  cd ..  goes up,  cd  or  cd ~  goes home',
    cat: 'print file contents.  -n number the lines',
    echo: 'print its arguments.  echo hi > file  writes to a file',
    head: 'show the first lines of a file.  -n N  for N lines',
    tail: 'show the last lines of a file.  -n N  for N lines',
    wc: 'count lines, words and characters.  -l lines only',
    mkdir: 'make directories.  -p  make parent directories too',
    touch: 'create an empty file, or update its time',
    rm: 'remove files.  -r  remove directories and their contents',
    rmdir: 'remove an empty directory',
    cp: 'copy files.  -r  copy directories',
    mv: 'move or rename files',
    grep: 'search for text in files.  -i ignore case  -n line numbers  -c count  -v invert  -r recursive',
    find: 'search for files.  find PATH -name "PATTERN" -type f|d',
    sort: 'sort lines.  -r reverse  -n numeric',
    uniq: 'drop repeated adjacent lines.  -c count them',
    cut: 'cut out fields.  cut -d " " -f 1 FILE',
    chmod: 'change permissions.  chmod +x FILE   chmod 644 FILE',
    whoami: 'print your user name',
    clear: 'clear the screen (or press Ctrl+L)',
    history: 'list the commands you have typed',
    tree: 'draw the directory tree',
    sudo: 'run a command as the superuser (root)',
    man: 'show help for a command',
    date: 'print the date and time',
    uname: 'print system information.  -a everything',
    hostname: 'print the computer name',
  };

  // What `COMMAND --help` prints (shortened from the real thing).
  const HELP = {
    ls: `Usage: ls [OPTION]... [FILE]...
List information about the FILEs (the current directory by default).

  -a, --all              do not hide entries starting with .
  -l                     use a long listing format
  -h, --human-readable   with -l, print sizes like 1.5K
  -r, --reverse          reverse the order
  -S                     sort by file size, largest first
  -t                     sort by time, newest first
  -1                     list one file per line
      --help             show this help`,
    cat: `Usage: cat [OPTION]... [FILE]...
Print FILEs to the screen, one after another.

  -n, --number           number all output lines
      --help             show this help`,
    wc: `Usage: wc [OPTION]... [FILE]...
Print line, word and byte counts for each FILE.

  -c, --bytes            print the byte counts
  -m, --chars            print the character counts
  -l, --lines            print the line counts
  -w, --words            print the word counts
      --help             show this help`,
    head: `Usage: head [OPTION]... [FILE]...
Print the first 10 lines of each FILE.

  -n, --lines=NUM        print the first NUM lines instead of 10
      --help             show this help`,
    tail: `Usage: tail [OPTION]... [FILE]...
Print the last 10 lines of each FILE.

  -n, --lines=NUM        print the last NUM lines instead of 10
      --help             show this help`,
    mkdir: `Usage: mkdir [OPTION]... DIRECTORY...
Create the DIRECTORY(ies), if they do not already exist.

  -p, --parents          make parent directories as needed, no error if existing
  -v, --verbose          print a message for each created directory
      --help             show this help`,
    rm: `Usage: rm [OPTION]... FILE...
Remove (unlink) the FILE(s).

  -f, --force            ignore files that don't exist, never ask
  -r, -R, --recursive    remove directories and their contents
  -v, --verbose          explain what is being done
      --help             show this help`,
    cp: `Usage: cp [OPTION]... SOURCE... DEST
Copy SOURCE to DEST, or several SOURCEs into a directory.

  -r, -R, --recursive    copy directories and everything in them
  -v, --verbose          explain what is being done
      --help             show this help`,
    mv: `Usage: mv [OPTION]... SOURCE... DEST
Rename SOURCE to DEST, or move SOURCE(s) into a directory.

  -v, --verbose          explain what is being done
      --help             show this help`,
    grep: `Usage: grep [OPTION]... PATTERN [FILE]...
Search for PATTERN in each FILE.

  -i, --ignore-case      ignore uppercase/lowercase differences
  -v, --invert-match     select the lines that do NOT match
  -w, --word-regexp      match only whole words
  -c, --count            print only a count of matching lines
  -n, --line-number      print the line number with each line
  -l, --files-with-matches  print only the names of matching files
  -r, --recursive        search every file in a directory
  -q, --quiet            print nothing; only the exit code says if it matched
      --help             show this help`,
    sort: `Usage: sort [OPTION]... [FILE]...
Write the lines of FILE(s) in sorted order.

  -n, --numeric-sort     compare as numbers
  -r, --reverse          reverse the result
  -u, --unique           drop repeated lines
  -c, --check            only check if the input is already sorted
      --help             show this help`,
    uniq: `Usage: uniq [OPTION]... [FILE]
Drop repeated lines that are next to each other.

  -c, --count            put the number of times each line appeared in front
  -d, --repeated         only print lines that were repeated
  -u, --unique           only print lines that were not repeated
      --help             show this help`,
    cut: `Usage: cut OPTION... [FILE]...
Print selected parts of each line.

  -d, --delimiter=DELIM  use DELIM to split the line (default: tab)
  -f, --fields=LIST      print only these fields, e.g. -f 1 or -f 1,3
      --help             show this help`,
    rmdir: `Usage: rmdir [OPTION]... DIRECTORY...
Remove the DIRECTORY(ies), if they are empty. (For a full directory, use rm -r.)

  -p, --parents          remove DIRECTORY and its empty parents too
  -v, --verbose          print a message for each directory removed
      --help             show this help`,
    find: `Usage: find [PATH...] [EXPRESSION]
Search for files in a directory tree.

  -name PATTERN          file name matches PATTERN, like "*.txt"
  -iname PATTERN         same, ignoring uppercase/lowercase
  -type f                only files
  -type d                only directories
      --help             show this help`,
    chmod: `Usage: chmod MODE FILE...
Change the permissions of each FILE.

  MODE can be letters, like +x  u+x  go-w,
  or three digits, like 755  644  600.
      --help             show this help`,
  };

  const TYPOS = { print: 'echo', say: 'echo', write: 'echo', dir: 'ls', cls: 'clear', type: 'cat', del: 'rm', copy: 'cp', move: 'mv', md: 'mkdir', sl: 'ls', 'cd..': 'cd ..', exit: null, quit: null };

  /* ---------- Shell ---------- */

  class Shell {
    constructor(spec, cwd) {
      this.fs = new FS(spec);
      this.cwd = cwd || HOME;
      this.oldpwd = this.cwd;
      this.user = 'learner';
      this.host = 'shellpath';
      this.history = [];
      this.depth = 0;
      this.env = newEnv();
      this.last = 0;
      this.inputs = [];
      this.rand = 1;
    }

    abs(p) { return this.fs.norm(p, this.cwd); }
    tildePath(p) { return p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p; }

    can(node, what) {
      if (this.user === 'root') return true;
      const i = { r: 0, w: 1, x: 2 }[what];
      const bits = node.owner === this.user ? node.mode.slice(0, 3) : node.mode.slice(6, 9);
      return bits[i] !== '-';
    }

    colorName(name, node, tty) {
      if (!tty || !node) return name;
      if (node.type === 'dir') return C.dir + name + C.end;
      if (node.mode.includes('x')) return C.exe + name + C.end;
      return name;
    }

    longLine(name, n, tty, human) {
      const d = new Date(n.mtime);
      const bytes = n.type === 'dir' ? 4096 : n.content.length;
      const size = !human || bytes < 1024 ? bytes : (bytes / 1024).toFixed(bytes < 10240 ? 1 : 0) + 'K';
      const date = `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      return `${n.type === 'dir' ? 'd' : '-'}${n.mode} 1 ${n.owner.padEnd(7)} ${n.owner.padEnd(7)} ${String(size).padStart(5)} ${date} ${this.colorName(name, n, tty)}`;
    }

    /* ================= Script engine =================
       lex() turns text into tokens, Parser builds a tree (lists, pipelines, if/for/while,
       functions), and execNode() runs it. Words are expanded at run time, so variables
       inside loops see their current values. */

    // Run one typed line (or several lines). Returns
    // { chunks:[{t,k}], code, cmds:[{name,args}], clear, editor, incomplete, needInput }
    run(line, opts) {
      opts = opts || {};
      const result = { chunks: [], code: 0, cmds: [], clear: false };
      let ast;
      try { ast = new Parser(lex(line)).parseProgram(); }
      catch (e) {
        if (e instanceof ShellError) {
          if (e.eof && opts.interactive) { result.incomplete = true; return result; }
          if (!opts.replay && line.trim()) this.history.push(oneLine(line));
          result.chunks.push({ t: 'bash: ' + e.message, k: 'err' }); result.code = 2; return result;
        }
        throw e;
      }
      if (!opts.replay && line.trim()) this.history.push(oneLine(line));
      const sink = new TermSink();
      const snapshot = { root: cloneTree(this.fs.root), cwd: this.cwd, oldpwd: this.oldpwd, env: cloneEnv(this.env), last: this.last, hist: this.history.length };
      this.inputs = (opts.inputs || []).slice();
      this.termSink = sink; this.cmdLog = result.cmds; this.steps = 0; this.depth = 0;
      const seed = opts.seed || (1 + (Date.now() % 32768)); this.rand = seed; result.seed = seed;
      const io = { stdin: null, sink, tty: true, result };
      try {
        result.code = this.last = this.execNode(ast, io);
      } catch (f) {
        if (f instanceof NeedInput) {
          // Undo everything, show what was printed so far and wait for the player's input.
          this.fs.root = snapshot.root; this.cwd = snapshot.cwd; this.oldpwd = snapshot.oldpwd; this.env = snapshot.env; this.last = snapshot.last;
          result.needInput = true;
        } else if (f instanceof Flow && f.kind === 'exit') {
          result.code = this.last = f.code;
          sink.write('logout\n(this terminal stays open. use the quit button to leave the lesson)\n', 'err');
        } else if (f instanceof Flow && f.kind === 'abort') {
          result.code = this.last = 1;
          sink.write('bash: stopped after ' + STEP_LIMIT + ' steps. Is there a loop that never ends?\n', 'err');
        } else if (f instanceof Flow) {
          result.code = this.last = 1;
        } else throw f;
      }
      this.termSink = null;
      if (result.needInput) {
        // The text after the last newline is the question `read -p` is asking.
        const last = sink.chunks[sink.chunks.length - 1];
        if (last && last.k === 'out' && !last.t.endsWith('\n')) {
          const k = last.t.lastIndexOf('\n');
          result.prompt = last.t.slice(k + 1); last.t = last.t.slice(0, k + 1);
        }
      }
      result.chunks = sink.chunks.map((c) => ({ t: c.t.replace(/\n$/, ''), k: c.k })).filter((c) => c.t !== '' || c.k === 'out');
      if (!result.chunks.length) result.chunks = [];
      result.editor = io.result.editor;
      return result;
    }

    // A copy of this shell (same files, cwd and variables) for testing what a script does.
    fork() {
      const s = new Shell({}, this.cwd);
      s.fs.root = cloneTree(this.fs.root); s.env = cloneEnv(this.env); s.oldpwd = this.oldpwd;
      return s;
    }

    /* ----- variables ----- */
    getVar(name) {
      const e = this.env;
      switch (name) {
        case '?': return String(this.last);
        case '#': return String(e.params.length);
        case '@': case '*': return e.params.join(' ');
        case '0': return e.name;
        case '$': return '4242';
        case '!': return '';
        case 'RANDOM': this.rand = (this.rand * 1103515245 + 12345) % 2147483648; return String(Math.floor(this.rand / 65536) % 32768);
        case 'PWD': return this.cwd;
        case 'OLDPWD': return this.oldpwd;
        case 'USER': return this.user;
        case 'LINENO': return String(this.curLine || 0);
      }
      if (/^\d+$/.test(name)) return e.params[parseInt(name, 10) - 1] || '';
      for (let k = e.locals.length - 1; k >= 0; k--) if (e.locals[k].has(name)) return e.locals[k].get(name);
      return e.vars.has(name) ? e.vars.get(name) : '';
    }
    setVar(name, v) {
      const e = this.env;
      for (let k = e.locals.length - 1; k >= 0; k--) if (e.locals[k].has(name)) { e.locals[k].set(name, v); return; }
      e.vars.set(name, v);
    }
    assign(a) {
      const v = this.expandWord(a.value, { noSplit: true, noGlob: true }).join(' ');
      this.setVar(a.name, a.append ? this.getVar(a.name) + v : v);
    }

    /* ----- expansion ----- */
    expandWord(w, opts) {
      opts = opts || {};
      const out = [];
      for (const wd of braceExpand(w)) out.push(...this.expandOne(wd, opts));
      return out;
    }
    expandOne(w, opts) {
      const fields = [{ s: '', g: false, q: false }];
      const add = (text, quoted, globbable) => {
        const f = fields[fields.length - 1];
        f.s += text; if (quoted) f.q = true;
        if (globbable && /[*?]/.test(text)) f.g = true;
      };
      w.parts.forEach((p, idx) => {
        if (p.k === 'lit') {
          let v = p.v;
          if (idx === 0 && p.q === 0 && (v === '~' || v.startsWith('~/'))) v = this.getVar('HOME') + v.slice(1);
          add(v, p.q !== 0, p.q === 0);
          return;
        }
        if (p.k === 'var' && p.name === '@' && p.q === 2 && !p.braced) {
          this.env.params.forEach((v, j) => { if (j > 0) fields.push({ s: '', g: false, q: true }); add(v, true, false); });
          return;
        }
        const v = p.k === 'var' ? this.varValue(p) : p.k === 'cmd' ? this.cmdSub(p.src) : String(this.arith(p.src));
        if (p.q === 0 && !opts.noSplit) {
          v.split(/[ \t\n]+/).forEach((piece, j) => { if (j > 0) fields.push({ s: '', g: false, q: false }); add(piece, false, true); });
        } else add(v, p.q !== 0 || opts.noSplit, false);
      });
      const kept = fields.filter((f) => f.q || f.s !== '');
      const final = [];
      for (const f of kept) {
        if (f.g && !opts.noGlob) final.push(...this.glob(f.s)); else final.push(f.s);
      }
      return final;
    }
    expandDq(s) {
      if (s === '') return '';
      const toks = lex('"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\\\\\$/g, '\\$') + '"');
      return this.expandWord(toks[0], { noSplit: true, noGlob: true }).join('');
    }
    varValue(p) {
      const nm = p.name;
      if (!p.braced) return this.getVar(nm);
      let m;
      if ((m = /^#([A-Za-z_]\w*|\d+)$/.exec(nm))) return String(this.getVar(m[1]).length);
      if (nm === '#@' || nm === '#*') return String(this.env.params.length);
      if ((m = /^([A-Za-z_]\w*|\d+)(:?)([-=+?])(.*)$/.exec(nm))) {
        const cur = this.getVar(m[1]); const empty = m[2] ? cur === '' : !this.isSet(m[1]);
        const word = this.expandDq(m[4]);
        switch (m[3]) {
          case '-': return empty ? word : cur;
          case '=': if (empty) { this.setVar(m[1], word); return word; } return cur;
          case '+': return empty ? '' : word;
          case '?': if (empty) throw new ShellError(`${m[1]}: ${word || 'parameter null or not set'}`); return cur;
        }
      }
      if ((m = /^([A-Za-z_]\w*)(\^\^|,,|\^|,)$/.exec(nm))) {
        const v = this.getVar(m[1]);
        if (m[2] === '^^') return v.toUpperCase();
        if (m[2] === ',,') return v.toLowerCase();
        if (m[2] === '^') return v.charAt(0).toUpperCase() + v.slice(1);
        return v.charAt(0).toLowerCase() + v.slice(1);
      }
      if ((m = /^([A-Za-z_]\w*)(\/\/?)([^/]*)\/?(.*)$/.exec(nm))) {
        const v = this.getVar(m[1]); const pat = this.expandDq(m[3]); const rep = this.expandDq(m[4]);
        if (!pat) return v;
        const re = new RegExp(globToRe(pat).source.slice(1, -1), m[2] === '//' ? 'g' : '');
        return v.replace(re, () => rep);
      }
      if ((m = /^([A-Za-z_]\w*|\d+)(##?|%%?)(.*)$/.exec(nm))) {
        const v = this.getVar(m[1]); const re = globToRe(this.expandDq(m[3]));
        const longest = m[2].length === 2;
        if (m[2][0] === '#') {
          if (longest) { for (let k = v.length; k >= 0; k--) if (re.test(v.slice(0, k))) return v.slice(k); }
          else { for (let k = 0; k <= v.length; k++) if (re.test(v.slice(0, k))) return v.slice(k); }
        } else {
          if (longest) { for (let k = 0; k <= v.length; k++) if (re.test(v.slice(k))) return v.slice(0, k); }
          else { for (let k = v.length; k >= 0; k--) if (re.test(v.slice(k))) return v.slice(0, k); }
        }
        return v;
      }
      if ((m = /^([A-Za-z_]\w*):(-?\d+)(?::(\d+))?$/.exec(nm))) {
        const v = this.getVar(m[1]); let start = parseInt(m[2], 10); if (start < 0) start = Math.max(0, v.length + start);
        return m[3] !== undefined ? v.substr(start, parseInt(m[3], 10)) : v.slice(start);
      }
      if (/^([A-Za-z_]\w*|\d+|[@*#?$!])$/.test(nm)) return this.getVar(nm);
      throw new ShellError(`\${${nm}}: bad substitution`);
    }
    isSet(name) {
      if (/^\d+$/.test(name)) return parseInt(name, 10) <= this.env.params.length;
      for (const l of this.env.locals) if (l.has(name)) return true;
      return this.env.vars.has(name) || ['HOME', 'USER', 'PWD'].includes(name);
    }
    glob(pat) {
      const slash = pat.lastIndexOf('/');
      const dirPart = slash >= 0 ? pat.slice(0, slash + 1) : '';
      const base = slash >= 0 ? pat.slice(slash + 1) : pat;
      if (/[*?]/.test(dirPart) || !/[*?]/.test(base)) return [pat];
      const dir = this.fs.get(this.abs(dirPart || '.'));
      if (!dir || dir.type !== 'dir') return [pat];
      const re = globToRe(base);
      const hits = Object.keys(dir.children)
        .filter((n) => re.test(n) && (base.startsWith('.') || !n.startsWith('.')))
        .sort().map((n) => dirPart + n);
      return hits.length ? hits : [pat];
    }
    cmdSub(src) {
      const cap = new CaptureSink(this.curSink || new NullSink());
      let ast;
      try { ast = new Parser(lex(src)).parseProgram(); }
      catch (e) { if (e instanceof ShellError) { cap.parent.write('bash: ' + e.message + '\n', 'err'); return ''; } throw e; }
      this.subshell(() => {
        try { this.last = this.execNode(ast, { stdin: null, sink: cap, tty: false, result: {} }); }
        catch (f) { if (f instanceof Flow && f.kind === 'exit') this.last = f.code; else throw f; }
      });
      return stripMarks(cap.text).replace(/\n+$/, '');
    }
    subshell(fn) {
      const saved = { env: this.env, cwd: this.cwd, oldpwd: this.oldpwd };
      this.env = cloneEnv(this.env);
      try { return fn(); } finally { this.env = saved.env; this.cwd = saved.cwd; this.oldpwd = saved.oldpwd; }
    }

    /* ----- arithmetic: $(( )) and (( )) ----- */
    arith(src) {
      const self = this;
      const text = this.expandDq(src);
      const toks = text.match(/\d+|[A-Za-z_]\w*|\*\*=?|<<=?|>>=?|\+\+|--|&&|\|\||[<>=!]=|[-+*/%&|^]=|[-+*/%<>=!~?:()&|^,]|\S/g) || [];
      let i = 0;
      const peek = () => toks[i];
      const isName = (t) => t && /^[A-Za-z_]\w*$/.test(t);
      const fail = () => { throw new ShellError(`${text.trim()}: syntax error in expression (error token is "${toks.slice(i).join(' ') || text.trim()}")`); };
      const getv = (name) => {
        const v = self.getVar(name).trim();
        if (v === '') return 0;
        if (/^-?\d+$/.test(v)) return parseInt(v, 10);
        try { return self.arith(v); } catch (e) { return 0; }
      };
      const ASSIGN = ['=', '+=', '-=', '*=', '/=', '%=', '**='];
      function expr() { const v = assign(); while (peek() === ',') { i++; return assign(); } return v; }
      function assign() {
        if (isName(peek()) && ASSIGN.includes(toks[i + 1])) {
          const name = toks[i]; const op = toks[i + 1]; i += 2;
          const r = assign(); const cur = getv(name);
          const v = op === '=' ? r : binop(op.slice(0, -1), cur, r);
          self.setVar(name, String(v)); return v;
        }
        return ternary();
      }
      function ternary() {
        const c = or();
        if (peek() === '?') { i++; const a = assign(); if (peek() !== ':') fail(); i++; const b = assign(); return c ? a : b; }
        return c;
      }
      function or() { let l = and(); while (peek() === '||') { i++; const r = and(); l = l || r ? 1 : 0; } return l; }
      function and() { let l = eq(); while (peek() === '&&') { i++; const r = eq(); l = l && r ? 1 : 0; } return l; }
      function eq() { let l = rel(); while (peek() === '==' || peek() === '!=') { const o = toks[i++]; const r = rel(); l = (o === '==' ? l === r : l !== r) ? 1 : 0; } return l; }
      function rel() { let l = add(); while (['<', '>', '<=', '>='].includes(peek())) { const o = toks[i++]; const r = add(); l = (o === '<' ? l < r : o === '>' ? l > r : o === '<=' ? l <= r : l >= r) ? 1 : 0; } return l; }
      function add() { let l = mul(); while (peek() === '+' || peek() === '-') { const o = toks[i++]; const r = mul(); l = binop(o, l, r); } return l; }
      function mul() { let l = pow(); while (['*', '/', '%'].includes(peek())) { const o = toks[i++]; const r = pow(); l = binop(o, l, r); } return l; }
      function pow() { const l = unary(); if (peek() === '**') { i++; const r = pow(); return Math.pow(l, r); } return l; }
      function unary() {
        const t = peek();
        if (t === '!') { i++; return unary() ? 0 : 1; }
        if (t === '-') { i++; return -unary(); }
        if (t === '+') { i++; return unary(); }
        if ((t === '++' || t === '--') && isName(toks[i + 1])) { i++; const name = toks[i++]; const v = getv(name) + (t === '++' ? 1 : -1); self.setVar(name, String(v)); return v; }
        return postfix();
      }
      function postfix() {
        const t = peek();
        if (isName(t) && (toks[i + 1] === '++' || toks[i + 1] === '--')) { i += 2; const v = getv(t); self.setVar(t, String(v + (toks[i - 1] === '++' ? 1 : -1))); return v; }
        return primary();
      }
      function primary() {
        const t = toks[i++];
        if (t === undefined) fail();
        if (/^\d+$/.test(t)) return parseInt(t, 10);
        if (isName(t)) return getv(t);
        if (t === '(') { const v = expr(); if (toks[i++] !== ')') fail(); return v; }
        i--; fail();
      }
      function binop(o, a, b) {
        switch (o) {
          case '+': return a + b; case '-': return a - b; case '*': return a * b;
          case '/': if (b === 0) throw new ShellError('division by 0'); return Math.trunc(a / b);
          case '%': if (b === 0) throw new ShellError('division by 0'); return a % b;
          case '**': return Math.pow(a, b);
        }
        return 0;
      }
      if (!toks.length) return 0;
      const v = expr();
      if (i < toks.length) fail();
      return v;
    }

    /* ----- running the tree ----- */
    execNode(n, io) {
      if (++this.steps > STEP_LIMIT) throw new Flow('abort', 1);
      switch (n.type) {
        case 'list': { let c = 0; for (const it of n.items) c = this.execNode(it, io); return c; }
        case 'andor': {
          let c = this.execNode(n.left, io);
          if ((n.op === '&&') === (c === 0)) c = this.execNode(n.right, io);
          return (this.last = c);
        }
        case 'pipeline': {
          let c;
          if (n.cmds.length === 1) c = this.execNode(n.cmds[0], io);
          else {
            let stdin = io.stdin;
            for (let k = 0; k < n.cmds.length; k++) {
              const last = k === n.cmds.length - 1;
              const cap = last ? null : new CaptureSink(io.sink);
              c = this.execNode(n.cmds[k], { stdin, sink: last ? io.sink : cap, tty: last && io.tty, result: io.result });
              if (!last) stdin = new Stream(stripMarks(cap.text));
            }
          }
          if (n.neg) c = c === 0 ? 1 : 0;
          return (this.last = c);
        }
        case 'simple':
          return (this.last = this.withRedirs(n.redirs, io, (io2) => this.execSimple(n, io2)));
        case 'if':
          return this.withRedirs(n.redirs, io, (io2) => {
            for (const b of n.branches) if (this.execNode(b.cond, io2) === 0) return this.execNode(b.body, io2);
            return n.elseBody ? this.execNode(n.elseBody, io2) : 0;
          });
        case 'for':
          return this.withRedirs(n.redirs, io, (io2) => {
            const vals = [];
            if (n.items) { for (const w of n.items) vals.push(...this.expandWord(w)); } else vals.push(...this.env.params);
            return this.loop(io2, (k) => { if (k >= vals.length) return false; this.setVar(n.name, vals[k]); return true; }, n.body);
          });
        case 'cfor':
          return this.withRedirs(n.redirs, io, (io2) => {
            if (n.init.trim()) this.arith(n.init);
            return this.loop(io2, (k) => { if (k > 0 && n.step.trim()) this.arith(n.step); return !n.cond.trim() || this.arith(n.cond) !== 0; }, n.body);
          });
        case 'while':
          return this.withRedirs(n.redirs, io, (io2) => this.loop(io2, () => { const c = this.execNode(n.cond, io2); return n.until ? c !== 0 : c === 0; }, n.body));
        case 'group':
          return this.withRedirs(n.redirs, io, (io2) => this.execNode(n.body, io2));
        case 'subshell':
          return this.withRedirs(n.redirs, io, (io2) => this.subshell(() => {
            try { return this.execNode(n.body, io2); } catch (f) { if (f instanceof Flow && f.kind === 'exit') return f.code; throw f; }
          }));
        case 'func':
          this.env.funcs.set(n.name, n.body); return 0;
        case 'arithcmd':
          try { return (this.last = this.arith(n.src) !== 0 ? 0 : 1); }
          catch (e) { if (e instanceof ShellError) { io.sink.write(this.errPrefix() + e.message + '\n', 'err'); return (this.last = 1); } throw e; }
      }
      return 0;
    }
    loop(io, more, body) {
      let c = 0; this.loopDepth = (this.loopDepth || 0) + 1;
      try {
        for (let k = 0; more(k); k++) {
          if (++this.steps > STEP_LIMIT) throw new Flow('abort', 1);
          try { c = this.execNode(body, io); }
          catch (f) {
            if (f instanceof Flow && (f.kind === 'break' || f.kind === 'continue')) {
              if (f.code > 1) { f.code--; throw f; }
              if (f.kind === 'break') break; else continue;
            }
            throw f;
          }
        }
      } finally { this.loopDepth--; }
      return c;
    }
    errPrefix() { return this.depth > 0 ? `${this.env.name}: line ${this.curLine}: ` : 'bash: '; }

    withRedirs(redirs, io, fn) {
      if (!redirs || !redirs.length) return fn(io);
      let stdin = io.stdin, outT = io.sink, errT = io.sink, errAsOut = false, tty = io.tty;
      const files = [];
      for (const r of redirs) {
        if (r.op === '2>&1') { errAsOut = true; errT = outT; continue; }
        if (r.op === '<<<') { stdin = new Stream(this.expandWord(r.target, { noSplit: true, noGlob: true }).join(' ') + '\n'); continue; }
        const target = this.expandWord(r.target, { noSplit: true }).join(' ');
        if (r.op === '<') {
          const n = this.fs.get(this.abs(target));
          let e = null;
          if (!n) e = `${target}: No such file or directory`;
          else if (n.type === 'dir') e = `${target}: Is a directory`;
          else if (!this.can(n, 'r')) e = `${target}: Permission denied`;
          if (e) { io.sink.write(this.errPrefix() + e + '\n', 'err'); return 1; }
          stdin = new Stream(n.content);
          continue;
        }
        const append = r.op.endsWith('>>');
        const e = this.writeFile(target, '', append);
        if (e) { io.sink.write(e.replace(/^bash: /, this.errPrefix()) + '\n', 'err'); return 1; }
        const file = { path: target, text: '', write(t) { this.text += t; } };
        files.push(file);
        if (r.op === '>' || r.op === '>>') { outT = file; tty = false; }
        else if (r.op === '2>' || r.op === '2>>') errT = file;
        else if (r.op === '&>') { outT = file; errT = file; tty = false; }
      }
      const sink = {
        write: (t, k) => {
          const tgt = k === 'err' ? errT : outT;
          if (tgt === io.sink) io.sink.write(t, k === 'err' && !errAsOut ? 'err' : 'out');
          else tgt.write(k === 'err' ? t : stripMarks(t), 'out');
        },
      };
      const c = fn({ stdin, sink, tty, result: io.result });
      for (const f of files) { if (f.text) this.writeFile(f.path, f.text, true); }
      return c;
    }

    execSimple(n, io) {
      this.curSink = io.sink;
      if (n.line) this.curLine = n.line;
      let argv;
      try {
        argv = [];
        for (const w of n.words) argv.push(...this.expandWord(w));
        if (!argv.length) { for (const a of n.assigns) this.assign(a); return n.words.length ? this.last : 0; }
        for (const a of n.assigns) this.assign(a);
      } catch (e) {
        if (e instanceof ShellError) { io.sink.write(this.errPrefix() + e.message + '\n', 'err'); return 1; }
        throw e;
      }
      const [name, ...args] = argv;
      if (this.depth === 0 && this.cmdLog) this.cmdLog.push({ name, args });
      return this.runCommand(name, args, io);
    }
    runCommand(name, args, io) {
      let r;
      if (this.env.funcs.has(name)) return this.callFunction(name, args, io);
      if (name.includes('/')) r = this.runFile(name, args, io, false);
      else if (Object.prototype.hasOwnProperty.call(CMDS, name) && args.includes('--help') && (HELP[name] || MAN[name]) && name !== 'echo') {
        r = res(HELP[name] || `Usage: ${name} ...\n${name} - ${MAN[name]}`);
      } else if (Object.prototype.hasOwnProperty.call(CMDS, name)) {
        try { r = CMDS[name].call(this, args, io); }
        catch (e) { if (e instanceof ShellError) r = res('', `${name}: ${e.message}`, 1); else throw e; }
      } else r = this.notFound(name);
      if (typeof r === 'number') return r;
      if (r.out !== '' && r.out != null) io.sink.write(r.raw ? r.out : r.out + '\n', 'out');
      if (r.err) {
        let e = r.err;
        if (this.depth > 0 && (r.code === 127 || SCRIPT_BUILTINS.has(name))) e = this.errPrefix() + e.replace(/^bash: /, '');
        io.sink.write(e + '\n', 'err');
      }
      return r.code;
    }
    notFound(name) {
      if (name in TYPOS) {
        const s = TYPOS[name];
        if (s) return res('', `${name}: command not found. On Linux, try: ${s}`, 127);
      }
      if (['vim', 'vi', 'emacs', 'code', 'gedit'].includes(name)) {
        return res('', `${name}: not available here. ShellPath has nano: try  nano FILE`, 127);
      }
      if (name === '[[') return res('', '[[: ShellPath supports single brackets. Use  [ ... ]  instead', 127);
      if (name.length > 1 && name.startsWith('[') && name !== '[[') return res('', `${name}: command not found. (Missing a space? [ is a command of its own and needs spaces around it:  [ ${name.slice(1)} ... ])`, 127);
      const near = Object.keys(CMDS).filter((c) => /^[a-z]/.test(c) && c.length > 1 && typoDistance(c, name) === 1);
      if (near.length && name.length > 2) return res('', `${name}: command not found. Did you mean: ${near.slice(0, 3).join(', ')}?`, 127);
      return res('', `${name}: command not found`, 127);
    }
    callFunction(name, args, io) {
      const e = this.env; const savedParams = e.params;
      e.params = args; e.locals.push(new Map()); this.funcDepth = (this.funcDepth || 0) + 1;
      try { return this.execNode(e.funcs.get(name), io); }
      catch (f) { if (f instanceof Flow && f.kind === 'return') return f.code; throw f; }
      finally { e.params = savedParams; e.locals.pop(); this.funcDepth--; }
    }
    // Run a script file in a child shell: it gets its own variables, $1.. and working directory.
    runFile(path, args, io, viaBash) {
      const n = this.fs.get(this.abs(path));
      const label = viaBash ? path : path;
      if (!n) return res('', `bash: ${label}: No such file or directory`, 127);
      if (n.type === 'dir') return res('', `bash: ${label}: Is a directory`, 126);
      if (!viaBash && !this.can(n, 'x')) return res('', `bash: ${label}: Permission denied`, 126);
      if (!this.can(n, 'r')) return res('', `bash: ${label}: Permission denied`, 126);
      if (this.depth > 8) return res('', 'bash: too many nested scripts', 1);
      const first = n.content.split('\n')[0];
      if (!viaBash && first.startsWith('#!') && !/\b(bash|sh)\b/.test(first)) {
        return res('', `bash: ${label}: ${first.slice(2).trim()}: bad interpreter: No such file or directory`, 126);
      }
      let ast;
      try { ast = new Parser(lex(n.content)).parseProgram(); }
      catch (e) {
        if (e instanceof ShellError) return res('', `${label}: line ${e.line || lineCount(n.content)}: ${e.message}`, 2);
        throw e;
      }
      const saved = { env: this.env, cwd: this.cwd, oldpwd: this.oldpwd, line: this.curLine };
      this.env = childEnv(this.env, args, label); this.depth++;
      try { return this.execNode(ast, io); }
      catch (f) { if (f instanceof Flow && (f.kind === 'exit' || f.kind === 'return')) return f.code; throw f; }
      finally { this.env = saved.env; this.cwd = saved.cwd; this.oldpwd = saved.oldpwd; this.depth--; this.curLine = saved.line; }
    }
    // source / . : run a file in the current shell, so its variables and functions stay.
    sourceFile(path, args, io) {
      const n = this.fs.get(this.abs(path));
      if (!n || n.type !== 'file') return res('', `bash: ${path}: No such file or directory`, 1);
      let ast;
      try { ast = new Parser(lex(n.content)).parseProgram(); }
      catch (e) { if (e instanceof ShellError) return res('', `${path}: line ${e.line || 1}: ${e.message}`, 2); throw e; }
      const savedParams = this.env.params; if (args.length) this.env.params = args;
      try { return this.execNode(ast, io); }
      catch (f) { if (f instanceof Flow && f.kind === 'return') return f.code; throw f; }
      finally { this.env.params = savedParams; }
    }

    writeFile(path, text, append) {
      const p = this.abs(path);
      if (p === '/dev/null') return null;
      const n = this.fs.get(p);
      if (n && n.type === 'dir') return `bash: ${path}: Is a directory`;
      if (n) {
        if (!this.can(n, 'w')) return `bash: ${path}: Permission denied`;
        n.content = append ? n.content + text : text; n.mtime = Date.now(); return null;
      }
      const [dp, base] = this.fs.split(p);
      const dir = this.fs.get(dp);
      if (!dir || dir.type !== 'dir') return `bash: ${path}: No such file or directory`;
      if (!this.can(dir, 'w')) return `bash: ${path}: Permission denied`;
      dir.children[base] = mkFile(text, this.user);
      return null;
    }

    readInputs(cmd, files, stdin) {
      if (!files.length) return { items: [{ name: null, text: streamText(stdin) }] };
      const items = []; const errs = [];
      for (const f of files) {
        if (f === '-') { items.push({ name: '-', text: streamText(stdin) }); continue; }
        const n = this.fs.get(this.abs(f));
        if (!n) errs.push(`${cmd}: ${f}: No such file or directory`);
        else if (n.type === 'dir') errs.push(`${cmd}: ${f}: Is a directory`);
        else if (!this.can(n, 'r')) errs.push(`${cmd}: ${f}: Permission denied`);
        else items.push({ name: f, text: n.content });
      }
      return { items, err: errs.join('\n') };
    }

    // kept for older callers
    exec(name, args, io) { return this.runCommand(name, args, io); }

    /* Tab completion. Returns { line, options } */
    complete(line) {
      const m = /(\S*)$/.exec(line);
      const word = m[1];
      const before = line.slice(0, line.length - word.length);
      const firstWord = !before.trim() || /[|;&]\s*$/.test(before);
      let cands = [];
      if (firstWord && !word.includes('/')) {
        cands = Object.keys(CMDS).filter((c) => c.startsWith(word) && /^[a-z]/.test(c)).map((c) => ({ text: c, dir: false }));
      } else {
        const slash = word.lastIndexOf('/');
        const dirPart = slash >= 0 ? word.slice(0, slash + 1) : '';
        const base = slash >= 0 ? word.slice(slash + 1) : word;
        const dir = this.fs.get(this.abs(dirPart || '.'));
        if (dir && dir.type === 'dir') {
          cands = Object.keys(dir.children)
            .filter((n) => n.startsWith(base) && (base.startsWith('.') || !n.startsWith('.')))
            .sort()
            .map((n) => ({ text: dirPart + n, dir: dir.children[n].type === 'dir', show: n }));
        }
      }
      if (!cands.length) return { line, options: [] };
      if (cands.length === 1) {
        const c = cands[0];
        return { line: before + c.text + (c.dir ? '/' : ' '), options: [] };
      }
      let prefix = cands[0].text;
      for (const c of cands) while (!c.text.startsWith(prefix)) prefix = prefix.slice(0, -1);
      return { line: before + (prefix.length > word.length ? prefix : word), options: cands.map((c) => (c.show || c.text) + (c.dir ? '/' : '')) };
    }
  }

  /* ---------- Engine pieces outside the class ---------- */
  const STEP_LIMIT = 20000;
  // Builtins whose errors bash reports with the script name and line number.
  const SCRIPT_BUILTINS = new Set(['[', 'test', 'cd', 'read', 'shift', 'local', 'return', 'break', 'continue', 'export', 'let', 'printf', 'source', '.', 'exit', 'declare', 'unset']);
  class Flow { constructor(kind, code) { this.kind = kind; this.code = code; } }
  class NeedInput { }
  class ShellError extends Error { constructor(msg, eof, line) { super(msg); this.eof = !!eof; this.line = line; } }
  class Stream {
    constructor(text) { this.buf = text || ''; this.pos = 0; }
    readLine() {
      if (this.pos >= this.buf.length) return null;
      const i = this.buf.indexOf('\n', this.pos);
      let line;
      if (i < 0) { line = this.buf.slice(this.pos); this.pos = this.buf.length; } else { line = this.buf.slice(this.pos, i); this.pos = i + 1; }
      return line;
    }
    readAll() { const t = this.buf.slice(this.pos); this.pos = this.buf.length; return t; }
  }
  const streamText = (s) => (s == null ? '' : typeof s === 'string' ? s : s.readAll());
  class TermSink {
    constructor() { this.chunks = []; }
    write(t, k) {
      if (!t) return;
      const last = this.chunks[this.chunks.length - 1];
      if (last && last.k === k) last.t += t; else this.chunks.push({ t, k });
    }
  }
  class CaptureSink { constructor(parent) { this.text = ''; this.parent = parent; } write(t, k) { if (k === 'out') this.text += t; else this.parent.write(t, k); } }
  class NullSink { write() { } }

  const cloneTree = (n) => (typeof structuredClone === 'function' ? structuredClone(n) : JSON.parse(JSON.stringify(n)));
  function newEnv() {
    return {
      vars: new Map([['HOME', HOME], ['SHELL', '/bin/bash'], ['PATH', '/usr/local/bin:/usr/bin:/bin'], ['HOSTNAME', 'shellpath']]),
      exported: new Set(['HOME', 'SHELL', 'PATH', 'HOSTNAME']), funcs: new Map(), params: [], name: 'bash', locals: [],
    };
  }
  function cloneEnv(e) {
    return { vars: new Map(e.vars), exported: new Set(e.exported), funcs: new Map(e.funcs), params: e.params.slice(), name: e.name, locals: e.locals.map((m) => new Map(m)) };
  }
  function childEnv(e, args, name) {
    const vars = new Map();
    for (const k of e.exported) if (e.vars.has(k)) vars.set(k, e.vars.get(k));
    return { vars, exported: new Set(e.exported), funcs: new Map(), params: args, name, locals: [] };
  }
  const lineCount = (s) => s.split('\n').length;
  // Edit distance where swapping two neighbors counts as one typo (Damerau-Levenshtein).
  function typoDistance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  // Join a multi-line command into one history line, the way bash does.
  function oneLine(src) {
    const lines = src.split('\n').map((l) => l.trim()).filter(Boolean);
    let out = lines[0] || '';
    for (const l of lines.slice(1)) out += /(\bthen|\bdo|\belse|\{|\||&&|;)$/.test(out) ? ' ' + l : '; ' + l;
    return out;
  }

  // {a,b,c} and {1..5} expansion on unquoted text.
  function braceExpand(w) {
    for (let k = 0; k < w.parts.length; k++) {
      const p = w.parts[k];
      if (p.k !== 'lit' || p.q !== 0) continue;
      const m = /\{([^{}\s]*)\}/.exec(p.v);
      if (!m) continue;
      const inner = m[1]; let alts = null; let r;
      if ((r = /^(-?\d+)\.\.(-?\d+)(?:\.\.(\d+))?$/.exec(inner))) {
        const a = parseInt(r[1], 10), b = parseInt(r[2], 10), st = Math.max(1, parseInt(r[3] || '1', 10));
        alts = []; if (Math.abs(b - a) / st > 1000) continue;
        const width = (r[1].startsWith('0') && r[1].length > 1) ? r[1].length : 0;
        for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? st : -st) alts.push(width ? String(x).padStart(width, '0') : String(x));
      } else if ((r = /^([a-zA-Z])\.\.([a-zA-Z])$/.exec(inner))) {
        const a = r[1].charCodeAt(0), b = r[2].charCodeAt(0); alts = [];
        for (let x = a; a <= b ? x <= b : x >= b; x += a <= b ? 1 : -1) alts.push(String.fromCharCode(x));
      } else if (inner.includes(',')) alts = inner.split(',');
      if (!alts) continue;
      const out = [];
      for (const alt of alts) {
        const parts = w.parts.slice();
        parts[k] = Object.assign({}, p, { v: p.v.slice(0, m.index) + alt + p.v.slice(m.index + m[0].length) });
        out.push(...braceExpand(Object.assign({}, w, { parts })));
      }
      return out;
    }
    return [w];
  }

  /* ----- lexer ----- */
  function lex(src) {
    const toks = []; let i = 0; let line = 1; let cur = null;
    const word = () => cur || (cur = { type: 'word', parts: [], line });
    const lit = (v, q) => {
      const w = word(); const last = w.parts[w.parts.length - 1];
      if (last && last.k === 'lit' && last.q === q) last.v += v; else w.parts.push({ k: 'lit', v, q });
    };
    const endWord = () => {
      if (!cur) return;
      const p = cur.parts;
      cur.lit = p.length === 1 && p[0].k === 'lit' && p[0].q === 0 ? p[0].v : null;
      toks.push(cur); cur = null;
    };
    // index of the ")" that closes, starting at depth d
    const readParens = (j, d) => {
      let q = null;
      for (; j < src.length; j++) {
        const ch = src[j];
        if (q) { if (ch === '\\' && q === '"') { j++; continue; } if (ch === q) q = null; continue; }
        if (ch === "'" || ch === '"') { q = ch; continue; }
        if (ch === '\\') { j++; continue; }
        if (ch === '\n') line++;
        if (ch === '(') d++;
        else if (ch === ')') { d--; if (d === 0) return j; }
      }
      throw new ShellError("unexpected end of file while looking for matching `)'", true, line);
    };
    const readDollar = (q) => {
      const n = src[i + 1];
      if (src.startsWith('$((', i)) { const j = readParens(i + 3, 2); word().parts.push({ k: 'arith', src: src.slice(i + 3, j - 1), q }); i = j + 1; return; }
      if (n === '(') { const j = readParens(i + 2, 1); word().parts.push({ k: 'cmd', src: src.slice(i + 2, j), q }); i = j + 1; return; }
      if (n === '{') {
        const j = src.indexOf('}', i + 2);
        if (j < 0) throw new ShellError("unexpected end of file while looking for matching `}'", true, line);
        word().parts.push({ k: 'var', name: src.slice(i + 2, j), q, braced: true }); i = j + 1; return;
      }
      if (n && /[A-Za-z_]/.test(n)) { const m = /^[A-Za-z_]\w*/.exec(src.slice(i + 1)); word().parts.push({ k: 'var', name: m[0], q }); i += 1 + m[0].length; return; }
      if (n && /[0-9#@*?$!]/.test(n)) { word().parts.push({ k: 'var', name: n, q }); i += 2; return; }
      lit('$', q); i++;
    };
    const readBacktick = (q) => {
      const j = src.indexOf('`', i + 1);
      if (j < 0) throw new ShellError("unexpected end of file while looking for matching ``'", true, line);
      word().parts.push({ k: 'cmd', src: src.slice(i + 1, j), q }); i = j + 1;
    };
    while (i < src.length) {
      const c = src[i];
      if (c === '\\') {
        if (src[i + 1] === '\n') { i += 2; line++; continue; }
        if (i + 1 < src.length) { lit(src[i + 1], 1); i += 2; continue; }
        i++; continue;
      }
      if (c === ' ' || c === '\t' || c === '\r') { endWord(); i++; continue; }
      if (c === '\n') { endWord(); toks.push({ type: 'nl', line }); line++; i++; continue; }
      if (c === '#' && !cur) { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (!cur && src.startsWith('((', i)) { const j = readParens(i + 2, 2); toks.push({ type: 'arith', src: src.slice(i + 2, j - 1), line }); i = j + 1; continue; }
      if (c === '>' && cur && cur.parts.length === 1 && cur.parts[0].k === 'lit' && cur.parts[0].q === 0 && cur.parts[0].v === '2') {
        cur = null;
        if (src.startsWith('>&1', i)) { toks.push({ type: 'op', v: '2>&1', line }); i += 3; }
        else if (src.startsWith('>>', i)) { toks.push({ type: 'op', v: '2>>', line }); i += 2; }
        else { toks.push({ type: 'op', v: '2>', line }); i++; }
        continue;
      }
      const op = ['&&', '||', '>>', '&>', '<<<', '>', '<', '|', ';', '&', '(', ')'].find((o) => src.startsWith(o, i));
      if (op) { endWord(); toks.push({ type: 'op', v: op, line }); i += op.length; continue; }
      if (c === "'") {
        const j = src.indexOf("'", i + 1);
        if (j < 0) throw new ShellError("unexpected end of file while looking for matching `''", true, line);
        lit(src.slice(i + 1, j), 1); line += (src.slice(i + 1, j).match(/\n/g) || []).length; i = j + 1; continue;
      }
      if (c === '"') {
        lit('', 2); i++;
        while (i < src.length && src[i] !== '"') {
          const d = src[i];
          if (d === '\\' && i + 1 < src.length && '"\\$`\n'.includes(src[i + 1])) { if (src[i + 1] !== '\n') lit(src[i + 1], 2); else line++; i += 2; continue; }
          if (d === '$') { readDollar(2); continue; }
          if (d === '`') { readBacktick(2); continue; }
          if (d === '\n') line++;
          lit(d, 2); i++;
        }
        if (i >= src.length) throw new ShellError('unexpected end of file while looking for matching `"\'', true, line);
        i++; continue;
      }
      if (c === '$') { readDollar(0); continue; }
      if (c === '`') { readBacktick(0); continue; }
      lit(c, 0); i++;
    }
    endWord();
    return toks;
  }

  /* ----- parser ----- */
  const REDIR = new Set(['>', '>>', '<', '2>', '2>>', '2>&1', '&>', '<<<']);
  const RESERVED_END = new Set(['then', 'elif', 'else', 'fi', 'do', 'done', '}']);
  class Parser {
    constructor(toks) { this.t = toks; this.i = 0; }
    peek(o) { return this.t[this.i + (o || 0)]; }
    isW(tok, w) { return !!tok && tok.type === 'word' && tok.lit === w; }
    isOp(tok, v) { return !!tok && tok.type === 'op' && (v === undefined || tok.v === v); }
    err(tok) {
      if (!tok) throw new ShellError('syntax error: unexpected end of file', true, this.t.length ? this.t[this.t.length - 1].line : 1);
      const shown = tok.type === 'op' ? tok.v : tok.type === 'nl' ? 'newline' : tok.type === 'arith' ? '((' : (tok.lit || 'word');
      throw new ShellError(`syntax error near unexpected token \`${shown}'`, false, tok.line);
    }
    expect(w) { const t = this.peek(); if (!this.isW(t, w)) this.err(t); this.i++; }
    skipNL() { while (this.peek() && this.peek().type === 'nl') this.i++; }
    skipSep() { while (this.peek() && (this.peek().type === 'nl' || this.isOp(this.peek(), ';'))) this.i++; }
    parseProgram() { const l = this.parseList(new Set()); if (this.peek()) this.err(this.peek()); return l; }
    parseList(stops) {
      const items = [];
      for (;;) {
        this.skipSep();
        const t = this.peek();
        if (!t) break;
        if (t.type === 'word' && stops.has(t.lit)) break;
        if (this.isOp(t, ')') && stops.has(')')) break;
        if (t.type === 'word' && RESERVED_END.has(t.lit)) this.err(t);
        items.push(this.parseAndOr());
        const s = this.peek();
        if (!s) break;
        if (s.type === 'nl' || this.isOp(s, ';') || this.isOp(s, '&')) { this.i++; continue; }
        if (s.type === 'word' && stops.has(s.lit)) break;
        if (this.isOp(s, ')') && stops.has(')')) break;
        this.err(s);
      }
      return { type: 'list', items };
    }
    parseAndOr() {
      let left = this.parsePipeline();
      while (this.isOp(this.peek(), '&&') || this.isOp(this.peek(), '||')) {
        const op = this.peek().v; this.i++; this.skipNL();
        left = { type: 'andor', op, left, right: this.parsePipeline() };
      }
      return left;
    }
    parsePipeline() {
      let neg = false;
      if (this.isW(this.peek(), '!')) { neg = true; this.i++; }
      const cmds = [this.parseCommand()];
      while (this.isOp(this.peek(), '|')) { this.i++; this.skipNL(); cmds.push(this.parseCommand()); }
      return { type: 'pipeline', cmds, neg };
    }
    parseCommand() {
      const t = this.peek();
      if (!t) this.err(t);
      let node = null;
      if (t.type === 'word' && t.lit) {
        switch (t.lit) {
          case 'if': node = this.parseIf(); break;
          case 'for': node = this.parseFor(); break;
          case 'while': case 'until': node = this.parseWhile(); break;
          case '{': this.i++; node = { type: 'group', body: this.parseList(new Set(['}'])) }; this.expect('}'); break;
          case 'function': {
            this.i++; const n = this.peek();
            if (!n || n.type !== 'word' || !n.lit) this.err(n);
            this.i++;
            if (this.isOp(this.peek(), '(')) { this.i++; if (!this.isOp(this.peek(), ')')) this.err(this.peek()); this.i++; }
            this.skipNL(); node = { type: 'func', name: n.lit, body: this.parseCommand() }; break;
          }
        }
        if (!node && /^[A-Za-z_][\w-]*$/.test(t.lit) && this.isOp(this.peek(1), '(') && this.isOp(this.peek(2), ')')) {
          this.i += 3; this.skipNL(); node = { type: 'func', name: t.lit, body: this.parseCommand() };
        }
      }
      if (!node && this.isOp(t, '(')) {
        this.i++; node = { type: 'subshell', body: this.parseList(new Set([')'])) };
        if (!this.isOp(this.peek(), ')')) this.err(this.peek());
        this.i++;
      }
      if (!node && t.type === 'arith') { this.i++; node = { type: 'arithcmd', src: t.src }; }
      if (!node) return this.parseSimple();
      node.redirs = this.parseRedirs();
      return node;
    }
    parseRedirs() {
      const r = [];
      for (;;) {
        const t = this.peek();
        if (!this.isOp(t) || !REDIR.has(t.v)) break;
        this.i++;
        if (t.v === '2>&1') { r.push({ op: t.v }); continue; }
        const target = this.peek();
        if (!target || target.type !== 'word') this.err(target);
        this.i++; r.push({ op: t.v, target });
      }
      return r;
    }
    parseSimple() {
      const assigns = [], words = [], redirs = [];
      const first = this.peek();
      for (;;) {
        const t = this.peek();
        if (t && t.type === 'word') {
          const p0 = t.parts[0];
          const m = !words.length && p0 && p0.k === 'lit' && p0.q === 0 && /^([A-Za-z_]\w*)(\+?)=/.exec(p0.v);
          if (m) {
            const rest = Object.assign({}, t, { parts: [Object.assign({}, p0, { v: p0.v.slice(m[0].length) }), ...t.parts.slice(1)] });
            assigns.push({ name: m[1], append: !!m[2], value: rest });
          } else words.push(t);
          this.i++; continue;
        }
        if (this.isOp(t) && REDIR.has(t.v)) { redirs.push(...this.parseRedirs()); continue; }
        break;
      }
      if (!assigns.length && !words.length && !redirs.length) this.err(this.peek());
      return { type: 'simple', assigns, words, redirs, line: first && first.line };
    }
    parseIf() {
      this.expect('if');
      const branches = []; let elseBody = null;
      let cond = this.parseList(new Set(['then'])); this.expect('then');
      let body = this.parseList(new Set(['elif', 'else', 'fi']));
      branches.push({ cond, body });
      for (;;) {
        const t = this.peek();
        if (this.isW(t, 'elif')) {
          this.i++; cond = this.parseList(new Set(['then'])); this.expect('then');
          body = this.parseList(new Set(['elif', 'else', 'fi'])); branches.push({ cond, body }); continue;
        }
        if (this.isW(t, 'else')) { this.i++; elseBody = this.parseList(new Set(['fi'])); }
        this.expect('fi'); break;
      }
      return { type: 'if', branches, elseBody };
    }
    parseFor() {
      this.expect('for');
      const t = this.peek();
      if (t && t.type === 'arith') {
        this.i++;
        const parts = t.src.split(';');
        if (parts.length !== 3) this.err(t);
        this.skipSep(); this.expect('do');
        const body = this.parseList(new Set(['done'])); this.expect('done');
        return { type: 'cfor', init: parts[0], cond: parts[1], step: parts[2], body };
      }
      if (!t || t.type !== 'word' || !t.lit || !/^[A-Za-z_]\w*$/.test(t.lit)) this.err(t);
      this.i++;
      let items = null; this.skipNL();
      if (this.isW(this.peek(), 'in')) {
        this.i++; items = [];
        while (this.peek() && this.peek().type === 'word') { items.push(this.peek()); this.i++; }
      }
      this.skipSep(); this.expect('do');
      const body = this.parseList(new Set(['done'])); this.expect('done');
      return { type: 'for', name: t.lit, items, body };
    }
    parseWhile() {
      const until = this.peek().lit === 'until'; this.i++;
      const cond = this.parseList(new Set(['do'])); this.expect('do');
      const body = this.parseList(new Set(['done'])); this.expect('done');
      return { type: 'while', until, cond, body };
    }
  }

  /* ---------- Commands ---------- */

  const CMDS = {
    pwd() { return res(this.cwd); },
    whoami() { return res(this.user); },
    hostname() { return res(this.host); },
    uname(args) {
      return res(args.includes('-a') ? 'Linux shellpath 6.8.0-shellpath #1 SMP x86_64 GNU/Linux' : 'Linux');
    },
    date() {
      const d = new Date();
      return res(`${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${d.getFullYear()}`);
    },
    echo(args) {
      if (args[0] === '-n') args = args.slice(1);
      return res(args.join(' '));
    },
    clear(args, io) { io.result.clear = true; return res(); },
    history() {
      return res(this.history.map((h, i) => `${String(i + 1).padStart(5)}  ${h}`).join('\n'));
    },
    help() {
      return res('Commands you can use here:\n\n' + Object.keys(MAN).sort().map((k) => '  ' + k.padEnd(9) + MAN[k]).join('\n') + '\n\nType  man COMMAND  for a short description.');
    },
    man(args) {
      if (!args.length) return res('', 'What manual page do you want?\nFor example, try  man ls', 1);
      const k = args[0];
      if (!MAN[k]) return res('', `No manual entry for ${k}`, 16);
      return res(`${k.toUpperCase()}\n\n  ${k} - ${MAN[k]}`);
    },
    sudo(args, io) {
      if (!args.length) return res('', 'usage: sudo COMMAND', 1);
      const prev = this.user; this.user = 'root';
      try { return this.exec(args[0], args.slice(1), io); } finally { this.user = prev; }
    },

    cd(args) {
      let target = args[0];
      if (args.length > 1) return res('', 'bash: cd: too many arguments', 1);
      if (target === undefined) target = HOME;
      if (target === '-') target = this.oldpwd;
      const p = this.abs(target);
      const n = this.fs.get(p);
      if (!n) return res('', `bash: cd: ${args[0]}: No such file or directory`, 1);
      if (n.type !== 'dir') return res('', `bash: cd: ${args[0]}: Not a directory`, 1);
      if (!this.can(n, 'x')) return res('', `bash: cd: ${args[0]}: Permission denied`, 1);
      this.oldpwd = this.cwd; this.cwd = p;
      return res(args[0] === '-' ? p : '');
    },

    ls(args, io) {
      const { f, rest, err: optErr } = flags(args, 'alhrtS1', 'ls');
      if (optErr) return optErr;
      const targets = rest.length ? rest : ['.'];
      const out = []; const err = [];
      const all = f.has('a'); const long = f.has('l'); const one = f.has('1') || !io.tty;
      targets.forEach((t, ti) => {
        const p = this.abs(t); const n = this.fs.get(p);
        if (!n) { err.push(`ls: cannot access '${t}': No such file or directory`); return; }
        if (n.type === 'file') { out.push(long ? this.longLine(t, n, io.tty, f.has('h')) : this.colorName(t, n, io.tty)); return; }
        if (!this.can(n, 'r')) { err.push(`ls: cannot open directory '${t}': Permission denied`); return; }
        let names = Object.keys(n.children).sort((a, b) => a.replace(/^\./, '').localeCompare(b.replace(/^\./, '')));
        const sizeOf = (x) => (x.type === 'dir' ? 4096 : x.content.length);
        if (f.has('S')) names.sort((a, b) => sizeOf(n.children[b]) - sizeOf(n.children[a]));
        else if (f.has('t')) names.sort((a, b) => n.children[b].mtime - n.children[a].mtime);
        if (f.has('r')) names.reverse();
        if (!all) names = names.filter((x) => !x.startsWith('.'));
        else names = ['.', '..', ...names];
        const nodeOf = (nm) => (nm === '.' ? n : nm === '..' ? this.fs.get(this.fs.norm('..', p)) : n.children[nm]);
        if (targets.length > 1) out.push((ti ? '\n' : '') + t + ':');
        if (long) {
          out.push('total ' + names.length * 4);
          names.forEach((nm) => out.push(this.longLine(nm, nodeOf(nm), io.tty, f.has('h'))));
        } else if (names.length) {
          const items = names.map((nm) => this.colorName(nm, nodeOf(nm), io.tty));
          out.push(items.join(one ? '\n' : '  '));
        }
      });
      return res(out.join('\n'), err.join('\n'), err.length ? 2 : 0);
    },

    tree(args, io) {
      const start = args[0] || '.';
      const root = this.fs.get(this.abs(start));
      if (!root || root.type !== 'dir') return res('', `${start} [error opening dir]`, 2);
      const lines = [this.colorName(start, root, io.tty)];
      let dirs = 0, files = 0;
      const walk = (node, prefix) => {
        const names = Object.keys(node.children).filter((n) => !n.startsWith('.')).sort();
        names.forEach((nm, i) => {
          const c = node.children[nm]; const lastOne = i === names.length - 1;
          lines.push(prefix + (lastOne ? '└── ' : '├── ') + this.colorName(nm, c, io.tty));
          if (c.type === 'dir') { dirs++; walk(c, prefix + (lastOne ? '    ' : '│   ')); } else files++;
        });
      };
      walk(root, '');
      lines.push('', `${dirs} director${dirs === 1 ? 'y' : 'ies'}, ${files} file${files === 1 ? '' : 's'}`);
      return res(lines.join('\n'));
    },

    cat(args, io) {
      const { f, rest, err: optErr } = flags(args, 'n', 'cat');
      if (optErr) return optErr;
      const { items, err } = this.readInputs('cat', rest, io.stdin);
      let text = items.map((x) => x.text.replace(/\n$/, '')).filter((x, i) => x !== '' || items[i].text !== '').join('\n');
      if (f.has('n')) text = linesOf(text).map((l, i) => `${String(i + 1).padStart(6)}  ${l}`).join('\n');
      return res(text, err);
    },

    head(args, io) { return headTail.call(this, 'head', args, io); },
    tail(args, io) { return headTail.call(this, 'tail', args, io); },

    wc(args, io) {
      const { f, rest, err: optErr } = flags(args, 'lwcm', 'wc');
      if (optErr) return optErr;
      const { items, err } = this.readInputs('wc', rest, io.stdin);
      if (f.has('m')) f.add('c');
      const only = f.has('l') || f.has('w') || f.has('c');
      const rows = items.map((x) => {
        const l = (x.text.match(/\n/g) || []).length;
        const w = x.text.split(/\s+/).filter(Boolean).length;
        const c = x.text.length;
        const nums = [];
        if (!only || f.has('l')) nums.push(l);
        if (!only || f.has('w')) nums.push(w);
        if (!only || f.has('c')) nums.push(c);
        return nums.join(' ') + (x.name ? ' ' + x.name : '');
      });
      return res(rows.join('\n'), err);
    },

    mkdir(args) {
      const { f, rest, err: optErr } = flags(args, 'pv', 'mkdir');
      if (optErr) return optErr;
      if (!rest.length) return res('', 'mkdir: missing operand', 1);
      const errs = []; const made = [];
      for (const name of rest) {
        const p = this.abs(name);
        if (this.fs.get(p)) { if (!f.has('p')) errs.push(`mkdir: cannot create directory '${name}': File exists`); continue; }
        const parts = p.split('/').slice(1);
        let node = this.fs.root; let ok = true;
        for (let i = 0; i < parts.length; i++) {
          const isLast = i === parts.length - 1;
          let next = node.children[parts[i]];
          if (!next) {
            if (!isLast && !f.has('p')) { errs.push(`mkdir: cannot create directory '${name}': No such file or directory`); ok = false; break; }
            if (!this.can(node, 'w')) { errs.push(`mkdir: cannot create directory '${name}': Permission denied`); ok = false; break; }
            next = node.children[parts[i]] = mkDir(this.user);
            if (f.has('v')) { const tp = name.replace(/\/+$/, '').split('/'); made.push(`mkdir: created directory '${tp.slice(0, tp.length - (parts.length - 1 - i)).join('/') || '/'}'`); }
          } else if (next.type !== 'dir') { errs.push(`mkdir: cannot create directory '${name}': Not a directory`); ok = false; break; }
          node = next;
        }
        if (!ok) continue;
      }
      return res(made.join('\n'), errs.join('\n'));
    },

    touch(args) {
      if (!args.length) return res('', 'touch: missing file operand', 1);
      const errs = [];
      for (const a of args) {
        const p = this.abs(a); const n = this.fs.get(p);
        if (n) { n.mtime = Date.now(); continue; }
        const [dp, base] = this.fs.split(p); const dir = this.fs.get(dp);
        if (!dir || dir.type !== 'dir') errs.push(`touch: cannot touch '${a}': No such file or directory`);
        else if (!this.can(dir, 'w')) errs.push(`touch: cannot touch '${a}': Permission denied`);
        else dir.children[base] = mkFile('', this.user);
      }
      return res('', errs.join('\n'));
    },

    rm(args) {
      const { f, rest, err: optErr } = flags(args, 'rRfvi', 'rm');
      if (optErr) return optErr;
      if (!rest.length) return res('', 'rm: missing operand', 1);
      const errs = []; const said = [];
      for (const a of rest) {
        const p = this.abs(a);
        if (p === '/') { errs.push("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe (please don't)"); continue; }
        const n = this.fs.get(p);
        if (!n) { if (!f.has('f')) errs.push(`rm: cannot remove '${a}': No such file or directory`); continue; }
        if (n.type === 'dir' && !(f.has('r') || f.has('R'))) { errs.push(`rm: cannot remove '${a}': Is a directory`); continue; }
        if (this.cwd === p || this.cwd.startsWith(p + '/')) { errs.push(`rm: cannot remove '${a}': you are standing inside it. cd somewhere else first`); continue; }
        const [dp, base] = this.fs.split(p); const dir = this.fs.get(dp);
        if (!this.can(dir, 'w')) { errs.push(`rm: cannot remove '${a}': Permission denied`); continue; }
        if (f.has('v')) {
          const walk = (x, label) => { if (x.type === 'dir') { for (const k of Object.keys(x.children)) walk(x.children[k], label + '/' + k); said.push(`removed directory '${label}'`); } else said.push(`removed '${label}'`); };
          walk(n, a.replace(/\/$/, ''));
        }
        delete dir.children[base];
      }
      return res(said.join('\n'), errs.join('\n'));
    },

    rmdir(args) {
      const { f, rest, err: optErr } = flags(args, 'pv', 'rmdir');
      if (optErr) return optErr;
      args = rest;
      if (!args.length) return res('', 'rmdir: missing operand', 1);
      const errs = []; const said = [];
      for (const a of args) {
        const p = this.abs(a); const n = this.fs.get(p);
        if (!n) errs.push(`rmdir: failed to remove '${a}': No such file or directory`);
        else if (n.type !== 'dir') errs.push(`rmdir: failed to remove '${a}': Not a directory`);
        else if (Object.keys(n.children).length) errs.push(`rmdir: failed to remove '${a}': Directory not empty`);
        else {
          const [dp, base] = this.fs.split(p); const dir = this.fs.get(dp);
          if (!this.can(dir, 'w')) errs.push(`rmdir: failed to remove '${a}': Permission denied`);
          else { delete dir.children[base]; if (f.has('v')) said.push(`rmdir: removing directory, '${a}'`); }
        }
      }
      return res(said.join('\n'), errs.join('\n'));
    },

    cp(args) { return copyMove.call(this, 'cp', args); },
    mv(args) { return copyMove.call(this, 'mv', args); },

    grep(args, io) {
      const { f, rest, err: optErr } = flags(args, 'icnvrlqw', 'grep');
      if (optErr) return optErr;
      if (!rest.length) return res('', 'usage: grep [-icnvr] PATTERN [FILE...]', 2);
      const [pat, ...files] = rest;
      let re;
      try { re = new RegExp(f.has('w') ? `\\b(?:${pat})\\b` : pat, f.has('i') ? 'i' : ''); }
      catch (e) { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), f.has('i') ? 'i' : ''); }
      const reG = new RegExp(re.source, re.flags + 'g');
      let inputs; let err = '';
      if (f.has('r')) {
        inputs = [];
        const starts = files.length ? files : ['.'];
        for (const s of starts) {
          const n = this.fs.get(this.abs(s));
          if (!n) { err += `grep: ${s}: No such file or directory\n`; continue; }
          const walk = (node, name) => {
            if (node.type === 'file') { if (this.can(node, 'r')) inputs.push({ name, text: node.content }); return; }
            for (const k of Object.keys(node.children).sort()) walk(node.children[k], name.replace(/\/$/, '') + '/' + k);
          };
          walk(n, s);
        }
        err = err.trim();
      } else {
        const r = this.readInputs('grep', files, io.stdin); inputs = r.items; err = r.err;
      }
      const multi = inputs.length > 1 || f.has('r');
      const out = []; let any = false;
      for (const inp of inputs) {
        const ls = linesOf(inp.text); let count = 0;
        ls.forEach((l, i) => {
          const hit = re.test(l) !== f.has('v');
          if (!hit) return;
          count++; any = true;
          if (f.has('c') || f.has('l')) return;
          let shown = io.tty && !f.has('v') ? l.replace(reG, (m) => C.match + m + C.end) : l;
          out.push((multi ? inp.name + ':' : '') + (f.has('n') ? (i + 1) + ':' : '') + shown);
        });
        if (f.has('c')) out.push((multi ? inp.name + ':' : '') + count);
        if (f.has('l') && count) out.push(inp.name);
      }
      if (f.has('q')) return res('', err, err ? 2 : any ? 0 : 1);
      return res(out.join('\n'), err, err ? 2 : any ? 0 : 1);
    },

    find(args, io) {
      const starts = []; let i = 0;
      while (i < args.length && !args[i].startsWith('-')) starts.push(args[i++]);
      if (!starts.length) starts.push('.');
      let name = null, iname = null, type = null;
      for (; i < args.length; i++) {
        const a = args[i];
        if (a === '-name') name = args[++i];
        else if (a === '-iname') iname = args[++i];
        else if (a === '-type') type = args[++i];
        else return res('', `find: unknown predicate '${a}'`, 1);
      }
      if ((name === undefined) || (type !== null && !['f', 'd'].includes(type))) return res('', 'find: missing or bad argument', 1);
      const re = name ? globToRe(name) : iname ? new RegExp(globToRe(iname).source, 'i') : null;
      const out = []; const errs = [];
      for (const s of starts) {
        const n = this.fs.get(this.abs(s));
        if (!n) { errs.push(`find: '${s}': No such file or directory`); continue; }
        const walk = (node, path, base) => {
          const okType = !type || (type === 'd' ? node.type === 'dir' : node.type === 'file');
          if (okType && (!re || re.test(base))) out.push(path);
          if (node.type === 'dir') {
            if (!this.can(node, 'r')) { errs.push(`find: '${path}': Permission denied`); return; }
            for (const k of Object.keys(node.children).sort()) walk(node.children[k], (path === '/' ? '' : path.replace(/\/$/, '')) + '/' + k, k);
          }
        };
        walk(n, s, s === '.' ? '.' : this.fs.split(this.abs(s))[1] || '/');
      }
      return res(out.join('\n'), errs.join('\n'));
    },

    sort(args, io) {
      const { f, rest, err: optErr } = flags(args, 'rnuc', 'sort');
      if (optErr) return optErr;
      const { items, err } = this.readInputs('sort', rest, io.stdin);
      let ls = items.flatMap((x) => linesOf(x.text));
      if (f.has('c')) {
        // -c only checks whether the input is already sorted. It prints nothing if it is.
        for (let k = 1; k < ls.length; k++) {
          const bad = f.has('n') ? (parseFloat(ls[k]) || 0) < (parseFloat(ls[k - 1]) || 0) : ls[k] < ls[k - 1];
          if (f.has('r') ? !bad && ls[k] !== ls[k - 1] : bad) return res('', `sort: ${rest[0] || '-'}:${k + 1}: disorder: ${ls[k]}`, 1);
        }
        return res('', err);
      }
      // Like GNU sort: lines with equal numbers fall back to comparing the whole line.
      if (f.has('n')) ls.sort((a, b) => ((parseFloat(a) || 0) - (parseFloat(b) || 0)) || (a < b ? -1 : a > b ? 1 : 0));
      else ls.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      if (f.has('r')) ls.reverse();
      if (f.has('u')) ls = ls.filter((l, i) => i === 0 || l !== ls[i - 1]);
      return res(ls.join('\n'), err);
    },

    uniq(args, io) {
      const { f, rest, err: optErr } = flags(args, 'cdu', 'uniq');
      if (optErr) return optErr;
      const { items, err } = this.readInputs('uniq', rest, io.stdin);
      const ls = items.flatMap((x) => linesOf(x.text));
      const groups = [];
      for (const l of ls) {
        if (groups.length && groups[groups.length - 1].l === l) groups[groups.length - 1].n++;
        else groups.push({ l, n: 1 });
      }
      const kept = groups.filter((g) => (f.has('d') ? g.n > 1 : true) && (f.has('u') ? g.n === 1 : true));
      return res(kept.map((g) => (f.has('c') ? String(g.n).padStart(7) + ' ' : '') + g.l).join('\n'), err);
    },

    cut(args, io) {
      let delim = '\t', fields = null; const files = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-d') delim = args[++i];
        else if (a.startsWith('-d')) delim = a.slice(2);
        else if (a === '-f') fields = args[++i];
        else if (a.startsWith('-f')) fields = a.slice(2);
        else files.push(a);
      }
      if (!fields) return res('', 'cut: you must specify a list of fields, e.g.  -f 1', 1);
      if (delim === undefined || delim.length !== 1) return res('', 'cut: the delimiter must be a single character', 1);
      const want = fields.split(',').map((x) => parseInt(x, 10)).filter((x) => x > 0);
      const { items, err } = this.readInputs('cut', files, io.stdin);
      const out = items.flatMap((x) => linesOf(x.text)).map((l) => {
        const parts = l.split(delim);
        return parts.length === 1 ? l : want.map((w) => parts[w - 1]).filter((p) => p !== undefined).join(delim);
      });
      return res(out.join('\n'), err);
    },

    chmod(args) {
      if (args.length < 2) return res('', 'chmod: missing operand. Example: chmod +x script.sh', 1);
      const [mode, ...files] = args; const errs = [];
      for (const fl of files) {
        const n = this.fs.get(this.abs(fl));
        if (!n) { errs.push(`chmod: cannot access '${fl}': No such file or directory`); continue; }
        if (this.user !== 'root' && n.owner !== this.user) { errs.push(`chmod: changing permissions of '${fl}': Operation not permitted`); continue; }
        if (/^[0-7]{3}$/.test(mode)) { n.mode = modeFromOctal(mode); continue; }
        const m = /^([ugoa]*)([+\-=])([rwx]+)$/.exec(mode);
        if (!m) { errs.push(`chmod: invalid mode: '${mode}'`); break; }
        const who = m[1] && m[1] !== 'a' ? m[1] : 'ugo';
        const bits = n.mode.split('');
        for (const w of who) {
          const off = { u: 0, g: 3, o: 6 }[w];
          ['r', 'w', 'x'].forEach((b, bi) => {
            const has = m[3].includes(b);
            if (m[2] === '+' && has) bits[off + bi] = b;
            if (m[2] === '-' && has) bits[off + bi] = '-';
            if (m[2] === '=') bits[off + bi] = has ? b : '-';
          });
        }
        n.mode = bits.join('');
      }
      return res('', errs.join('\n'));
    },
  };

  CMDS.less = CMDS.more = CMDS.cat;

  /* ---------- Scripting builtins ---------- */

  // printf-style formatting shared by printf and awk.
  function formatPrintf(fmt, args, toNum) {
    toNum = toNum || ((v) => { const n = parseFloat(v); return isNaN(n) ? 0 : n; });
    let k = 0;
    const s = fmt.replace(/%([-+ 0#]*)(\d+|\*)?(?:\.(\d+))?([sdifxXoc%])|\\(n|t|r|\\|"|'|a|e|0)/g, (m, fl, w, prec, conv, esc) => {
      if (esc) return { n: '\n', t: '\t', r: '\r', '\\': '\\', '"': '"', "'": "'", a: '', e: '\x1b', 0: '' }[esc];
      if (conv === '%') return '%';
      if (w === '*') w = String(toNum(args[k++]));
      const a = args[k++];
      let v;
      switch (conv) {
        case 's': v = a === undefined ? '' : String(a); if (prec !== undefined) v = v.slice(0, parseInt(prec, 10)); break;
        case 'c': v = a === undefined ? '' : String(a).charAt(0); break;
        case 'd': case 'i': { const n = Math.trunc(toNum(a === undefined ? 0 : a)); v = String(Math.abs(n)); if (n < 0) v = '-' + v; else if (fl.includes('+')) v = '+' + v; break; }
        case 'f': { const n = toNum(a === undefined ? 0 : a); v = n.toFixed(prec !== undefined ? parseInt(prec, 10) : 6); if (fl.includes('+') && n >= 0) v = '+' + v; break; }
        case 'x': v = Math.trunc(toNum(a || 0)).toString(16); break;
        case 'X': v = Math.trunc(toNum(a || 0)).toString(16).toUpperCase(); break;
        case 'o': v = Math.trunc(toNum(a || 0)).toString(8); break;
      }
      const width = w ? parseInt(w, 10) : 0;
      if (v.length < width) {
        if (fl.includes('-')) v = v.padEnd(width);
        else if (fl.includes('0') && conv !== 's') { const neg = v[0] === '-' || v[0] === '+'; v = neg ? v[0] + v.slice(1).padStart(width - 1, '0') : v.padStart(width, '0'); }
        else v = v.padStart(width);
      }
      return v;
    });
    return { text: s, used: k };
  }

  // test / [ expressions
  function evalTest(sh, a) {
    let i = 0;
    const isInt = (s) => /^\s*-?\d+\s*$/.test(s);
    const intOf = (s) => { if (!isInt(s)) throw new ShellError(`${s}: integer expression expected`); return parseInt(s, 10); };
    const UN = ['-e', '-f', '-d', '-r', '-w', '-x', '-s', '-z', '-n', '-L', '-h'];
    const BIN = ['=', '==', '!=', '-eq', '-ne', '-lt', '-le', '-gt', '-ge', '<', '>'];
    function or() { let v = and(); while (a[i] === '-o') { i++; const r = and(); v = v || r; } return v; }
    function and() { let v = not(); while (a[i] === '-a') { i++; const r = not(); v = v && r; } return v; }
    function not() { if (a[i] === '!' && i + 1 < a.length) { i++; return !not(); } return prim(); }
    function prim() {
      if (a[i] === '(') { i++; const v = or(); if (a[i] !== ')') throw new ShellError("missing `)'"); i++; return v; }
      if (i + 2 < a.length + 1 && BIN.includes(a[i + 1]) && a[i + 2] !== undefined) {
        const l = a[i], op = a[i + 1], r = a[i + 2]; i += 3;
        switch (op) {
          case '=': case '==': return l === r;
          case '!=': return l !== r;
          case '<': return l < r;
          case '>': return l > r;
          case '-eq': return intOf(l) === intOf(r);
          case '-ne': return intOf(l) !== intOf(r);
          case '-lt': return intOf(l) < intOf(r);
          case '-le': return intOf(l) <= intOf(r);
          case '-gt': return intOf(l) > intOf(r);
          case '-ge': return intOf(l) >= intOf(r);
        }
      }
      if (UN.includes(a[i]) && a[i + 1] !== undefined) {
        const op = a[i], v = a[i + 1]; i += 2;
        if (op === '-z') return v === '';
        if (op === '-n') return v !== '';
        const n = sh.fs.get(sh.abs(v));
        switch (op) {
          case '-e': return !!n;
          case '-f': return !!n && n.type === 'file';
          case '-d': return !!n && n.type === 'dir';
          case '-r': return !!n && sh.can(n, 'r');
          case '-w': return !!n && sh.can(n, 'w');
          case '-x': return !!n && sh.can(n, 'x');
          case '-s': return !!n && n.type === 'file' && n.content.length > 0;
          default: return false;
        }
      }
      if (UN.includes(a[i]) && a[i + 1] === undefined && a.length > 1) throw new ShellError(`${a[i]}: unary operator expected`);
      if (BIN.includes(a[i]) && /^-/.test(a[i]) && a.length - i === 2) throw new ShellError(`${a[i]}: unary operator expected`);
      const v = a[i++];
      if (v === undefined) return false;
      return v !== '';
    }
    if (!a.length) return false;
    const v = or();
    if (i < a.length) {
      if (BIN.includes(a[i]) || BIN.includes(a[1])) throw new ShellError(`${a[i]}: binary operator expected`);
      throw new ShellError('too many arguments');
    }
    return v;
  }

  function trSet(s) {
    s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\');
    const named = { '[:lower:]': 'a-z', '[:upper:]': 'A-Z', '[:digit:]': '0-9', '[:space:]': ' \t\n', '[:alpha:]': 'a-zA-Z', '[:alnum:]': 'a-zA-Z0-9', '[:punct:]': '!-/:-@[-`{-~' };
    for (const [k, v] of Object.entries(named)) s = s.split(k).join(v);
    const out = [];
    for (let i = 0; i < s.length; i++) {
      if (s[i + 1] === '-' && i + 2 < s.length) {
        const a = s.charCodeAt(i), b = s.charCodeAt(i + 2);
        for (let c = a; c <= b; c++) out.push(String.fromCharCode(c));
        i += 2;
      } else out.push(s[i]);
    }
    return out;
  }

  function dateFormat(d, fmt) {
    const LONGD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const LONGM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    return fmt.replace(/%([a-zA-Z%])/g, (m, c) => ({
      Y: d.getFullYear(), m: pad2(d.getMonth() + 1), d: pad2(d.getDate()), H: pad2(d.getHours()), M: pad2(d.getMinutes()), S: pad2(d.getSeconds()),
      F: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`, T: `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`,
      A: LONGD[d.getDay()], a: DAYS[d.getDay()], B: LONGM[d.getMonth()], b: MONTHS[d.getMonth()], s: Math.floor(d.getTime() / 1000), j: String(Math.ceil((d - new Date(d.getFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'),
      y: String(d.getFullYear()).slice(2), e: String(d.getDate()).padStart(2), u: d.getDay() || 7, '%': '%',
    }[c] ?? m));
  }

  Object.assign(CMDS, {
    echo(args) {
      let n = false, e = false;
      while (args.length && /^-[neE]+$/.test(args[0])) { if (args[0].includes('n')) n = true; if (args[0].includes('e')) e = true; args = args.slice(1); }
      let s = args.join(' ');
      if (e) s = s.replace(/\\(n|t|\\|e|a|0)/g, (m, c) => ({ n: '\n', t: '\t', '\\': '\\', e: '\x1b', a: '', 0: '' }[c]));
      return { out: n ? s : s + '\n', err: '', code: 0, raw: true };
    },
    date(args) {
      const d = new Date();
      const f = args.find((a) => a.startsWith('+'));
      if (f) return res(dateFormat(d, f.slice(1)));
      return res(`${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())} ${d.getFullYear()}`);
    },
    sudo(args, io) {
      if (!args.length) return res('', 'usage: sudo COMMAND', 1);
      const prev = this.user; this.user = 'root';
      try { return this.runCommand(args[0], args.slice(1), io); } finally { this.user = prev; }
    },
    test(args) {
      try { return evalTest(this, args) ? 0 : 1; }
      catch (e) { if (e instanceof ShellError) return res('', `test: ${e.message}`, 2); throw e; }
    },
    '['(args) {
      if (args[args.length - 1] !== ']') return res('', "[: missing `]'  (put a space before the ])", 2);
      try { return evalTest(this, args.slice(0, -1)) ? 0 : 1; }
      catch (e) { if (e instanceof ShellError) return res('', `[: ${e.message}`, 2); throw e; }
    },
    true() { return 0; },
    false() { return 1; },
    ':'() { return 0; },
    read(args, io) {
      let prompt = ''; const names = [];
      for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-p') prompt = args[++i] || '';
        else if (/^-[rse]+$/.test(a)) { /* accepted, no effect here */ }
        else if (a.startsWith('-')) return res('', `read: ${a}: invalid option`, 2);
        else names.push(a);
      }
      let line;
      if (io.stdin) line = typeof io.stdin === 'string' ? io.stdin.split('\n')[0] : io.stdin.readLine();
      else {
        if (prompt) io.sink.write(prompt, 'out');
        if (!this.inputs || !this.inputs.length) throw new NeedInput();
        line = this.inputs.shift();
        if (this.termSink) this.termSink.write(line + '\n', 'out');
      }
      if (line === null || line === undefined) return 1;
      if (!names.length) { this.setVar('REPLY', line); return 0; }
      const pieces = line.trim().split(/[ \t]+/);
      names.forEach((nm, k) => this.setVar(nm, k === names.length - 1 ? pieces.slice(k).join(' ') : (pieces[k] || '')));
      return 0;
    },
    exit(args) {
      const code = args.length ? parseInt(args[0], 10) : this.last;
      throw new Flow('exit', isNaN(code) ? 2 : code & 255);
    },
    return(args) {
      if (!this.funcDepth && this.depth === 0) return res('', "return: can only `return' from a function or sourced script", 1);
      const code = args.length ? parseInt(args[0], 10) : this.last;
      throw new Flow('return', isNaN(code) ? 2 : code & 255);
    },
    break(args) {
      if (!this.loopDepth) return res('', "break: only meaningful in a `for', `while', or `until' loop", 0);
      throw new Flow('break', Math.max(1, parseInt(args[0] || '1', 10)));
    },
    continue(args) {
      if (!this.loopDepth) return res('', "continue: only meaningful in a `for', `while', or `until' loop", 0);
      throw new Flow('continue', Math.max(1, parseInt(args[0] || '1', 10)));
    },
    local(args) {
      const e = this.env;
      if (!e.locals.length) return res('', 'local: can only be used in a function', 1);
      for (const a of args) {
        const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(a);
        if (!m) return res('', `local: \`${a}': not a valid identifier`, 1);
        e.locals[e.locals.length - 1].set(m[1], m[2] !== undefined ? m[2] : '');
      }
      return 0;
    },
    declare(args) {
      for (const a of args.filter((x) => !x.startsWith('-'))) {
        const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(a);
        if (!m) continue;
        if (this.env.locals.length) this.env.locals[this.env.locals.length - 1].set(m[1], m[2] || '');
        else this.setVar(m[1], m[2] || '');
      }
      return 0;
    },
    export(args) {
      if (!args.length) return res([...this.env.exported].sort().map((k) => `declare -x ${k}="${this.getVar(k)}"`).join('\n'));
      for (const a of args) {
        const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(a);
        if (!m) return res('', `export: \`${a}': not a valid identifier`, 1);
        if (m[2] !== undefined) this.setVar(m[1], m[2]);
        this.env.exported.add(m[1]);
      }
      return 0;
    },
    unset(args) {
      for (const a of args.filter((x) => !x.startsWith('-'))) {
        this.env.vars.delete(a); this.env.funcs.delete(a);
        for (const l of this.env.locals) l.delete(a);
      }
      return 0;
    },
    shift(args) {
      const n = parseInt(args[0] || '1', 10);
      if (n > this.env.params.length) return 1;
      this.env.params = this.env.params.slice(n); return 0;
    },
    set(args) {
      if (!args.length) return res([...this.env.vars.entries()].sort().map(([k, v]) => `${k}=${v}`).join('\n'));
      // -e, -u, -x, -o pipefail are accepted so scripts copied from the internet still run.
      if (args[0] === '--') { this.env.params = args.slice(1); }
      return 0;
    },
    let(args) {
      let v = 0;
      try { for (const a of args) v = this.arith(a); } catch (e) { if (e instanceof ShellError) return res('', `let: ${e.message}`, 1); throw e; }
      return v !== 0 ? 0 : 1;
    },
    seq(args) {
      const n = args.map(Number);
      if (!args.length || n.some(isNaN)) return res('', 'seq: give numbers, like  seq 5  or  seq 1 10', 1);
      let [a, step, b] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n;
      if (step === 0) return res('', 'seq: the step cannot be 0', 1);
      const out = [];
      for (let x = a; step > 0 ? x <= b : x >= b; x += step) { out.push(String(x)); if (out.length > 10000) break; }
      return res(out.join('\n'));
    },
    sleep() { return 0; },
    printf(args) {
      if (!args.length) return res('', 'printf: usage: printf FORMAT [ARGUMENTS...]', 2);
      const fmt = args[0]; let rest = args.slice(1); let out = '';
      for (let guard = 0; guard < 1000; guard++) {
        const r = formatPrintf(fmt, rest);
        out += r.text;
        if (!r.used || r.used >= rest.length) break;
        rest = rest.slice(r.used);
      }
      return { out, err: '', code: 0, raw: true };
    },
    source(args, io) {
      if (!args.length) return res('', 'source: filename argument required', 2);
      return this.sourceFile(args[0], args.slice(1), io);
    },
    bash(args, io) {
      if (!args.length) return res('', 'bash: you are already in bash. To run a script, type:  bash script.sh');
      if (args[0] === '-c') { const r = this.run(args[1] || '', { replay: true, inputs: this.inputs }); return r.code; }
      return this.runFile(args[0], args.slice(1), io, true);
    },
    nano(args, io) {
      if (!args.length) return res('', 'nano: give it a file name to edit, like:  nano hello.sh', 1);
      if (this.depth > 0 || !io.result || io.tty === false) return res('', 'nano: only works when you type it straight into the terminal', 1);
      const p = this.abs(args[0]);
      const n = this.fs.get(p);
      if (n && n.type === 'dir') return res('', `nano: ${args[0]} is a directory`, 1);
      if (n && !this.can(n, 'r')) return res('', `nano: ${args[0]}: Permission denied`, 1);
      if (!n) {
        const dir = this.fs.get(this.fs.split(p)[0]);
        if (!dir || dir.type !== 'dir') return res('', `nano: ${args[0]}: No such file or directory`, 1);
      }
      io.result.editor = { path: p, name: args[0] };
      return 0;
    },
    basename(args) {
      if (!args.length) return res('', 'basename: missing operand', 1);
      let b = args[0].replace(/\/+$/, '').split('/').pop() || '/';
      if (args[1] && b.endsWith(args[1]) && b !== args[1]) b = b.slice(0, -args[1].length);
      return res(b);
    },
    dirname(args) {
      if (!args.length) return res('', 'dirname: missing operand', 1);
      const p = args[0].replace(/\/+$/, '');
      const i = p.lastIndexOf('/');
      return res(i < 0 ? '.' : i === 0 ? '/' : p.slice(0, i));
    },
    tr(args, io) {
      let del = false; const sets = [];
      for (const a of args) { if (a === '-d') del = true; else sets.push(a); }
      if (!sets.length || (!del && sets.length < 2)) return res('', 'tr: usage:  tr SET1 SET2   or   tr -d SET1', 1);
      const text = streamText(io.stdin);
      const a = trSet(sets[0]);
      let out;
      if (del) out = text.split('').filter((c) => !a.includes(c)).join('');
      else {
        const b = trSet(sets[1]);
        out = text.split('').map((c) => { const k = a.indexOf(c); return k < 0 ? c : b[Math.min(k, b.length - 1)]; }).join('');
      }
      return { out, err: '', code: 0, raw: true };
    },
    which(args) {
      const out = []; let code = 0;
      for (const a of args) { if (CMDS[a] && /^[a-z]/.test(a)) out.push('/usr/bin/' + a); else code = 1; }
      return res(out.join('\n'), '', code);
    },
    type(args) {
      const out = []; let code = 0;
      for (const a of args) {
        if (this.env.funcs.has(a)) out.push(`${a} is a function`);
        else if (['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'in', 'function'].includes(a)) out.push(`${a} is a shell keyword`);
        else if (CMDS[a]) out.push(`${a} is ${['cd', 'echo', 'read', 'exit', 'export', 'local', 'printf', 'test', '[', 'source', 'set', 'unset', 'shift', 'return', 'break', 'continue', 'let', 'type', 'declare', 'pwd', 'history', 'true', 'false'].includes(a) ? 'a shell builtin' : '/usr/bin/' + a}`);
        else { out.push(`bash: type: ${a}: not found`); code = 1; }
      }
      return res(out.join('\n'), '', code);
    },
  });
  CMDS['.'] = CMDS.source;
  CMDS.sh = CMDS.bash;

  Object.assign(MAN, {
    nano: 'edit a text file.  Ctrl+O saves, Ctrl+X exits',
    bash: 'run a script without making it executable:  bash script.sh',
    read: 'read a line of input into a variable.  read -p "Name? " name',
    test: 'check a condition. Same as [ ... ].  -f file  -d dir  -z str  -eq -lt -gt',
    '[': 'check a condition:  [ -f notes.txt ]   [ "$a" = "$b" ]   [ $n -gt 5 ]',
    printf: 'print with a format:  printf "%s is %d\\n" Ed 30',
    seq: 'print a sequence of numbers:  seq 5   seq 2 10',
    exit: 'end the script with an exit code:  exit 1',
    local: 'make a variable that only exists inside a function',
    export: 'pass a variable on to scripts you run',
    source: 'run a file in the current shell, keeping its variables',
    tr: 'translate characters:  tr a-z A-Z   tr -d "0-9"',
    basename: 'strip the directories from a path:  basename /a/b/c.txt',
    dirname: 'strip the last part of a path:  dirname /a/b/c.txt',
    sed: 'stream editor:  sed "s/old/new/g" FILE   -i edit in place   -n "5p"',
    awk: 'pattern scanning:  awk \'{ print $1 }\' FILE   -F, sets the separator',
  });


  function headTail(cmd, args, io) {
    const { n, rest } = countArg(args, 10);
    if (isNaN(n)) return res('', `${cmd}: invalid number of lines`, 1);
    const { items, err } = this.readInputs(cmd, rest, io.stdin);
    const out = items.map((x, i) => {
      const ls = linesOf(x.text);
      const part = cmd === 'head' ? ls.slice(0, n) : ls.slice(Math.max(0, ls.length - n));
      return (items.length > 1 ? (i ? '\n' : '') + `==> ${x.name} <==\n` : '') + part.join('\n');
    });
    return res(out.join('\n'), err);
  }

  function cloneNode(n, owner) {
    if (n.type === 'file') return mkFile(n.content, owner, n.mode);
    const d = mkDir(owner, n.mode);
    for (const [k, v] of Object.entries(n.children)) d.children[k] = cloneNode(v, owner);
    return d;
  }

  function copyMove(cmd, args) {
    const { f, rest, err: optErr } = flags(args, cmd === 'cp' ? 'rRvif' : 'vif', cmd);
    if (optErr) return optErr;
    const said = [];
    if (rest.length < 2) return res('', `${cmd}: missing destination file operand after '${rest[0] || ''}'`, 1);
    const dest = rest[rest.length - 1]; const srcs = rest.slice(0, -1);
    const dp = this.abs(dest); const dn = this.fs.get(dp);
    if (srcs.length > 1 && (!dn || dn.type !== 'dir')) return res('', `${cmd}: target '${dest}' is not a directory`, 1);
    const errs = [];
    for (const s of srcs) {
      const sp = this.abs(s); const sn = this.fs.get(sp);
      if (!sn) { errs.push(`${cmd}: cannot stat '${s}': No such file or directory`); continue; }
      if (cmd === 'cp' && sn.type === 'dir' && !(f.has('r') || f.has('R'))) { errs.push(`cp: -r not specified; omitting directory '${s}'`); continue; }
      if (cmd === 'cp' && !this.can(sn, 'r')) { errs.push(`cp: cannot open '${s}' for reading: Permission denied`); continue; }
      let target = dp;
      if (dn && dn.type === 'dir') target = (dp === '/' ? '' : dp) + '/' + this.fs.split(sp)[1];
      if (target === sp) { errs.push(`${cmd}: '${s}' and '${dest}' are the same file`); continue; }
      if (sn.type === 'dir' && (target + '/').startsWith(sp + '/')) { errs.push(`${cmd}: cannot ${cmd === 'cp' ? 'copy' : 'move'} a directory, '${s}', into itself`); continue; }
      const [tdp, tbase] = this.fs.split(target); const tdir = this.fs.get(tdp);
      if (!tdir || tdir.type !== 'dir') { errs.push(`${cmd}: cannot create '${dest}': No such file or directory`); continue; }
      if (!this.can(tdir, 'w')) { errs.push(`${cmd}: cannot create '${dest}': Permission denied`); continue; }
      const existing = tdir.children[tbase];
      if (existing && existing.type === 'dir' && sn.type !== 'dir') { errs.push(`${cmd}: cannot overwrite directory '${dest}' with non-directory`); continue; }
      const shownTarget = dn && dn.type === 'dir' ? dest.replace(/\/$/, '') + '/' + this.fs.split(sp)[1] : dest;
      if (f.has('v')) said.push(`${cmd === 'mv' ? 'renamed ' : ''}'${s}' -> '${shownTarget}'`);
      if (cmd === 'cp') tdir.children[tbase] = cloneNode(sn, this.user);
      else {
        const [sdp, sbase] = this.fs.split(sp); const sdir = this.fs.get(sdp);
        if (!this.can(sdir, 'w')) { errs.push(`mv: cannot move '${s}': Permission denied`); continue; }
        delete sdir.children[sbase];
        tdir.children[tbase] = sn;
        if (this.cwd === sp || this.cwd.startsWith(sp + '/')) this.cwd = target + this.cwd.slice(sp.length);
      }
    }
    return res(said.join('\n'), errs.join('\n'));
  }

  global.ShellPathOS = {
    Shell, FS, HOME, stripMarks, MAN, CMDS, res, linesOf, streamText, formatPrintf, ShellError, Flow, typoDistance,
    get COMMANDS() { return Object.keys(CMDS); },
    KEYWORDS: ['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'in', 'function', '{', '}', '!', '[[', '((' ],
  };
})(typeof window !== 'undefined' ? window : globalThis);
