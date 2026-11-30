// editors/vscode/test/check.js -- check the grammar and the folding of
// the extension on every source of the main repository, without the editor's
// window. Run by editors/vscode/check.sh with the runtime of VS Code
// (ELECTRON_RUN_AS_NODE), which brings the libraries the editor colours
// with: vscode-textmate and vscode-oniguruma. Arguments: the directory of
// the resources of VS Code, then the sources.
//
// For each line that is no part of a string that began on a line before,
// read here without the grammar:
//   - a first word that is a statement of compiler/tables.aiw, with a
//     blank, a comment or the end of the line behind it, must get a scope
//     of a keyword or a storage word, and every statement of the table
//     must be met in some source;
//   - a first word with = or an operator and = behind it must be a
//     variable, also when it is spelled like a statement;
//   - the bytes from a # outside a string to the end of the line must be
//     a comment, and the bytes of a string a string;
//   - a word of the code, what blanks and parentheses are around, that
//     is a number by "Integers" and "Float literals" of docs/language.md
//     must be a number in each of its columns, and no other word in all
//     of its own, so that 2.5e-3 is one number and 1e5 is none. The line
//     of a use is left out: it has its path and nothing else.
// And the blocks that folds() of extension.js gives must be those of the
// depths that build/tools/indent gives the lines.
//
// Last, formatter() of extension.js must find the formatter in trees made
// here as docs/cli.md of AIL lays them out: an installation, a checkout,
// the directory of AIL_HOME, the setting, and none; and in the checkout
// itself: the command as a shell finds it in PATH, and the first
// directory that is AIL, with or without a formatter. And manifest() of
// extension.js must say of each of the texts here what the command ail
// of the checkout says of a directory that has the text as its Ailfile,
// named by AIL_HOME: that it is AIL, or not. Where the command finds
// its own formatter from PATH is not asked of it.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const res = process.argv[2];
const files = process.argv.slice(3);
// the main repository, where check.sh runs this from
// the checkout of AIL: the directory check.sh runs this in
const root = process.cwd();
const ext = require(path.join(__dirname, '..', 'extension.js'));

function lib(name) {
  for (const d of ['node_modules.asar', 'node_modules']) {
    try { return require(path.join(res, d, name)); } catch (e) { /* next */ }
  }
  throw new Error('no ' + name + ' under ' + res);
}
function wasm() {
  for (const d of ['node_modules.asar.unpacked', 'node_modules']) {
    const p = path.join(res, d, 'vscode-oniguruma', 'release', 'onig.wasm');
    if (fs.existsSync(p)) return fs.readFileSync(p).buffer;
  }
  throw new Error('no onig.wasm under ' + res);
}

// the statements of the compiler: the names of optab, the first table
function statements() {
  const out = new Set();
  let on = false;
  for (const line of fs.readFileSync(path.join(root, 'compiler', 'tables.aiw'), 'utf8').split('\n')) {
    if (line.startsWith('data optab ')) on = true;
    else if (!line.startsWith('data ') || /^data [a-z]/.test(line)) on = false;
    if (!on) continue;
    const m = /^data (?:optab )?[0-9]+ "([a-z0-9]+)"/.exec(line);
    if (m) out.add(m[1]);
  }
  return out;
}

// a number as docs/language.md has it: a decimal or a hexadecimal
// integer, or digits, a dot and digits with an exponent or none, a minus
// right before either. One that is too big for 64 bits is spelled as a
// number and is coloured as one
const NUMBER = /^-?(0x[0-9a-fA-F]+|[0-9]+(\.[0-9]+([eE][+-]?[0-9]+)?)?)$/;

