# AIL for VS Code

Support for AIL sources (`.aiw`): syntax highlighting, folding of the
blocks (`fn`, `while`, `if` in every form, `else`) and Format Document,
which runs the formatter of AIL, its program `indent`, and so gives the
indentation that `docs/language.md` of AIL describes under "Source
style". A tab is shown two columns wide.

The extension is plain JavaScript and has nothing to build or install
besides itself. From the top of this repository:

```
ln -s "$PWD/editors/vscode" ~/.vscode/extensions/ail.ail-0.2.7
```

Restart VS Code after that. Format Document needs AIL: an installed one
with its command `ail` on `PATH`, or, in a checkout of AIL you work in,

```
make tools                                            # builds build/tools/indent
```
 To try it without installing:

```
code --extensionDevelopmentPath="$PWD/editors/vscode" .
```

Format Document takes the formatter that the setting `ail.indentPath`
names, if it names one. Else it takes `build/tools/indent` of the
workspace folder of the file, if it is there, so a checkout of AIL is
formatted by its own formatter; else that of the AIL the command `ail`
would use, found as `docs/cli.md` of AIL says under "Where AIL is": in
the directory the variable `AIL_HOME` names, if it is set, and else
from the command `ail` that a shell would start in that folder,
`../lib/ail` for an installation and `..` for a checkout. The first of
them that is AIL, with a manifest `Ailfile` and its compiler, is the one, and
its formatter is `indent` or `build/tools/indent` there; if it has
none, Format Document says so and takes no other. On Windows a
program may have `.exe` after its name. Folding and highlighting need no tool.

The rules of a line (which word opens a block, when a line is inside a
string) are those of `tools/lib/dent.aiw` of the AIL repository, written
again in `extension.js`
for the folding; a new block statement of the language is added in both,
in the grammar and in `language-configuration.json`.

`make check` at the top of this repository (`editors/vscode/check.sh`)
checks the grammar and the folding on every source of the AIL
repository, which it fetches, without the window of the editor, with the
libraries an installed VS Code colours with (`test/check.js`): the first
word of a line that is a statement of `compiler/tables.aiw` must be
coloured as one, a name that is assigned as a variable, a comment, a
string and a number, a float literal too, as what they are, and the
folds must be the blocks that `build/tools/indent` indents. It also
asks `extension.js` for the formatter in directories it makes as an
installation and a checkout lay theirs out, and compares what it takes
for a manifest with what the command `ail` of the checkout takes. Run it after a change to
the grammar, to `extension.js` or to the statements of the language.
