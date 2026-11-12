/* ShellPath text tools: sed and awk (the parts learners use most). */
(function (global) {
  'use strict';
  const { CMDS, res, linesOf, streamText, formatPrintf, MAN } = global.ShellPathOS;

  /* ================= sed ================= */

  // Convert a sed regex (basic by default) to a JavaScript one.
  function sedRegex(pat, ere, flags) {
    let out = '';
    if (ere) out = pat;
    else {
      for (let i = 0; i < pat.length; i++) {
        const c = pat[i];
        if (c === '\\' && i + 1 < pat.length) {
          const n = pat[i + 1];
          if ('(){}+?|'.includes(n)) out += n; else out += '\\' + n;
          i++;
        } else if ('(){}+?|'.includes(c)) out += '\\' + c;
        else out += c;
      }
    }
    try { return new RegExp(out, flags); } catch (e) { throw new Error(`-e expression: invalid regex: ${pat}`); }
  }

  function parseSed(src, ere) {
    const cmds = []; let i = 0;
    const skip = () => { while (i < src.length && /[\s;]/.test(src[i])) i++; };
    const readDelim = (d) => {
      let s = '';
      while (i < src.length && src[i] !== d) {
        if (src[i] === '\\' && i + 1 < src.length) { s += src[i] + src[i + 1]; i += 2; continue; }
        s += src[i++];
      }
      if (i >= src.length) throw new Error(`-e expression #1, char ${i}: unterminated \`s' command`);
      i++;
      return s;
    };
    const readAddr = () => {
      if (/\d/.test(src[i] || '')) { let n = ''; while (/\d/.test(src[i] || '')) n += src[i++]; return { n: parseInt(n, 10) }; }
      if (src[i] === '$') { i++; return { last: true }; }
      if (src[i] === '/') { i++; return { re: sedRegex(readDelim('/'), ere, '') }; }
      return null;
    };
    for (;;) {
      skip();
      if (i >= src.length) break;
      const cmd = {};
      cmd.a1 = readAddr();
      if (cmd.a1 && src[i] === ',') { i++; cmd.a2 = readAddr(); }
      while (src[i] === ' ') i++;
      if (src[i] === '!') { cmd.neg = true; i++; }
      const c = src[i++];
      cmd.c = c;
      if (c === 's') {
        const d = src[i++];
        const pat = readDelim(d); const rep = readDelim(d);
        let fl = '';
        while (i < src.length && /[gipI0-9]/.test(src[i])) fl += src[i++];
        cmd.re = sedRegex(pat, ere, (fl.includes('g') ? 'g' : '') + (/[iI]/.test(fl) ? 'i' : ''));
        cmd.rep = rep; cmd.print = fl.includes('p'); cmd.nth = parseInt(fl.replace(/\D/g, '') || '0', 10);
      } else if (c === 'a' || c === 'i' || c === 'c') {
        while (src[i] === ' ' || src[i] === '\\') i++;
        let t = ''; while (i < src.length && src[i] !== '\n' && src[i] !== ';') t += src[i++];
        cmd.text = t;
      } else if (c === 'y') {
        const d = src[i++]; cmd.from = readDelim(d); cmd.to = readDelim(d);
      } else if (!'dpqn='.includes(c || '')) {
        throw new Error(`-e expression #1, char ${i}: unknown command: \`${c || ''}'`);
      }
      cmds.push(cmd);
    }
    return cmds;
  }

  function sedReplace(rep) {
    return (m, ...groups) => {
      const g = groups.slice(0, -2);
      let out = '';
      for (let i = 0; i < rep.length; i++) {
        const c = rep[i];
        if (c === '\\' && i + 1 < rep.length) {
          const n = rep[i + 1];
          if (/\d/.test(n)) out += n === '0' ? m : (g[parseInt(n, 10) - 1] || '');
          else if (n === 'n') out += '\n';
          else if (n === 't') out += '\t';
          else out += n;
          i++;
        } else if (c === '&') out += m;
        else out += c;
      }
      return out;
    };
  }

  function runSed(cmds, lines, quiet) {
    const out = [];
    const ranges = cmds.map(() => false);
    for (let ln = 0; ln < lines.length; ln++) {
      let line = lines[ln]; let deleted = false; let quit = false;
      const isLast = ln === lines.length - 1;
      const hit = (a) => (a.n !== undefined ? ln + 1 === a.n : a.last ? isLast : a.re.test(line));
      const before = [], after = [];
      for (let k = 0; k < cmds.length && !deleted; k++) {
        const c = cmds[k];
        let match = true;
        if (c.a1 && c.a2) {
          if (ranges[k]) { match = true; if (hit(c.a2) || (c.a2.n !== undefined && ln + 1 >= c.a2.n)) ranges[k] = false; }
          else if (hit(c.a1)) { match = true; ranges[k] = !(c.a2.n !== undefined && c.a2.n <= ln + 1); }
          else match = false;
        } else if (c.a1) match = hit(c.a1);
        if (c.neg) match = !match;
        if (!match) continue;
        switch (c.c) {
          case 's': {
            let changed = false;
            if (c.nth) {
              let count = 0;
              const re = new RegExp(c.re.source, c.re.flags.includes('g') ? c.re.flags : c.re.flags + 'g');
              line = line.replace(re, (...args) => { count++; if (count === c.nth) { changed = true; return sedReplace(c.rep)(...args); } return args[0]; });
            } else {
              const n = line.replace(c.re, sedReplace(c.rep));
              changed = n !== line || c.re.test(line); line = n;
            }
            if (changed && c.print) out.push(line);
            break;
          }
          case 'd': deleted = true; break;
          case 'p': out.push(line); break;
          case '=': out.push(String(ln + 1)); break;
          case 'q': quit = true; break;
          case 'a': after.push(c.text); break;
          case 'i': before.push(c.text); break;
          case 'c': deleted = true; out.push(c.text); break;
          case 'y': line = line.split('').map((ch) => { const p = c.from.indexOf(ch); return p < 0 ? ch : c.to[p] || ch; }).join(''); break;
        }
      }
      out.push(...before.map((t) => t));
      if (!deleted && !quiet) out.splice(out.length, 0, line);
      out.push(...after);
      if (quit) break;
    }
    return out;
  }

  CMDS.sed = function (args, io) {
    let inPlace = false, quiet = false, ere = false; const scripts = []; const files = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (a === '-e') scripts.push(args[++i] || '');
      else if (/^-[nEir]+$/.test(a)) { if (a.includes('i')) inPlace = true; if (a.includes('n')) quiet = true; if (/[Er]/.test(a)) ere = true; }
      else if (!scripts.length) scripts.push(a);
      else files.push(a);
    }
    if (!scripts.length) return res('', 'Usage: sed [-n] [-i] [-E] SCRIPT [FILE...]\nExample: sed "s/cat/dog/g" pets.txt', 1);
    let cmds;
    try { cmds = parseSed(scripts.join('\n'), ere); } catch (e) { return res('', 'sed: ' + e.message, 1); }
    if (inPlace) {
      if (!files.length) return res('', 'sed: no input files (-i needs a file name)', 1);
      const errs = [];
      for (const f of files) {
        const r = this.readInputs('sed', [f], null);
        if (r.err) { errs.push(r.err); continue; }
        const lines = runSed(cmds, linesOf(r.items[0].text), quiet);
        const e = this.writeFile(f, lines.length ? lines.join('\n') + '\n' : '', false);
        if (e) errs.push(e.replace('bash:', 'sed:'));
      }
      return res('', errs.join('\n'));
    }
    const { items, err } = this.readInputs('sed', files, io.stdin);
    const lines = runSed(cmds, items.flatMap((x) => linesOf(x.text)), quiet);
    return res(lines.join('\n'), err);
  };

  /* ================= awk ================= */

  function awkLex(src) {
    const toks = []; let i = 0;
    const valueEnd = () => { const t = toks[toks.length - 1]; return t && (t.t === 'num' || t.t === 'str' || t.t === 'name' || t.t === 'builtin' || t.v === ')' || t.v === ']' || t.v === '$' || t.v === '++' || t.v === '--'); };
    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '\\' && src[i + 1] === '\n') { i += 2; continue; }
      if (c === '\n') { toks.push({ t: 'nl' }); i++; continue; }
      if (c === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1]))) { const m = /^\d*\.?\d+(?:[eE][-+]?\d+)?/.exec(src.slice(i)); toks.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue; }
      if (/[A-Za-z_]/.test(c)) {
        const m = /^[A-Za-z_]\w*/.exec(src.slice(i))[0]; i += m.length;
        const KW = ['BEGIN', 'END', 'print', 'printf', 'if', 'else', 'while', 'for', 'in', 'next', 'exit', 'delete', 'getline', 'function', 'return', 'do', 'break', 'continue'];
        const BI = ['length', 'substr', 'index', 'split', 'toupper', 'tolower', 'int', 'sqrt', 'sprintf', 'sub', 'gsub', 'match', 'rand', 'srand', 'log', 'exp', 'sin', 'cos'];
        toks.push({ t: KW.includes(m) ? 'kw' : BI.includes(m) ? 'builtin' : 'name', v: m });
        continue;
      }
      if (c === '"') {
        let s = ''; i++;
        while (i < src.length && src[i] !== '"') {
          if (src[i] === '\\' && i + 1 < src.length) { const n = src[i + 1]; s += { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/' }[n] ?? '\\' + n; i += 2; continue; }
          s += src[i++];
        }
        i++; toks.push({ t: 'str', v: s }); continue;
      }
      if (c === '/' && !valueEnd()) {
        let s = ''; i++;
        while (i < src.length && src[i] !== '/') { if (src[i] === '\\' && i + 1 < src.length) { s += src[i] + src[i + 1]; i += 2; continue; } s += src[i++]; }
        i++; toks.push({ t: 're', v: s }); continue;
      }
      const ops = ['&&', '||', '==', '!=', '<=', '>=', '++', '--', '+=', '-=', '*=', '/=', '%=', '^=', '!~', '>>'];
      const op = ops.find((o) => src.startsWith(o, i));
      if (op) { toks.push({ t: 'op', v: op }); i += 2; continue; }
      toks.push({ t: 'op', v: c }); i++;
    }
    return toks;
  }

  class AwkNext { }
  class AwkExit { constructor(code) { this.code = code; } }
  class AwkBreak { } class AwkContinue { }

  function awkCompile(src) {
    const toks = awkLex(src); let i = 0;
    const peek = (o) => toks[i + (o || 0)];
    const isOp = (v, o) => { const t = peek(o); return t && t.t === 'op' && t.v === v; };
    const isKw = (v) => { const t = peek(); return t && t.t === 'kw' && t.v === v; };
    const fail = () => { const t = peek(); throw new Error(`syntax error at source line 1, near ${t ? JSON.stringify(t.v ?? t.t) : 'end of program'}`); };
    const expectOp = (v) => { if (!isOp(v)) fail(); i++; };
    const skipNL = () => { while (peek() && (peek().t === 'nl' || isOp(';'))) i++; };
    const skipOnlyNL = () => { while (peek() && peek().t === 'nl') i++; };

    function program() {
      const items = [];
      for (;;) {
        skipNL();
        if (!peek()) break;
        if (isKw('function')) fail();
        let pattern = null, kind = 'main';
        if (isKw('BEGIN')) { i++; kind = 'begin'; }
        else if (isKw('END')) { i++; kind = 'end'; }
        else if (!isOp('{')) { pattern = expr(); if (isOp(',')) { i++; pattern = { range: [pattern, expr()] }; } }
        let body = null;
        if (isOp('{')) body = block();
        items.push({ kind, pattern, body });
      }
      return items;
    }
    function block() { expectOp('{'); const stmts = []; skipNL(); while (!isOp('}')) { if (!peek()) fail(); stmts.push(stmt()); skipNL(); } i++; return { s: 'block', stmts }; }
    function simpleOrBlock() { skipOnlyNL(); return isOp('{') ? block() : stmt(); }
    function stmt() {
      const t = peek();
      if (isOp('{')) return block();
      if (t.t === 'kw') {
        switch (t.v) {
          case 'print': case 'printf': {
            i++; const args = [];
            const paren = isOp('(') && (() => { // print (a, b) form
              let d = 0, j = i;
              for (; j < toks.length; j++) { const x = toks[j]; if (x.t === 'op' && x.v === '(') d++; else if (x.t === 'op' && x.v === ')') { d--; if (d === 0) break; } }
              const after = toks[j + 1];
              return !after || after.t === 'nl' || (after.t === 'op' && [';', '}', '>', '>>', '|'].includes(after.v));
            })();
            if (paren) { i++; if (!isOp(')')) { args.push(expr()); while (isOp(',')) { i++; args.push(expr()); } } expectOp(')'); }
            else if (!(peek() && (peek().t === 'nl' || isOp(';') || isOp('}') || isOp('>') || isOp('>>')))) {
              args.push(expr(true)); while (isOp(',')) { i++; skipOnlyNL(); args.push(expr(true)); }
            }
            let redirect = null;
            if (isOp('>') || isOp('>>')) { const app = peek().v === '>>'; i++; redirect = { append: app, target: primary() }; }
            return { s: t.v, args, redirect };
          }
          case 'if': {
            i++; expectOp('('); const cond = expr(); expectOp(')');
            const then = simpleOrBlock(); let els = null;
            const save = i; skipNL();
            if (isKw('else')) { i++; els = simpleOrBlock(); } else i = save;
            return { s: 'if', cond, then, els };
          }
          case 'while': { i++; expectOp('('); const cond = expr(); expectOp(')'); return { s: 'while', cond, body: simpleOrBlock() }; }
          case 'do': { i++; const body = simpleOrBlock(); skipNL(); if (!isKw('while')) fail(); i++; expectOp('('); const cond = expr(); expectOp(')'); return { s: 'dowhile', cond, body }; }
          case 'for': {
            i++; expectOp('(');
            if (peek().t === 'name' && peek(1) && peek(1).t === 'kw' && peek(1).v === 'in') {
              const v = peek().v; i += 2; const arr = peek().v; i++; expectOp(')');
              return { s: 'forin', v, arr, body: simpleOrBlock() };
            }
            const init = isOp(';') ? null : expr(); expectOp(';');
            const cond = isOp(';') ? null : expr(); expectOp(';');
            const step = isOp(')') ? null : expr(); expectOp(')');
            return { s: 'for', init, cond, step, body: simpleOrBlock() };
          }
          case 'next': i++; return { s: 'next' };
          case 'exit': { i++; const e = peek() && !(peek().t === 'nl' || isOp(';') || isOp('}')) ? expr() : null; return { s: 'exit', e }; }
          case 'break': i++; return { s: 'break' };
          case 'continue': i++; return { s: 'continue' };
          case 'delete': { i++; const name = peek().v; i++; let key = null; if (isOp('[')) { i++; key = expr(); expectOp(']'); } return { s: 'delete', name, key }; }
        }
      }
      return { s: 'expr', e: expr() };
    }
    // Expressions (noGt: inside print, ">" means redirect)
    function expr(noGt) { return ternary(noGt); }
    function ternary(noGt) {
      const c = or(noGt);
      if (isOp('?')) { i++; const a = ternary(noGt); expectOp(':'); const b = ternary(noGt); return { e: '?', c, a, b }; }
      if (peek() && peek().t === 'op' && ['=', '+=', '-=', '*=', '/=', '%=', '^='].includes(peek().v) && isLvalue(c)) {
        const op = peek().v; i++; return { e: 'assign', op, target: c, value: ternary(noGt) };
      }
      return c;
    }
    const isLvalue = (n) => n.e === 'var' || n.e === 'idx' || n.e === 'field';
    function or(noGt) { let l = and(noGt); while (isOp('||')) { i++; skipOnlyNL(); l = { e: '||', l, r: and(noGt) }; } return l; }
    function and(noGt) { let l = inExpr(noGt); while (isOp('&&')) { i++; skipOnlyNL(); l = { e: '&&', l, r: inExpr(noGt) }; } return l; }
    function inExpr(noGt) {
      let l = match(noGt);
      while (isKw('in')) { i++; const arr = peek().v; i++; l = { e: 'in', key: l, arr }; }
      return l;
    }
    function match(noGt) {
      let l = comparison(noGt);
      while (isOp('~') || isOp('!~')) { const neg = peek().v === '!~'; i++; const r = comparison(noGt); l = { e: 'match', l, r, neg }; }
      return l;
    }
    function comparison(noGt) {
      let l = concat(noGt);
      for (;;) {
        const t = peek();
        if (!t || t.t !== 'op' || !['<', '<=', '==', '!=', '>=', '>'].includes(t.v) || (noGt && t.v === '>')) break;
        i++; l = { e: 'cmp', op: t.v, l, r: concat(noGt) };
      }
      return l;
    }
    const startsValue = () => {
      const t = peek();
      if (!t) return false;
      if (t.t === 'num' || t.t === 'str' || t.t === 'name' || t.t === 'builtin' || t.t === 're') return true;
      if (t.t === 'op' && ['$', '(', '++', '--'].includes(t.v)) return true;
      return false;
    };
    function concat(noGt) {
      let l = additive();
      while (startsValue() && !isKw('in')) l = { e: 'concat', l, r: additive() };
      return l;
    }
    function additive() { let l = mult(); while (isOp('+') || isOp('-')) { const op = peek().v; i++; l = { e: 'bin', op, l, r: mult() }; } return l; }
    function mult() { let l = unary(); while (isOp('*') || isOp('/') || isOp('%')) { const op = peek().v; i++; l = { e: 'bin', op, l, r: unary() }; } return l; }
    function unary() {
      if (isOp('!')) { i++; return { e: 'not', x: unary() }; }
      if (isOp('-')) { i++; return { e: 'neg', x: unary() }; }
      if (isOp('+')) { i++; return { e: 'num', x: unary() }; }
      return power();
    }
    function power() { const l = postfix(); if (isOp('^')) { i++; return { e: 'bin', op: '^', l, r: unary() }; } return l; }
    function postfix() {
      if (isOp('++') || isOp('--')) { const op = peek().v; i++; const target = postfix(); return { e: 'preinc', op, target }; }
      const p = primary();
      if (isLvalue(p) && (isOp('++') || isOp('--'))) { const op = peek().v; i++; return { e: 'postinc', op, target: p }; }
      return p;
    }
    function primary() {
      const t = peek();
      if (!t) fail();
      if (t.t === 'num') { i++; return { e: 'const', v: t.v }; }
      if (t.t === 'str') { i++; return { e: 'const', v: t.v }; }
      if (t.t === 're') { i++; return { e: 're', v: t.v }; }
      if (t.t === 'op' && t.v === '$') { i++; return { e: 'field', x: primaryNoConcat() }; }
      if (t.t === 'op' && t.v === '(') { i++; const x = expr(); expectOp(')'); return { e: 'group', x }; }
      if (t.t === 'builtin') {
        i++; const args = [];
        if (isOp('(')) { i++; if (!isOp(')')) { args.push(expr()); while (isOp(',')) { i++; args.push(expr()); } } expectOp(')'); }
        return { e: 'call', name: t.v, args };
      }
      if (t.t === 'name') {
        i++;
        if (isOp('[')) { i++; const k = expr(); expectOp(']'); return { e: 'idx', name: t.v, key: k }; }
        return { e: 'var', name: t.v };
      }
      fail();
    }
    function primaryNoConcat() {
      const t = peek();
      if (t && t.t === 'op' && (t.v === '++' || t.v === '--' || t.v === '-')) return unary();
      return primary();
    }
    return program();
  }

  const looksNum = (v) => typeof v === 'number' || (typeof v === 'string' && /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(v));
  const num = (v) => { if (typeof v === 'number') return v; const n = parseFloat(v); return isNaN(n) ? 0 : n; };
  const str = (v) => {
    if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(parseFloat(v.toPrecision(6)));
    return v === undefined ? '' : String(v);
  };

  function runAwk(sh, prog, inputs, opts) {
    const V = { NR: 0, NF: 0, FNR: 0, FS: opts.fs || ' ', OFS: ' ', ORS: '\n', FILENAME: '', SUBSEP: '\x1c', RSTART: 0, RLENGTH: -1 };
    Object.assign(V, opts.vars || {});
    const A = {}; // arrays
    let fields = ['']; let out = ''; let steps = 0; let exitCode = 0;
    const files = {};
    const split = (line) => {
      const fs = str(V.FS);
      if (line === '') return [];
      if (fs === ' ') return line.trim() === '' ? [] : line.trim().split(/[ \t\n]+/);
      if (fs.length === 1 && fs !== '\\') return line.split(fs);
      return line.split(new RegExp(fs));
    };
    const setRecord = (line) => { fields = [line, ...split(line)]; V.NF = fields.length - 1; };
    const getField = (n) => { n = Math.trunc(num(n)); if (n === 0) return fields[0]; return fields[n] === undefined ? '' : fields[n]; };
    const setField = (n, v) => {
      n = Math.trunc(num(n));
      if (n === 0) { setRecord(str(v)); return; }
      while (fields.length <= n) fields.push('');
      fields[n] = str(v); V.NF = fields.length - 1;
      fields[0] = fields.slice(1).join(str(V.OFS));
    };
    const toRe = (v) => (v && v.e === 're' ? new RegExp(v.v) : new RegExp(str(v)));
    const truthy = (v) => (typeof v === 'number' ? v !== 0 : looksNum(v) && v !== '' ? num(v) !== 0 : v !== '');

    function lget(t) {
      if (t.e === 'var') return V[t.name] === undefined ? '' : V[t.name];
      if (t.e === 'idx') { const a = A[t.name] || (A[t.name] = {}); const k = str(ev(t.key)); return a[k] === undefined ? '' : a[k]; }
      if (t.e === 'field') return getField(ev(t.x));
    }
    function lset(t, v) {
      if (t.e === 'var') { if (t.name === 'NF') { const n = Math.trunc(num(v)); fields = fields.slice(0, n + 1); while (fields.length < n + 1) fields.push(''); V.NF = n; fields[0] = fields.slice(1).join(str(V.OFS)); return v; } V[t.name] = v; }
      else if (t.e === 'idx') { const a = A[t.name] || (A[t.name] = {}); a[str(ev(t.key))] = v; }
      else if (t.e === 'field') setField(ev(t.x), v);
      return v;
    }
    function ev(n) {
      if (++steps > 200000) throw new Error('program ran too long. Is there a loop that never ends?');
      switch (n.e) {
        case 'const': return n.v;
        case 're': return fields[0].search(new RegExp(n.v)) >= 0 ? 1 : 0;
        case 'group': return ev(n.x);
        case 'field': return getField(ev(n.x));
        case 'var': return V[n.name] === undefined ? '' : V[n.name];
        case 'idx': return lget(n);
        case 'in': return (A[n.arr] && str(ev(n.key)) in A[n.arr]) ? 1 : 0;
        case 'assign': {
          const v = ev(n.value);
          if (n.op === '=') return lset(n.target, v);
          const cur = num(lget(n.target)); const r = num(v);
          const nv = { '+=': cur + r, '-=': cur - r, '*=': cur * r, '/=': cur / r, '%=': cur % r, '^=': Math.pow(cur, r) }[n.op];
          return lset(n.target, nv);
        }
        case 'preinc': { const v = num(lget(n.target)) + (n.op === '++' ? 1 : -1); lset(n.target, v); return v; }
        case 'postinc': { const v = num(lget(n.target)); lset(n.target, v + (n.op === '++' ? 1 : -1)); return v; }
        case '?': return truthy(ev(n.c)) ? ev(n.a) : ev(n.b);
        case '||': return truthy(ev(n.l)) || truthy(ev(n.r)) ? 1 : 0;
        case '&&': return truthy(ev(n.l)) && truthy(ev(n.r)) ? 1 : 0;
        case 'not': return truthy(ev(n.x)) ? 0 : 1;
        case 'neg': return -num(ev(n.x));
        case 'num': return num(ev(n.x));
        case 'match': { const r = n.r.e === 're' ? new RegExp(n.r.v) : new RegExp(str(ev(n.r))); const hit = r.test(str(ev(n.l))); return (n.neg ? !hit : hit) ? 1 : 0; }
        case 'cmp': {
          const a = ev(n.l), b = ev(n.r);
          let c;
          if (looksNum(a) && looksNum(b)) { const x = num(a), y = num(b); c = x < y ? -1 : x > y ? 1 : 0; }
          else { const x = str(a), y = str(b); c = x < y ? -1 : x > y ? 1 : 0; }
          return { '<': c < 0, '<=': c <= 0, '==': c === 0, '!=': c !== 0, '>=': c >= 0, '>': c > 0 }[n.op] ? 1 : 0;
        }
        case 'concat': return str(ev(n.l)) + str(ev(n.r));
        case 'bin': {
          const a = num(ev(n.l)), b = num(ev(n.r));
          switch (n.op) {
            case '+': return a + b; case '-': return a - b; case '*': return a * b;
            case '/': if (b === 0) throw new Error('division by zero'); return a / b;
            case '%': if (b === 0) throw new Error('division by zero in %'); return a % b;
            case '^': return Math.pow(a, b);
          }
          return 0;
        }
        case 'call': return call(n);
      }
      return '';
    }
    function call(n) {
      const a = n.args;
      switch (n.name) {
        case 'length': if (!a.length) return fields[0].length; if (a[0].e === 'var' && A[a[0].name]) return Object.keys(A[a[0].name]).length; return str(ev(a[0])).length;
        case 'substr': { const s = str(ev(a[0])); let m = Math.round(num(ev(a[1]))); let len = a[2] ? Math.round(num(ev(a[2]))) : Infinity; if (m < 1) { len += m - 1; m = 1; } return len <= 0 ? '' : s.substr(m - 1, len); }
        case 'index': return str(ev(a[0])).indexOf(str(ev(a[1]))) + 1;
        case 'split': {
          const s = str(ev(a[0])); const name = a[1].name;
          const sep = a[2] ? (a[2].e === 're' ? new RegExp(a[2].v) : str(ev(a[2]))) : str(V.FS);
          const parts = s === '' ? [] : sep === ' ' ? s.trim().split(/[ \t\n]+/) : s.split(sep);
          A[name] = {}; parts.forEach((p, k) => { A[name][String(k + 1)] = p; });
          return parts.length;
        }
        case 'toupper': return str(ev(a[0])).toUpperCase();
        case 'tolower': return str(ev(a[0])).toLowerCase();
        case 'int': return Math.trunc(num(ev(a[0])));
        case 'sqrt': return Math.sqrt(num(ev(a[0])));
        case 'log': return Math.log(num(ev(a[0])));
        case 'exp': return Math.exp(num(ev(a[0])));
        case 'sin': return Math.sin(num(ev(a[0])));
        case 'cos': return Math.cos(num(ev(a[0])));
        case 'rand': return Math.random();
        case 'srand': return 0;
        case 'sprintf': { const vals = a.map(ev); return formatPrintf(str(vals[0]), vals.slice(1).map((v) => (typeof v === 'number' ? v : v)), num).text; }
        case 'match': { const s = str(ev(a[0])); const m = toRe(a[1].e === 're' ? a[1] : ev(a[1])).exec(s); V.RSTART = m ? m.index + 1 : 0; V.RLENGTH = m ? m[0].length : -1; return V.RSTART; }
        case 'sub': case 'gsub': {
          const re = a[0].e === 're' ? new RegExp(a[0].v, n.name === 'gsub' ? 'g' : '') : new RegExp(str(ev(a[0])), n.name === 'gsub' ? 'g' : '');
          const repl = str(ev(a[1]));
          const target = a[2] || { e: 'field', x: { e: 'const', v: 0 } };
          let count = 0;
          const nv = str(lget(target)).replace(re, (m) => { count++; return repl.replace(/\\&/g, '\x00').replace(/&/g, m).replace(/\x00/g, '&'); });
          if (count) lset(target, nv);
          return count;
        }
      }
      return '';
    }
    function emit(text, redirect) {
      if (!redirect) { out += text; return; }
      const name = str(ev(redirect.target));
      if (!(name in files)) files[name] = { text: '', append: redirect.append };
      files[name].text += text;
    }
    function exec(s) {
      if (++steps > 200000) throw new Error('program ran too long. Is there a loop that never ends?');
      switch (s.s) {
        case 'block': for (const x of s.stmts) exec(x); return;
        case 'expr': ev(s.e); return;
        case 'print': {
          const text = s.args.length ? s.args.map((x) => { const v = ev(x); return typeof v === 'number' ? str(v) : str(v); }).join(str(V.OFS)) : fields[0];
          emit(text + str(V.ORS), s.redirect); return;
        }
        case 'printf': { const vals = s.args.map(ev); emit(formatPrintf(str(vals[0]), vals.slice(1), num).text, s.redirect); return; }
        case 'if': if (truthy(ev(s.cond))) exec(s.then); else if (s.els) exec(s.els); return;
        case 'while': while (truthy(ev(s.cond))) { try { exec(s.body); } catch (f) { if (f instanceof AwkBreak) break; if (f instanceof AwkContinue) continue; throw f; } } return;
        case 'dowhile': do { try { exec(s.body); } catch (f) { if (f instanceof AwkBreak) break; if (f instanceof AwkContinue) continue; throw f; } } while (truthy(ev(s.cond))); return;
        case 'for':
          for (s.init && ev(s.init); !s.cond || truthy(ev(s.cond)); s.step && ev(s.step)) {
            try { exec(s.body); } catch (f) { if (f instanceof AwkBreak) break; if (f instanceof AwkContinue) continue; throw f; }
          }
          return;
        case 'forin': {
          const keys = Object.keys(A[s.arr] || {});
          for (const k of keys) { V[s.v] = k; try { exec(s.body); } catch (f) { if (f instanceof AwkBreak) break; if (f instanceof AwkContinue) continue; throw f; } }
          return;
        }
        case 'next': throw new AwkNext();
        case 'exit': throw new AwkExit(s.e ? num(ev(s.e)) : 0);
        case 'break': throw new AwkBreak();
        case 'continue': throw new AwkContinue();
        case 'delete': if (s.key) { if (A[s.name]) delete A[s.name][str(ev(s.key))]; } else A[s.name] = {}; return;
      }
    }
    const ranges = new Map();
    const begins = prog.filter((p) => p.kind === 'begin');
    const mains = prog.filter((p) => p.kind === 'main');
    const ends = prog.filter((p) => p.kind === 'end');
    let exited = false;
    try {
      for (const b of begins) if (b.body) exec(b.body);
      if (mains.length || ends.length) {
        outer:
        for (const inp of inputs) {
          V.FILENAME = inp.name || ''; V.FNR = 0;
          for (const line of linesOf(inp.text)) {
            V.NR++; V.FNR++; setRecord(line);
            for (const m of mains) {
              let ok = true;
              if (m.pattern && m.pattern.range) {
                const on = ranges.get(m) || false;
                if (on) { ok = true; if (truthy(ev(m.pattern.range[1]))) ranges.set(m, false); }
                else if (truthy(ev(m.pattern.range[0]))) { ok = true; ranges.set(m, !truthy(ev(m.pattern.range[1]))); }
                else ok = false;
              } else if (m.pattern) ok = truthy(ev(m.pattern));
              if (!ok) continue;
              try { if (m.body) exec(m.body); else out += fields[0] + str(V.ORS); }
              catch (f) { if (f instanceof AwkNext) break; if (f instanceof AwkExit) { exitCode = f.code; exited = true; break outer; } throw f; }
            }
          }
        }
      }
    } catch (f) { if (f instanceof AwkExit) { exitCode = f.code; exited = true; } else throw f; }
    try { for (const e of ends) if (e.body) exec(e.body); } catch (f) { if (f instanceof AwkExit) exitCode = f.code; else throw f; }
    for (const [name, f] of Object.entries(files)) sh.writeFile(name, f.text, f.append);
    return { out, code: exitCode };
  }

  CMDS.awk = function (args, io) {
    const opts = { vars: {} }; let prog = null; const files = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (prog === null && a === '-F') opts.fs = args[++i];
      else if (prog === null && a.startsWith('-F')) opts.fs = a.slice(2);
      else if (prog === null && a === '-v') { const m = /^(\w+)=(.*)$/s.exec(args[++i] || ''); if (m) opts.vars[m[1]] = m[2]; }
      else if (prog === null) prog = a;
      else files.push(a);
    }
    if (opts.fs === 't' || opts.fs === '\\t') opts.fs = '\t';
    if (prog === null) return res('', "usage: awk [-F sep] 'program' [file ...]\nExample: awk '{ print $1 }' names.txt", 2);
    let compiled;
    try { compiled = awkCompile(prog); } catch (e) { return res('', 'awk: ' + e.message, 2); }
    const { items, err } = this.readInputs('awk', files, io.stdin);
    try {
      const r = runAwk(this, compiled, items, opts);
      return { out: r.out, err, code: err ? 2 : r.code, raw: true };
    } catch (e) { return res('', 'awk: ' + e.message, 2); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