// the columns of a line that are a comment and those that are a string,
// s saying whether the line starts inside a string: [mask, s at the end].
// The path of a use has no escapes: a backslash before its closing quote
// is a byte of the path, and no string goes on behind the line
function classes(line, s) {
  const mask = new Array(line.length).fill('');
  const use = !s && /^[ \t]*use[ \t]/.test(line);
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (s) {
      mask[i] = 's';
      if (c === '\\' && !use && i + 1 < line.length) mask[++i] = 's';
      else if (c === '"') s = false;
    } else if (c === '#') {
      for (; i < line.length; i++) mask[i] = 'c';
    } else if (c === '"') {
      mask[i] = 's';
      s = true;
    }
  }
  return [mask, use ? false : s];
}

// the blocks of a text by the depths the formatter gives its lines: a
// line and the deeper lines behind it, up to the line before the one
// that comes back to its depth
function blocks(text) {
  const tool = path.join(root, 'build', 'tools', 'indent');
  const lines = execFileSync(tool, ['-'], { input: text, maxBuffer: 1 << 28 }).toString('latin1').split('\n');
  const out = [];
  const open = [];
  let instr = false;
  for (let i = 0; i < lines.length; i++) {
    if (instr) { instr = ext.strend(lines[i], true); continue; }
    const k = ext.kind(lines[i]);
    const isuse = /^[ \t]*use[ \t]/.test(lines[i]);
    instr = !isuse && ext.strend(lines[i], false);
    if (/^[ \t]*\r?$/.test(lines[i])) continue;
    const d = /^\t*/.exec(lines[i])[0].length;
    while (open.length && open[open.length - 1][1] >= d) {
      const [from] = open.pop();
      if (i - 1 > from) out.push([from, i - 1]);
    }
    if (k === 1 || k === 2) open.push([i, d]);
  }
  return out;
}

// texts that are a manifest and texts that are none, by one rule each
const MANIFESTS = [
  'name ail\nversion 0.2.6\n', 'name ail\nversion 0.2.6', '# a comment\n\nname  ail # the name\r\n\tversion 1.2.3\r\n',
  '', 'name ail\n', 'version 0.2.6\n', 'version broken\n', 'name ail\nversion broken\n',
  'name ail\nversion 0.2\n', 'name ail\nversion 0.2.6.1\n', 'name ail\nversion 01.2.6\n', 'name ail\nversion 0.2.6 \n',
  'name ail\nversion 2097151.0.0\n', 'name ail\nversion 2097152.0.0\n', 'name ail\nversion 0.0.00\n', 'name ail\nversion 1..2\n',
  'name ail\nname ail\nversion 0.2.6\n', 'name ail\nversion 0.2.6\nversion 0.2.6\n', 'name ail x\nversion 0.2.6\n', 'name\nversion 0.2.6\n',
  'name Ail\nversion 0.2.6\n', 'name -a\nversion 0.2.6\n', 'name a-b_9\nversion 0.2.6\n', `name ${'a'.repeat(64)}\nversion 0.2.6\n`,
  `name ${'a'.repeat(65)}\nversion 0.2.6\n`, 'name ail\nversion 0.2.6\nail 0.2.0\n', 'name ail\nversion 0.2.6\nail x\n',
  'name ail\nversion 0.2.6\nother 1\n', 'name ail\nversion 0.2.6\n#name b\n', 'name ail#x\nversion 0.2.6\n', 'name ail\nversion 0.2.6\nx\x01\n',
  'name ail\nversion 0.2.6\n# \x01\n', 'name ail\nversion 0.2.6\x7f\n', 'name ail\x0cversion 0.2.6\n',
  'name ail\nversion 0.2.6\nbin a src/a.aiw\ntestbin b ./t/../b.aiw\n', 'name ail\nversion 0.2.6\nbin a\n', 'name ail\nversion 0.2.6\nbin a /a.aiw\n',
  'name ail\nversion 0.2.6\nbin a ../a.aiw\n', 'name ail\nversion 0.2.6\nbin a a/../../b.aiw\n', 'name ail\nversion 0.2.6\nbin a p:a.aiw\n',
  'name ail\nversion 0.2.6\nbin a a.aiw\ntestbin a b.aiw\n', 'name ail\nversion 0.2.6\nbin A a.aiw\n', 'name ail\nversion 0.2.6\nbin a a.aiw x\n',
  'name ail\nversion 0.2.6\ndep a ../a\ndep b 1.0.0 https://example.org/b.git\n', 'name ail\nversion 0.2.6\ndep a\n', 'name ail\nversion 0.2.6\ndep ail ../a\n',
  'name ail\nversion 0.2.6\ndep a ../a\ndep a ../b\n', 'name ail\nversion 0.2.6\ndep a 1.0 u\n', 'name ail\nversion 0.2.6\ndep a -x\n',
  'name ail\nversion 0.2.6\ndep a 1.0.0 -u\n', 'name ail\nversion 0.2.6\ndep a 1.0.0 u v\n', 'name ail\nversion 0.2.6\nbin a a.aiw\ndep a ../a\n',
];

