---
title: VS Code extension
last-verified: 2026-11-30
sources: [conversation 2026-11-20, conversation 2026-11-21, conversation 2026-11-30, editors/vscode/]
status: current
---
# VS Code extension

**Summary.** `editors/vscode/` colours `.aiw` files with a TextMate grammar, folds their
blocks and formats them through the formatter of AIL, that of the workspace if it is a
checkout and else that of the installed AIL. It is plain
JavaScript with no build step and no dependency.

## Decisions
- **No build step, no dependency** (the user's choice, 2026-11-20): the extension is installed
  by a link to its directory.
- **Formatting is the formatter of the language**, run as `indent -` in the workspace folder
  of the file, so the editor and the tests of a repository cannot disagree. No formatter
  found gets a message, not a guess.
- **Where the formatter is** (user, 2026-11-30, asked whether Format Document is to find the
  formatter of an installed AIL): until then it was `build/tools/indent` of the workspace
  folder alone, which only a checkout of AIL has, so a package such as aildb or this
  repository could not be formatted from the editor. `formatter` of `extension.js` takes the
  setting `ail.indentPath` if it is set (its default is empty since then), else
  `build/tools/indent` of the folder, so that a checkout is formatted by its own formatter
  and not by an older installed one (agent), else what the command `ail` would use, by
  "Where AIL is" of `docs/cli.md` of AIL: `AIL_HOME` and nothing else if it is set, else
  from the real place of `ail` on `PATH`, `../lib/ail` and then `..`; `indent` or
  `build/tools/indent` there, with `.exe` on Windows. `ail fmt` is not run: it formats the
  files of a package, and the editor has text that may not be saved.
- **The AIL is chosen first, then its formatter** (review of the pull request 8,
  2026-11-30): the first form looked for a file `indent` in `../lib/ail` and then in `..`,
  so with an installation that had no formatter and a file of that name at `..` it took the
  file, where `ail fmt` of 0.2.6 says `this AIL has no formatter`. `formatter` now takes the
  first directory that is AIL as `tlhomeat` has it, an `Ailfile` and the compiler as `ailc`
  or `build/ailc`, and its formatter or none.
- **The command is the one a shell would start in the folder** (same review): the first
  form stopped at any file named `ail`, took an entry of `PATH` that is no full path from
  the directory of the editor's process and skipped an entry with no name. It is now the
  first file that may be run, with such an entry taken from the workspace folder and, on
  Unix, an entry with no name the folder itself.
- **The manifest is read as the command reads it** (second review of the pull request 8,
  2026-11-30): with "a file is enough", an installation whose `Ailfile` was `version broken`
  in a checkout that was AIL gave the formatter of the installation, where the command
  passes over it and takes the checkout, and `AIL_HOME` on such a directory gave a
  formatter where the command ends with 4. `manifest` of `extension.js` repeats `mfread`
  of `cli/manifest.aiw`: every key, not only the name and the version, since one line that
  is wrong makes the directory no AIL.
- **No `PATH` is no command** (same review): a `PATH` that is not set was read as an empty
  one, which on Unix names the folder, so a link `ail` in the workspace was followed where
  `sh` finds no command.
- **A path is the system's to follow** (third review of the pull request 8, 2026-11-30):
  with `PATH=link/../bin`, `link` leading into an installation, `sh` finds the command of
  the installation, and the function looked in `bin` of the folder, since `path.resolve`
  takes `link/..` away before the system sees it. On Unix `formatter` now joins a path of
  `PATH` or of `AIL_HOME` to the folder with a `/` and nothing else (`under`, `from`), and
  asks the system for the place of the command with `fs.realpathSync.native`: the
  `realpathSync` of Node puts the path in order first, as `path.join` does. What it gives
  may so have a `..` in it. On Windows a `..` is taken from the text, and `path` is used.
- **The manifest is read only if it is a file** (same review): the read that took the
  place of the test for a file would wait for the end of a pipe named `Ailfile` and hold
  the process of the extensions.
- **What the lookup leaves out**: whether a file of Windows may be run is not asked, and
  `PATHEXT` is not read: the command there is `ail.exe`.
- **The version of the extension is that of the AIL it was last brought to** (user,
  2026-11-30: 0.2.6, and 0.2.7 the same day), not the version of the package in `Ailfile`.
- **Folding repeats two rules of `tools/lib/dent.aiw`** (`dtkind`, `dtstrend`) in
  `extension.js`, since folding must work without the tool. The check compares the folds with
  the tool on every source.
- **A tab is shown two columns wide**; sources are indented with one tab a block because that
  costs fewer tokens than spaces ([source style](https://github.com/CristianosLeite/ail/blob/main/.agents/knowledge/architecture/source-style.md)).

## How to apply
- A new block statement: `extension.js`, the grammar, `language-configuration.json`, then
  `make check`.
- The user found the extension working in the editor on 2026-11-21: colours, folding and
  formatting. The lookup of 2026-11-30 was run with the runtime of the editor and the
  release 0.2.6 on `PATH` (this repository: `lib/ail/indent` of the release; a checkout: its
  own), not in the window, and not on Windows.
- A change to "Where AIL is" in the main repository is a change to `formatter` and to the
  trees of `places` in `test/check.js`.
