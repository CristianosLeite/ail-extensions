// The AIL extension: formatting through the formatter of AIL and folding
// of blocks. Plain JavaScript, loaded as it is; nothing to build.
'use strict';
const cp = require('child_process');
const fs = require('fs');
const path = require('path');

const OPENERS = new Set(['fn', 'async', 'while', 'if', 'ifz', 'ifeq', 'ifne', 'iflt',
  'ifle', 'ifgt', 'ifge', 'ifslt', 'ifsle', 'ifsgt', 'ifsge']);

// What a line does to the depth, as dtkind in tools/lib/dent.aiw has it: 1 it
// opens a block, 2 it is else, 3 it is end, 0 anything else. The first
// word counts only when a blank, a comment or the end of the line follows.
function kind(line) {
  const m = /^[ \t]*([a-z0-9_]*)(.?)/.exec(line);
  if (m[2] !== '' && !' \t\r#'.includes(m[2])) return 0;
  if (m[1] === 'else') return 2;
  if (m[1] === 'end') return 3;
  return OPENERS.has(m[1]) ? 1 : 0;
}

// Whether a line ends inside a string, as dtstrend in tools/lib/dent.aiw.
function strend(line, s) {
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (s) {
      if (c === '\\') i++;
      if (c === '"') s = false;
    } else {
      if (c === '#') return false;
      if (c === '"') s = true;
    }
  }
  return s;
}

// The blocks of the lines as pairs [first, last] of line numbers from 0:
// an opener to the line before its end, and to the line before its else,
// which starts a range of its own. A line inside a string is no statement.
function folds(lines) {
  const out = [];
  const open = [];
  let instr = false;
  for (let i = 0; i < lines.length; i++) {
    if (instr) {
      instr = strend(lines[i], true);
      continue;
    }
    const k = kind(lines[i]);
    const closes = (k === 2 || k === 3) && open.length > 0;
    if (closes) {
      const from = open.pop();
      if (i - 1 > from) out.push([from, i - 1]);
    }
    // an else of no block opens none, as the formatter has it
    if (k === 1 || (k === 2 && closes)) open.push(i);
    // the path of a use has no escapes and ends on its line
    instr = !/^[ \t]*use[ \t]/.test(lines[i]) && strend(lines[i], false);
  }
  return out;
}

// Whether a text is a manifest as the command ail reads the Ailfile of an
// AIL, mfread of cli/manifest.aiw of AIL (docs/packages.md there): fields
// with blanks between, a field that starts with # ending its line; a name
// and a version, each once, and whatever else it has well formed.
function manifest(text) {
  const name = (t) => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(t);
  const version = (t) => {
    const m = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/.exec(t);
    return !!m && m.slice(1).every((n) => n.length <= 7 && +n <= 2097151);
  };
  // a path that stays inside the package
  const source = (t) => {
    if (t[0] === '/' || t.includes(':')) return false;
    let down = 0;
    for (const part of t.split('/')) {
      if (part === '..') {
        if (!down) return false;
        down--;
      } else if (part !== '' && part !== '.') down++;
    }
    return true;
  };
  const once = new Set();
  const bins = new Set();
  const deps = new Set();
  for (const line of text.split('\n')) {
    const f = [];
    for (const w of line.split(/[ \t\r]+/)) {
      if (w === '') continue;
      if (w[0] === '#') break;
      if (/[\x00-\x1f\x7f]/.test(w)) return false;
      f.push(w);
    }
    if (!f.length) continue;
    const k = f[0];
    if (k === 'name' || k === 'version' || k === 'ail') {
      if (f.length !== 2 || once.has(k)) return false;
      if (!(k === 'name' ? name : version)(f[1])) return false;
      once.add(k);
    } else if (k === 'bin' || k === 'testbin') {
      if (f.length !== 3 || !name(f[1]) || !source(f[2]) || bins.has(f[1])) return false;
      bins.add(f[1]);
    } else if (k === 'dep') {
      if (f.length !== 3 && f.length !== 4) return false;
      if (!name(f[1]) || f[1] === 'ail' || deps.has(f[1])) return false;
      if (f.length === 4 && !version(f[2])) return false;
      if (f[f.length - 1][0] === '-') return false;
      deps.add(f[1]);
    } else return false;
  }
  return once.has('name') && once.has('version');
}