// manifest() on those texts against the command ail of the checkout,
// which takes the directory AIL_HOME names as AIL or says that AIL is
// not there: the lines of what differs
function manifests() {
  const out = [];
  const ail = path.join(root, 'build', 'ail');
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ail-check-')));
  try {
    const home = path.join(t, 'home');
    const pkg = path.join(t, 'pkg');
    fs.mkdirSync(path.join(home, 'lib'), { recursive: true });
    fs.mkdirSync(pkg);
    fs.symlinkSync(path.join(root, 'build', 'ailc'), path.join(home, 'ailc'));
    fs.symlinkSync(path.join(root, 'build', 'tools', 'indent'), path.join(home, 'indent'));
    fs.writeFileSync(path.join(pkg, 'Ailfile'), 'name p\nversion 0.0.1\n');
    let yes = 0;
    for (const text of MANIFESTS) {
      fs.writeFileSync(path.join(home, 'Ailfile'), text, 'latin1');
      let status = 0;
      let err = '';
      try {
        execFileSync(ail, ['fmt', '--check'], { cwd: pkg, env: { AIL_HOME: home }, stdio: ['ignore', 'ignore', 'pipe'] });
      } catch (e) {
        status = e.status;
        err = String(e.stderr);
      }
      const want = status === 0;
      if (!want && !(status === 4 && err.includes('AIL is not where'))) {
        out.push(`ail fmt --check ended with ${status} for the manifest ${JSON.stringify(text)}: ${err.trim()}`);
        continue;
      }
      yes += want;
      if (ext.manifest(text) !== want) out.push(`the manifest ${JSON.stringify(text)} is ${want ? 'one' : 'none'} for the command`);
    }
    if (yes === 0 || yes === MANIFESTS.length) out.push(`the command took ${yes} of ${MANIFESTS.length} manifests`);
  } finally {
    fs.rmSync(t, { recursive: true, force: true });
  }
  return out;
}

