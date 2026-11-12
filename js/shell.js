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

  // Split args into single-letter flags and the rest. "-la" -> l, a.
  function flags(args) {
    const f = new Set(); const rest = [];
    let done = false;
    for (const a of args) {
      if (!done && a === '--') { done = true; continue; }
      if (!done && /^-[a-zA-Z1]+$/.test(a)) a.slice(1).split('').forEach((c) => f.add(c));
      else rest.push(a);
    }
    return { f, rest };
  }

  // head/tail style "-n 5", "-n5", "-5"
  function countArg(args, def) {
    let n = def; const rest = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-n') { n = parseInt(args[++i], 10); }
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

    longLine(name, n, tty) {
      const d = new Date(n.mtime);
      const size = n.type === 'dir' ? 4096 : n.content.length;
      const date = `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      return `${n.type === 'dir' ? 'd' : '-'}${n.mode} 1 ${n.owner.padEnd(7)} ${n.owner.padEnd(7)} ${String(size).padStart(5)} ${date} ${this.colorName(name, n, tty)}`;
    }

    /* Tokenizer: handles quotes, escapes, $VARS, ~, and the operators | > >> && || ; */
    tokenize(line) {
      const toks = []; let cur = null; let i = 0;
      const vars = { HOME, USER: this.user, PWD: this.cwd, SHELL: '/bin/bash' };
      const push = () => { if (cur) { toks.push(cur); cur = null; } };
      const readVar = () => {
        const m = /^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(line.slice(i));
        if (!m) return false;
        cur.v += vars[m[1]] !== undefined ? vars[m[1]] : '';
        i += m[0].length;
        return true;
      };
      while (i < line.length) {
        const c = line[i];
        if (c === ' ' || c === '\t') { push(); i++; continue; }
        if (c === '|' || c === ';' || c === '>' || (c === '&' && line[i + 1] === '&')) {
          push();
          const two = line.slice(i, i + 2);
          if (two === '>>' || two === '&&' || two === '||') { toks.push({ op: two }); i += 2; }
          else { toks.push({ op: c }); i++; }
          continue;
        }
        if (!cur) cur = { v: '', glob: false, tilde: c === '~' };
        if (c === '"' || c === "'") {
          const q = c; i++;
          while (i < line.length && line[i] !== q) {
            if (q === '"' && line[i] === '$' && readVar()) continue;
            if (q === '"' && line[i] === '\\' && i + 1 < line.length) { cur.v += line[i + 1]; i += 2; continue; }
            cur.v += line[i++];
          }
          if (i >= line.length) throw new Error('unexpected end of line: missing closing ' + q);
          i++; continue;
        }
        if (c === '\\' && i + 1 < line.length) { cur.v += line[i + 1]; i += 2; continue; }
        if (c === '$' && readVar()) continue;
        if (c === '*' || c === '?') cur.glob = true;
        cur.v += c; i++;
      }
      push();
      for (const t of toks) {
        if (t.tilde && (t.v === '~' || t.v.startsWith('~/'))) t.v = HOME + t.v.slice(1);
      }
      return toks;
    }

    expandGlob(tok) {
      if (!tok.glob) return [tok.v];
      const pat = tok.v;
      const slash = pat.lastIndexOf('/');
      const dirPart = slash >= 0 ? pat.slice(0, slash + 1) : '';
      const base = slash >= 0 ? pat.slice(slash + 1) : pat;
      if (/[*?]/.test(dirPart)) return [pat];
      const dir = this.fs.get(this.abs(dirPart || '.'));
      if (!dir || dir.type !== 'dir') return [pat];
      const re = globToRe(base);
      const hits = Object.keys(dir.children)
        .filter((n) => re.test(n) && (base.startsWith('.') || !n.startsWith('.')))
        .sort().map((n) => dirPart + n);
      return hits.length ? hits : [pat];
    }

    /* Run one typed line. Returns { chunks:[{t,k}], code, cmds:[{name,args}], clear } */
    run(line, opts) {
      opts = opts || {};
      const result = { chunks: [], code: 0, cmds: [], clear: false };
      if (!opts.script) {
        if (line.trim()) this.history.push(line);
      }
      let toks;
      try { toks = this.tokenize(line); }
      catch (e) { result.chunks.push({ t: 'bash: ' + e.message, k: 'err' }); result.code = 2; return result; }
      if (!toks.length) return result;

      // Split into a list of { op, tokens } separated by ; && ||
      const chain = []; let cur = []; let op = ';';
      for (const t of toks) {
        if (t.op === ';' || t.op === '&&' || t.op === '||') { chain.push({ op, toks: cur }); cur = []; op = t.op; }
        else cur.push(t);
      }
      chain.push({ op, toks: cur });

      let last = 0;
      for (const part of chain) {
        if (!part.toks.length) continue;
        if (part.op === '&&' && last !== 0) continue;
        if (part.op === '||' && last === 0) continue;
        last = this.runPipeline(part.toks, result);
      }
      result.code = last;
      return result;
    }

    runPipeline(toks, result) {
      const segs = [[]];
      for (const t of toks) {
        if (t.op === '|') segs.push([]);
        else segs[segs.length - 1].push(t);
      }
      let stdin = null; let code = 0;
      for (let si = 0; si < segs.length; si++) {
        const seg = segs[si];
        // Pull out redirections
        const words = []; let redir = null;
        for (let i = 0; i < seg.length; i++) {
          const t = seg[i];
          if (t.op === '>' || t.op === '>>') {
            const target = seg[i + 1];
            if (!target || target.op) {
              result.chunks.push({ t: "bash: syntax error near unexpected token `newline'", k: 'err' });
              return 2;
            }
            redir = { mode: t.op, path: target.v }; i++;
          } else if (t.op) {
            result.chunks.push({ t: `bash: syntax error near unexpected token \`${t.op}'`, k: 'err' });
            return 2;
          } else words.push(...this.expandGlob(t));
        }
        if (!words.length) {
          if (seg.length === 0) { result.chunks.push({ t: "bash: syntax error near unexpected token `|'", k: 'err' }); return 2; }
          stdin = ''; continue;
        }
        const isLast = si === segs.length - 1;
        const tty = isLast && !redir;
        const [name, ...args] = words;
        result.cmds.push({ name, args });
        let r = this.exec(name, args, { stdin, tty, result });
        code = r.code;
        if (r.err) result.chunks.push({ t: r.err, k: 'err' });
        let out = r.out;
        if (redir) {
          const w = this.writeFile(redir.path, stripMarks(out) + (out ? '\n' : ''), redir.mode === '>>');
          if (w) { result.chunks.push({ t: w, k: 'err' }); code = 1; }
          out = '';
        }
        if (isLast) { if (out) result.chunks.push({ t: out, k: 'out' }); }
        else stdin = out ? stripMarks(out) + '\n' : '';
      }
      return code;
    }

    writeFile(path, text, append) {
      const p = this.abs(path);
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
      // Returns [{name, text}] or error
      if (!files.length) return { items: [{ name: null, text: stdin || '' }] };
      const items = []; const errs = [];
      for (const f of files) {
        const n = this.fs.get(this.abs(f));
        if (!n) errs.push(`${cmd}: ${f}: No such file or directory`);
        else if (n.type === 'dir') errs.push(`${cmd}: ${f}: Is a directory`);
        else if (!this.can(n, 'r')) errs.push(`${cmd}: ${f}: Permission denied`);
        else items.push({ name: f, text: n.content });
      }
      return { items, err: errs.join('\n') };
    }

    exec(name, args, io) {
      if (name.includes('/')) return this.runFile(name, args, io);
      const fn = CMDS[name];
      if (!fn) {
        if (name in TYPOS) {
          const s = TYPOS[name];
          if (!s) return res('', `${name}: there's nothing to leave here. Use the ✕ button to quit the lesson.`, 127);
          return res('', `${name}: command not found. On Linux, try: ${s}`, 127);
        }
        if (['nano', 'vim', 'vi', 'emacs', 'code'].includes(name)) {
          return res('', `${name}: text editors aren't available in ShellPath yet. Write files with:  echo "text" > file`, 127);
        }
        return res('', `${name}: command not found`, 127);
      }
      return fn.call(this, args, io);
    }

    runFile(path, args, io) {
      const n = this.fs.get(this.abs(path));
      if (!n) return res('', `bash: ${path}: No such file or directory`, 127);
      if (n.type === 'dir') return res('', `bash: ${path}: Is a directory`, 126);
      if (!this.can(n, 'x')) return res('', `bash: ${path}: Permission denied`, 126);
      if (this.depth > 3) return res('', 'bash: too many nested scripts', 1);
      this.depth++;
      const outs = []; const errs = []; let code = 0;
      for (const line of n.content.split('\n')) {
        if (!line.trim() || line.trim().startsWith('#')) continue;
        const r = this.run(line, { script: true });
        for (const c of r.chunks) (c.k === 'err' ? errs : outs).push(c.t);
        code = r.code;
        if (code !== 0) break;
      }
      this.depth--;
      return res(outs.join('\n'), errs.join('\n'), code);
    }

    /* Tab completion. Returns { line, options } */
    complete(line) {
      const m = /(\S*)$/.exec(line);
      const word = m[1];
      const before = line.slice(0, line.length - word.length);
      const firstWord = !before.trim() || /[|;&]\s*$/.test(before);
      let cands = [];
      if (firstWord && !word.includes('/')) {
        cands = Object.keys(CMDS).filter((c) => c.startsWith(word)).map((c) => ({ text: c, dir: false }));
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
      const { f, rest } = flags(args);
      const targets = rest.length ? rest : ['.'];
      const out = []; const err = [];
      const all = f.has('a'); const long = f.has('l'); const one = f.has('1') || !io.tty;
      targets.forEach((t, ti) => {
        const p = this.abs(t); const n = this.fs.get(p);
        if (!n) { err.push(`ls: cannot access '${t}': No such file or directory`); return; }
        if (n.type === 'file') { out.push(long ? this.longLine(t, n, io.tty) : this.colorName(t, n, io.tty)); return; }
        if (!this.can(n, 'r')) { err.push(`ls: cannot open directory '${t}': Permission denied`); return; }
        let names = Object.keys(n.children).sort((a, b) => a.replace(/^\./, '').localeCompare(b.replace(/^\./, '')));
        if (!all) names = names.filter((x) => !x.startsWith('.'));
        else names = ['.', '..', ...names];
        const nodeOf = (nm) => (nm === '.' ? n : nm === '..' ? this.fs.get(this.fs.norm('..', p)) : n.children[nm]);
        if (targets.length > 1) out.push((ti ? '\n' : '') + t + ':');
        if (long) {
          out.push('total ' + names.length * 4);
          names.forEach((nm) => out.push(this.longLine(nm, nodeOf(nm), io.tty)));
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
      const { f, rest } = flags(args);
      const { items, err } = this.readInputs('cat', rest, io.stdin);
      let text = items.map((x) => x.text.replace(/\n$/, '')).filter((x, i) => x !== '' || items[i].text !== '').join('\n');
      if (f.has('n')) text = linesOf(text).map((l, i) => `${String(i + 1).padStart(6)}  ${l}`).join('\n');
      return res(text, err);
    },

    head(args, io) { return headTail.call(this, 'head', args, io); },
    tail(args, io) { return headTail.call(this, 'tail', args, io); },

    wc(args, io) {
      const { f, rest } = flags(args);
      const { items, err } = this.readInputs('wc', rest, io.stdin);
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
      const { f, rest } = flags(args);
      if (!rest.length) return res('', 'mkdir: missing operand', 1);
      const errs = [];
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
          } else if (next.type !== 'dir') { errs.push(`mkdir: cannot create directory '${name}': Not a directory`); ok = false; break; }
          node = next;
        }
        if (!ok) continue;
      }
      return res('', errs.join('\n'));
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
      const { f, rest } = flags(args);
      if (!rest.length) return res('', 'rm: missing operand', 1);
      const errs = [];
      for (const a of rest) {
        const p = this.abs(a);
        if (p === '/') { errs.push("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe (please don't)"); continue; }
        const n = this.fs.get(p);
        if (!n) { if (!f.has('f')) errs.push(`rm: cannot remove '${a}': No such file or directory`); continue; }
        if (n.type === 'dir' && !(f.has('r') || f.has('R'))) { errs.push(`rm: cannot remove '${a}': Is a directory`); continue; }
        if (this.cwd === p || this.cwd.startsWith(p + '/')) { errs.push(`rm: cannot remove '${a}': you are standing inside it. cd somewhere else first`); continue; }
        const [dp, base] = this.fs.split(p); const dir = this.fs.get(dp);
        if (!this.can(dir, 'w')) { errs.push(`rm: cannot remove '${a}': Permission denied`); continue; }
        delete dir.children[base];
      }
      return res('', errs.join('\n'));
    },

    rmdir(args) {
      if (!args.length) return res('', 'rmdir: missing operand', 1);
      const errs = [];
      for (const a of args) {
        const p = this.abs(a); const n = this.fs.get(p);
        if (!n) errs.push(`rmdir: failed to remove '${a}': No such file or directory`);
        else if (n.type !== 'dir') errs.push(`rmdir: failed to remove '${a}': Not a directory`);
        else if (Object.keys(n.children).length) errs.push(`rmdir: failed to remove '${a}': Directory not empty`);
        else {
          const [dp, base] = this.fs.split(p); const dir = this.fs.get(dp);
          if (!this.can(dir, 'w')) errs.push(`rmdir: failed to remove '${a}': Permission denied`);
          else delete dir.children[base];
        }
      }
      return res('', errs.join('\n'));
    },

    cp(args) { return copyMove.call(this, 'cp', args); },
    mv(args) { return copyMove.call(this, 'mv', args); },

    grep(args, io) {
      const { f, rest } = flags(args);
      if (!rest.length) return res('', 'usage: grep [-icnvr] PATTERN [FILE...]', 2);
      const [pat, ...files] = rest;
      let re;
      try { re = new RegExp(pat, f.has('i') ? 'i' : ''); }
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
      const { f, rest } = flags(args);
      const { items, err } = this.readInputs('sort', rest, io.stdin);
      let ls = items.flatMap((x) => linesOf(x.text));
      if (f.has('n')) ls.sort((a, b) => (parseFloat(a) || 0) - (parseFloat(b) || 0));
      else ls.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
      if (f.has('r')) ls.reverse();
      if (f.has('u')) ls = ls.filter((l, i) => i === 0 || l !== ls[i - 1]);
      return res(ls.join('\n'), err);
    },

    uniq(args, io) {
      const { f, rest } = flags(args);
      const { items, err } = this.readInputs('uniq', rest, io.stdin);
      const ls = items.flatMap((x) => linesOf(x.text));
      const groups = [];
      for (const l of ls) {
        if (groups.length && groups[groups.length - 1].l === l) groups[groups.length - 1].n++;
        else groups.push({ l, n: 1 });
      }
      return res(groups.map((g) => (f.has('c') ? String(g.n).padStart(7) + ' ' : '') + g.l).join('\n'), err);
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
    const { f, rest } = flags(args);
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
      if (cmd === 'cp') tdir.children[tbase] = cloneNode(sn, this.user);
      else {
        const [sdp, sbase] = this.fs.split(sp); const sdir = this.fs.get(sdp);
        if (!this.can(sdir, 'w')) { errs.push(`mv: cannot move '${s}': Permission denied`); continue; }
        delete sdir.children[sbase];
        tdir.children[tbase] = sn;
        if (this.cwd === sp || this.cwd.startsWith(sp + '/')) this.cwd = target + this.cwd.slice(sp.length);
      }
    }
    return res('', errs.join('\n'));
  }

  global.ShellPathOS = { Shell, FS, HOME, stripMarks, MAN, COMMANDS: Object.keys(CMDS) };
})(typeof window !== 'undefined' ? window : globalThis);