// The path of the formatter for a file whose folder is cwd, or null if
// there is none: what the setting ail.indentPath names, there or not; else
// build/tools/indent of the folder, which a checkout of AIL has; else the
// formatter of the AIL that the command ail would find if a shell started
// it in the folder, as "Where AIL is" of docs/cli.md of AIL has it (tlfind
// and tlhomeat of cli/tool.aiw): the directory AIL_HOME names and no other
// if it is set, else ../lib/ail from the directory of the command, where
// an installation has it, then .., a checkout with the command in build/.
// The first of them that is AIL, with an Ailfile that is a manifest and
// the compiler as ailc or as build/ailc, is the one, also when it has no
// formatter, which is indent or build/tools/indent there. On Windows a
// program may have .exe after its name. With no PATH there is no command.
// A path of PATH or of AIL_HOME is given to the system as it is written,
// behind the folder if it does not start at the root: on Unix a .. behind
// a link is the directory above where the link leads, which a path put
// in order here would miss. The result may so have a .. in it.
function formatter(set, cwd, env, platform) {
  if (set) return path.resolve(cwd, set);
  const win = platform === 'win32';
  const under = (d, ...p) => (win ? path.join(d, ...p) : [d, ...p].join('/'));
  const from = (d) => (win ? path.resolve(cwd, d) : d === '' ? cwd : d[0] === '/' ? d : cwd + '/' + d);
  const isfile = (p) => {
    try { return fs.statSync(p).isFile(); } catch (e) { return false; }
  };
  // a program at a path, as tlprog has it: the path, or null
  const prog = (...p) => {
    const f = under(...p);
    return isfile(f) ? f : win && isfile(f + '.exe') ? f + '.exe' : null;
  };
  const indentof = (h) => prog(h, 'indent') || prog(h, 'build', 'tools', 'indent');
  const ishome = (h) => {
    // a file and nothing else: the read of a pipe would wait for its end
    if (!isfile(under(h, 'Ailfile'))) return false;
    let text;
    // bytes as characters, as the check reads a source
    try { text = fs.readFileSync(under(h, 'Ailfile')).toString('latin1'); } catch (e) { return false; }
    return manifest(text) && !!(prog(h, 'ailc') || prog(h, 'build', 'ailc'));
  };
  const own = prog(cwd, 'build', 'tools', 'indent');
  if (own) return own;
  if (env.AIL_HOME) {
    const h = from(env.AIL_HOME);
    return ishome(h) ? indentof(h) : null;
  }
  // the command as a shell finds it: the first file of that name in a
  // directory of PATH that may be run; on Unix an entry with no name is
  // the directory the shell is in, and one that starts there is under it
  const key = Object.keys(env).find((k) => (win ? k.toUpperCase() : k) === 'PATH');
  if (key === undefined) return null;
  for (const d of env[key].split(win ? ';' : ':')) {
    if (!d && win) continue;
    const cmd = under(from(d), win ? 'ail.exe' : 'ail');
    if (!isfile(cmd)) continue;
    if (!win) {
      try { fs.accessSync(cmd, fs.constants.X_OK); } catch (e) { continue; }
    }
    // the command looks from where its file is, not from a link to it
    let dir;
    // by the system: the realpath of Node puts the path in order first
    try { dir = path.dirname(fs.realpathSync.native(cmd)); } catch (e) { return null; }
    for (const h of [path.join(dir, '..', 'lib', 'ail'), path.join(dir, '..')]) {
      if (ishome(h)) return indentof(h);
    }
    return null;
  }
  return null;
}

// Run the formatter as a filter: the indented text, or an error.
function indent(tool, cwd, text) {
  return new Promise((resolve, reject) => {
    const child = cp.execFile(tool, ['-'], { cwd, encoding: 'utf8', maxBuffer: 1 << 28 },
      (err, stdout, stderr) => {
        if (err) reject(new Error(err.code === 'ENOENT'
          ? `${tool} not found: ail.indentPath is to name the formatter of AIL`
          : (stderr.trim() || err.message)));
        else resolve(stdout);
      });
    child.stdin.on('error', () => {});
    child.stdin.end(text);
  });
}

function activate(context) {
  const vscode = require('vscode');
  context.subscriptions.push(
    vscode.languages.registerDocumentFormattingEditProvider('ail', {
      async provideDocumentFormattingEdits(document) {
        const folder = vscode.workspace.getWorkspaceFolder(document.uri);
        const cwd = folder ? folder.uri.fsPath
          : document.uri.scheme === 'file' ? path.dirname(document.uri.fsPath) : process.cwd();
        const set = vscode.workspace.getConfiguration('ail', document.uri).get('indentPath');
        const tool = formatter(set, cwd, process.env, process.platform);
        if (!tool) {
          vscode.window.showErrorMessage('AIL: no formatter found: install AIL with its command ail'
            + ' on PATH, run make tools in a checkout of AIL, or set ail.indentPath');
          return [];
        }
        const text = document.getText();
        let done;
        try {
          done = await indent(tool, cwd, text);
        } catch (e) {
          vscode.window.showErrorMessage(`AIL: ${e.message}`);
          return [];
        }
        if (done === text) return [];
        const all = new vscode.Range(document.positionAt(0), document.positionAt(text.length));
        return [vscode.TextEdit.replace(all, done)];
      }
    }),
    vscode.languages.registerFoldingRangeProvider('ail', {
      provideFoldingRanges(document) {
        const lines = [];
        for (let i = 0; i < document.lineCount; i++) lines.push(document.lineAt(i).text);
        return folds(lines).map(([a, b]) => new vscode.FoldingRange(a, b));
      }
    }));
}

function deactivate() {}

module.exports = { activate, deactivate, kind, strend, folds, manifest, formatter, indent };