// formatter() on made trees: the lines of what it gives wrongly
function places() {
  const out = [];
  const t = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ail-check-')));
  const file = (...p) => {
    const f = path.join(t, ...p);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, '');
    return f;
  };
  // a program, which may be run
  const prog = (...p) => {
    const f = file(...p);
    fs.chmodSync(f, 0o755);
    return f;
  };
  // a manifest, as AIL has its own
  const mf = (...p) => fs.writeFileSync(file(...p), 'name ail\nversion 0.2.6\n');
  // AIL as an installation has it under a prefix, and as a checkout
  const inst = (d, exe) => {
    prog(d, 'bin', 'ail' + exe);
    mf(d, 'lib', 'ail', 'Ailfile');
    prog(d, 'lib', 'ail', 'ailc' + exe);
  };
  try {
    inst('inst', '');
    const ins = prog('inst', 'lib', 'ail', 'indent');
    prog('co', 'build', 'ail');
    mf('co', 'Ailfile');
    prog('co', 'build', 'ailc');
    const co = prog('co', 'build', 'tools', 'indent');
    inst('win', '.exe');
    const win = prog('win', 'lib', 'ail', 'indent.exe');
    // an installation without a formatter in a checkout that has one:
    // two that are AIL, and the first is the one
    inst('bare', '');
    mf('bare', 'Ailfile');
    prog('bare', 'build', 'ailc');
    prog('bare', 'build', 'tools', 'indent');
    // an installation whose manifest is none, in a checkout
    inst('mal', '');
    fs.writeFileSync(path.join(t, 'mal', 'lib', 'ail', 'Ailfile'), 'version broken\n');
    prog('mal', 'lib', 'ail', 'indent');
    mf('mal', 'Ailfile');
    prog('mal', 'build', 'ailc');
    const mal = prog('mal', 'build', 'tools', 'indent');
    // a folder with a link into the installation, to a directory beside
    // bin: link/.. is the installation, not the folder
    fs.mkdirSync(path.join(t, 'inst', 'current'));
    fs.mkdirSync(path.join(t, 'ws5'));
    fs.symlinkSync(path.join(t, 'inst', 'current'), path.join(t, 'ws5', 'link'));
    // an AIL whose manifest is a pipe that nobody writes to
    prog('pipe', 'ailc');
    prog('pipe', 'indent');
    execFileSync('mkfifo', [path.join(t, 'pipe', 'Ailfile')]);
    // a folder with a link to the command of the installation
    fs.mkdirSync(path.join(t, 'ws4'));
    fs.symlinkSync(path.join(t, 'inst', 'bin', 'ail'), path.join(t, 'ws4', 'ail'));
    // a formatter with no AIL around it
    prog('stray', 'bin', 'ail');
    prog('stray', 'lib', 'ail', 'indent');
    // a file named ail that is no program
    file('data', 'ail');
    // a folder with an installation under it
    inst(path.join('ws2', 'vendor'), '');
    const ven = prog('ws2', 'vendor', 'lib', 'ail', 'indent');
    // a folder that has the command, the build/ of a checkout
    prog('ws3', 'build', 'ail');
    mf('ws3', 'Ailfile');
    prog('ws3', 'build', 'ailc');
    const here = prog('ws3', 'build', 'tools', 'indent');
    fs.mkdirSync(path.join(t, 'ws'));
    fs.mkdirSync(path.join(t, 'link'));
    fs.symlinkSync(path.join(t, 'inst', 'bin', 'ail'), path.join(t, 'link', 'ail'));
    const ws = path.join(t, 'ws');
    const bin = (d) => path.join(t, d, 'bin');
    const cases = [
      ['an installation on PATH', '', ws, { PATH: `/nowhere:${bin('inst')}` }, 'linux', ins],
      ['a link to its command on PATH', '', ws, { PATH: path.join(t, 'link') }, 'linux', ins],
      ['a checkout on PATH', '', ws, { PATH: path.join(t, 'co', 'build') }, 'linux', co],
      ['an installation without a formatter', '', ws, { PATH: `${bin('bare')}:${bin('inst')}` }, 'linux', null],
      ['an installation with no manifest in a checkout', '', ws, { PATH: bin('mal') }, 'linux', mal],
      ['AIL_HOME with no manifest', '', ws, { AIL_HOME: path.join(t, 'mal', 'lib', 'ail'), PATH: bin('inst') }, 'linux', null],
      ['no PATH and the command in the folder', '', path.join(t, 'ws4'), {}, 'linux', null],
      ['an empty PATH and the command in the folder', '', path.join(t, 'ws4'), { PATH: '' }, 'linux', ins],
      ['an entry of PATH with .. behind a link', '', path.join(t, 'ws5'), { PATH: 'link/../bin' }, 'linux', ins],
      ['AIL_HOME with .. behind a link', '', path.join(t, 'ws5'), { AIL_HOME: 'link/../lib/ail' }, 'linux', ins],
      ['a formatter that no AIL is around', '', ws, { PATH: bin('stray') }, 'linux', null],
      ['a file ail that is no program', '', ws, { PATH: `${path.join(t, 'data')}:${bin('inst')}` }, 'linux', ins],
      ['an entry of PATH under the folder', '', path.join(t, 'ws2'), { PATH: 'vendor/bin' }, 'linux', ven],
      ['an entry of PATH with no name', '', path.join(t, 'ws3', 'build'), { PATH: `/nowhere::${bin('inst')}` }, 'linux', here],
      ['the folder is a checkout', '', path.join(t, 'co'), { PATH: bin('inst') }, 'linux', co],
      ['AIL_HOME before PATH', '', ws, { AIL_HOME: path.join(t, 'inst', 'lib', 'ail'), PATH: path.join(t, 'co', 'build') }, 'linux', ins],
      ['AIL_HOME of a checkout', '', ws, { AIL_HOME: path.join(t, 'co') }, 'linux', co],
      ['AIL_HOME under the folder', '', path.join(t, 'ws2'), { AIL_HOME: 'vendor/lib/ail' }, 'linux', ven],
      ['AIL_HOME that is no AIL', '', ws, { AIL_HOME: path.join(t, 'stray', 'lib', 'ail'), PATH: bin('inst') }, 'linux', null],
      ['AIL_HOME without a formatter', '', ws, { AIL_HOME: path.join(t, 'bare', 'lib', 'ail'), PATH: bin('inst') }, 'linux', null],
      ['the setting', 'x/indent', path.join(t, 'co'), { PATH: bin('inst') }, 'linux', path.join(t, 'co', 'x', 'indent')],
      ['no AIL', '', ws, { PATH: '/nowhere' }, 'linux', null],
      ['no PATH', '', ws, {}, 'linux', null],
      ['Windows', '', ws, { Path: `C:\\nowhere;;${bin('win')}` }, 'win32', win],
      ['no .exe on Windows', '', ws, { Path: bin('inst') }, 'win32', null],
      ['the checkout of AIL', '', root, {}, process.platform, path.join(root, 'build', 'tools', 'indent')],
    ];
    // what is there is compared as the system has it, a .. behind a
    // link followed; the trees are made of no link but those named
    const real = (p) => {
      try { return fs.realpathSync.native(p); } catch (e) { return p && path.normalize(p); }
    };
    for (const [name, set, cwd, env, platform, want] of cases) {
      const got = ext.formatter(set, cwd, env, platform);
      if (real(got) !== want) out.push(`the formatter for ${name} is ${got}, not ${want}`);
    }
    // in a process of its own, which is ended if the manifest is read
    // and the read waits
    try {
      const code = `const e = require(${JSON.stringify(path.join(__dirname, '..', 'extension.js'))});`
        + `console.log(JSON.stringify(e.formatter('', ${JSON.stringify(ws)}, { AIL_HOME: ${JSON.stringify(path.join(t, 'pipe'))} }, 'linux')));`;
      const got = execFileSync(process.execPath, ['-e', code], { timeout: 10000, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } }).toString().trim();
      if (got !== 'null') out.push(`the formatter for AIL_HOME with a pipe as its manifest is ${got}, not null`);
    } catch (e) {
      out.push(`the formatter for AIL_HOME with a pipe as its manifest: ${e.code === 'ETIMEDOUT' || e.signal ? 'no end in 10 seconds' : e.message}`);
    }
  } finally {
    fs.rmSync(t, { recursive: true, force: true });
  }
  return out;
}

