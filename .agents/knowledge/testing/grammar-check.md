---
title: Grammar check
last-verified: 2026-11-30
sources: [conversation 2026-11-21, conversation 2026-11-30, editors/vscode/check.sh, editors/vscode/test/check.js]
status: current
---
# Grammar check

**Summary.** `make check` colours every `.aiw` source of the main repository with the grammar,
using the runtime and the libraries of an installed VS Code and no window, and compares the
folds with the formatter. On 2026-11-21, against revision b8a090e linked as a checkout, it
reported 1207 sources, 44010 lines, 87 statements, 0 wrong; on 2026-11-30, against the tag
`v0.2.6`, 1407 sources, 68544 lines, 93 statements, 0 wrong, and against `v0.2.7` 1411
sources, 68968 lines, 94 statements, 0 wrong.

## Decisions
- **The editor's own libraries** (`vscode-textmate`, `vscode-oniguruma`, through
  `ELECTRON_RUN_AS_NODE=1`): another implementation of TextMate grammars could colour
  otherwise, and the machine it was written on has no `node`.
- **The statements come from `compiler/tables.aiw`**, not from a list here, and each must be
  met in some source, so a statement the grammar does not know fails the check.
- **Run by hand, not by a test suite of the main repository:** it needs an installed editor.
- **Numbers are checked by words** (2026-11-30): a word of the code, what blanks and
  parentheses are around, that is an integer or a float literal by `docs/language.md` must be
  a number in every column, and no other word in all of its own. A number inside an
  expression (`x=a+1.5`) is part of a longer word and is not looked at. A number too big
  for 64 bits counts as one, and the line of a `use` is left out
  (`tests/use_trailing_token.aiw` of AIL has a number there that is a syntax error).
- **The lookup of the formatter is checked on made trees** (2026-11-30): `places` of
  `check.js` makes an installation, a checkout, a link to a command and a tree with `.exe`
  in a temporary directory and compares what `formatter` gives. That holds the function to
  the layout as this repository read it in `docs/cli.md`, not to the command `ail`. The
  review of the pull request 8 found two cases the first trees did not have, since their
  files `ail` were not programs and every directory with a formatter was a whole AIL: the
  trees now have programs that may be run, an AIL without a formatter beside a file named
  like one, a formatter with no AIL around it, a file `ail` that is no program, and entries
  of `PATH` under the folder and with no name; 20 cases. Each of the four faults put back
  into the function is named by the check. By hand on 2026-11-30, with the release 0.2.6:
  where `ail fmt` says `this AIL has no formatter` the function gives none, and where `sh`
  finds the installation behind a file that may not be run the function does too.
- **The manifest is compared with the command itself** (2026-11-30, after the second review
  found a third and a fourth difference from the command): `tools/check.sh` builds
  `build/ail` of the checkout, and `manifests` of `check.js` writes each of 52 texts, one a
  rule of `mfread`, as the `Ailfile` of a directory with the compiler and the formatter of
  the checkout, runs `ail fmt --check` with `AIL_HOME` on it in a package it makes, and
  requires `manifest` to say yes where the command ends with 0 and no where it says that
  AIL is not there; 13 of the 52 are manifests. Seven rules taken out of `manifest` one at
  a time were each named. The trees of `places` have manifests since, with two more
  directories (an AIL without a formatter inside one with, a directory with no manifest
  inside an AIL) and a folder with a link to the command for no `PATH` and an empty one;
  24 cases. Which formatter the command takes from `PATH` is still not asked of it.
- After the third review the trees have a link from a folder into an installation, for a
  path of `PATH` and one of `AIL_HOME` with `..` behind it (26 cases), and what the function
  gives is compared as the system resolves it. A directory whose `Ailfile` is a pipe
  (`mkfifo`) is asked for in a process of its own with 10 seconds, so that a read that
  waits is a wrong line and not a check that never ends. Each of the three put back was
  named. By hand with the release 0.2.7: `/bin/sh` and `ail fmt --check` take the
  installation for both paths, as the function does.

## What it found
- Its first run, in the main repository, found 579 lines wrong: `sys` before a number, and
  `call`, `tail`, `jmp` without a name were not coloured, the string of a `use` without its
  quote ran over the next lines, and an `else` of no block folded. All were fixed.
- The check of numbers, when it was written on 2026-11-30, named 30 lines: every float
  literal was coloured in pieces (`2.5e-3` as `2` and `3`). The rule of a number got the
  float literal.
- A check passes on what the sources of its version have: with `ail 0.2.0` in `Ailfile` the
  check on GitHub passed for a grammar without `ssd2`, a statement of 0.2.6. The line `ail`
  is to follow the releases of AIL.

## Not checked
- The colours a theme gives the scopes, and anything that needs the window: Format Document
  itself, the settings of `package.json`. Nothing is run on Windows.
- (Until 2026-11-22: a clone made by `tools/ail.sh` from the published address.) Since then `make check` without a checkout fetches the tag of the version in `Ailfile`; run so on 2026-11-22 for `v0.1.0`, 1232 sources and no wrong line.
