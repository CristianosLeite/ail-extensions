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

// The path of the formatter for a file whose folder is cwd, or null if
// there is none: what the setting ail.indentPath names, there or not; else
// build/tools/indent of the folder, which a checkout of AIL has; else the
// formatter of the AIL that the command ail of PATH would find, as
// "Where AIL is" of docs/cli.md of AIL has it (tlfind of cli/tool.aiw):
// the directory AIL_HOME names and no other if it is set, else ../lib/ail
// from the directory of the command, where an installation has it, then
// .., a checkout with the command in build/. Such a directory has the
// formatter as indent or as build/tools/indent, on Windows with .exe.
function formatter(set, cwd, env, platform) {
  if (set) return path.resolve(cwd, set);
  const win = platform === 'win32';
  const exe = win ? '.exe' : '';
  const isfile = (p) => {
    try { return fs.statSync(p).isFile(); } catch (e) { return false; }
  };
  const own = path.join(cwd, 'build', 'tools', 'indent' + exe);
  if (isfile(own)) return own;
  const homes = [];
  if (env.AIL_HOME) {
    homes.push(path.resolve(cwd, env.AIL_HOME));
  } else {
    const key = Object.keys(env).find((k) => (win ? k.toUpperCase() : k) === 'PATH');
    for (const d of (key ? env[key] : '').split(win ? ';' : ':')) {
      if (!d || !isfile(path.join(d, 'ail' + exe))) continue;
      // the command looks from where its file is, not from a link to it
      let dir;
      try { dir = path.dirname(fs.realpathSync(path.join(d, 'ail' + exe))); } catch (e) { continue; }
      homes.push(path.join(dir, '..', 'lib', 'ail'), path.join(dir, '..'));
      break;
    }
  }
  for (const h of homes) {
    for (const p of [path.join(h, 'indent' + exe), path.join(h, 'build', 'tools', 'indent' + exe)]) {
      if (isfile(p)) return p;
    }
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

module.exports = { activate, deactivate, kind, strend, folds, formatter, indent };