async function main() {
  const tm = lib('vscode-textmate');
  const onig = lib('vscode-oniguruma');
  await onig.loadWASM(wasm());
  const gpath = path.join(__dirname, '..', 'syntaxes', 'ail.tmLanguage.json');
  const registry = new tm.Registry({
    onigLib: Promise.resolve({
      createOnigScanner: (s) => new onig.OnigScanner(s),
      createOnigString: (s) => new onig.OnigString(s),
    }),
    loadGrammar: async () => tm.parseRawGrammar(fs.readFileSync(gpath, 'utf8'), gpath),
  });
  const grammar = await registry.loadGrammar('source.ail');
  const stmts = statements();
  const met = new Set();
  let bad = 0;
  let nlines = 0;
  const say = (f, i, msg) => {
    if (++bad <= (+process.env.SHOW || 20)) console.log(`${f}:${i + 1}: ${msg}`);
  };
  // lines that no source of the repository has, checked like one: a use
  // whose path ends with a backslash, with a comment behind it, and the
  // statement after it; and the float literals of the reference, with
  // three words that are none
  const own = 'use "a\\" # the path is a and a backslash\nif x\n\tsys 60 "b\\"" # a comment\nend\n'
    + 'fadd 1.5 -0.25 as x\nfmul 2.5e-3 6.02214076E23 as y\nset (1.0e+5) as z\nset 1. .5 1e5 as w\n';
  for (const f of ['(lines of check.js)', ...files]) {
    // bytes as characters, so that a column is a byte
    const text = f.startsWith('(') ? own : fs.readFileSync(f).toString('latin1');
    const lines = text.split('\n');
    let stack = tm.INITIAL;
    let instr = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const r = grammar.tokenizeLine(line, stack);
      stack = r.ruleStack;
      nlines++;
      const scope = new Array(line.length).fill('');
      for (const t of r.tokens) {
        for (let c = t.startIndex; c < t.endIndex && c < line.length; c++) scope[c] = t.scopes.join(' ');
      }
      const began = instr;
      const [mask, s] = classes(line, instr);
      instr = s;
      for (let c = 0; c < line.length; c++) {
        if (mask[c] === 'c' && !scope[c].includes('comment.')) { say(f, i, `column ${c + 1} of a comment is ${scope[c] || 'nothing'}`); break; }
        if (mask[c] === 's' && !scope[c].includes('string.')) { say(f, i, `column ${c + 1} of a string is ${scope[c] || 'nothing'}`); break; }
        if (mask[c] === '' && /comment\.|string\./.test(scope[c])) { say(f, i, `column ${c + 1} is ${scope[c]} and is code`); break; }
      }
      for (const w of /^[ \t]*use[ \t]/.test(line) ? [] : line.matchAll(/[^ \t\r()]+/g)) {
        const cols = [...w[0]].map((_, k) => w.index + k);
        if (cols.some((c) => mask[c] !== '')) continue;
        const n = cols.filter((c) => scope[c].includes('constant.numeric')).length;
        if (NUMBER.test(w[0]) ? n < cols.length : n === cols.length) {
          say(f, i, `${w[0]} is ${NUMBER.test(w[0]) ? 'a number' : 'no number'} and ${n} of its columns are one`);
          break;
        }
      }
      if (began) continue;
      const m = /^[ \t]*([a-z][a-z0-9_]*)(.?)(.?)(.?)/.exec(line);
      if (!m) continue;
      const at = line.indexOf(m[1]);
      const rest = m[2] + m[3] + m[4];
      if (/^(=(?!=)|(<<|>>|[*\/%+\-&^|])=)/.test(rest)) {
        if (!scope[at].includes('variable.')) say(f, i, `${m[1]} is assigned and is ${scope[at] || 'nothing'}`);
      } else if (stmts.has(m[1]) && (m[2] === '' || ' \t\r#'.includes(m[2]))) {
        met.add(m[1]);
        if (!/keyword\.|storage\./.test(scope[at])) say(f, i, `the statement ${m[1]} is ${scope[at] || 'nothing'}`);
      }
    }
    const want = JSON.stringify(blocks(text));
    const got = JSON.stringify(ext.folds(lines));
    if (want !== got) say(f, 0, 'the folds are not the blocks of the formatter');
  }
  for (const s of stmts) {
    if (!met.has(s)) { console.log(`the statement ${s} is in no source`); bad++; }
  }
  for (const line of [...manifests(), ...places()]) { console.log(line); bad++; }
  console.log(`${files.length} sources, ${nlines} lines, ${stmts.size} statements, ${bad} wrong`);
  process.exit(bad ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(2); });
