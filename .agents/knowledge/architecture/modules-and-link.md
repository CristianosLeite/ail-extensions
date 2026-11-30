---
title: Modules and the link to the main repository
last-verified: 2026-11-30
sources: [conversation 2026-11-21, conversation 2026-11-22 (in the aildb repository), Makefile, Ailfile, tools/check.sh]
status: current
---
# Modules and the link to the main repository

**Summary.** The directory `editors/` left the main repository on 2026-11-21 and is a module
of this one, which is for everything that brings the language into another program. A module
is a directory at the top. Since 2026-11-22 the repository is a package of AIL, with an
`Ailfile` in the place of `ail.pin`. The checks of the editors compare an extension with the
language, so they read the sources of AIL: a checkout that is named, or the version of the
line `ail` of `Ailfile`, fetched once.

## Decisions
- **A repository of extensions, `editors` a module of it** (user, 2026-11-21), on the model of
  ail-bench, which took the benchmarks the same day: the main repository keeps the compiler,
  the libraries and their tests.
- **The same link as ail-bench** (until 2026-11-22, see below)**:** a clone from the published address at a pinned revision by
  default, since the user required that a developer who clones only this repository can run
  it, and a link for a checkout that is being worked on. No submodule and no copy.
- **Only the checks need the main repository.** Installing or using an extension does not;
  `make` has no target but `check`.
- **The pin said which language the extensions were checked against** (until 2026-11-22)**:** a statement added
  there after that revision may be uncoloured here until the pin is moved.
- **A package of AIL, `Ailfile` in the place of `ail.pin`** (user, 2026-11-22: "ail-extensions
  still carries the ail.pin and has no Ailfile"; it was an item of the TODO of AIL since the
  packages). The manifest has the name `ail-extensions`, the version 0.1.0, a proposal, and
  the version of AIL; `ail test` runs `tests/`, which has the tests of the modules written in
  AIL. `ail.pin`, `tools/ail.sh` and `ail/` are gone. The package is the whole repository and
  not a module of it (agent): a dependency by address is a repository with the package at its
  top, so only so can a program name the MCP SDK, `ail-extensions:mcp/src/mcp.aiw`, by an
  address and a version. The first form of the SDK, a package in `mcp/` with its own manifest,
  had no address for that reason.
- **Who has only this repository can still run the check** (the requirement of 2026-11-21,
  kept; agent for the how): without a checkout named by `AIL` or `AILSRC`, `tools/check.sh`
  fetches the tag `v<version>` of the line `ail` of `Ailfile` into `build/`. The version of
  the manifest says which language the extensions were last checked against, as the pin did,
  by a release and not by a revision.
- **What the pin had hidden** (2026-11-22): it named a revision before `f4to8`, `f8to4` and
  `fdot4`, so the check never met them; against the tag `v0.1.0` it found them uncoloured,
  and the grammar got them in a commit of its own.
- **0.1.1, with AIL** (user, 2026-11-22: "migrate all to the version 0.1.1", the line `ail`
  and the version of each package): the manifest is `version 0.1.1` and `ail 0.1.1`, and
  the tag `v0.1.1` is what a program now names. The tag `v0.1.0` stays, with `ail 0.1.0`.

- **0.1.3, for AIL 0.2.6** (user, 2026-11-30): the line `ail` went from 0.2.0 to 0.2.6 with
  the work that brought the extension for VS Code to that version, and the version of the
  package to 0.1.3, asked for by the user because the manifest names another AIL; `mcp/`
  and `pdf/` are as in 0.1.2 and pass their tests with the release 0.2.6. The tag `v0.1.3`
  is the user's to give.

- **AIL 0.2.7 the same day** (user, 2026-11-30, once its tag was published): the line `ail`
  is 0.2.7, the release that has `box2`, and the extension 0.2.7. The package stays 0.1.3
  (agent, said to the user beforehand): no tag `v0.1.3` was given between the two, so no
  manifest with `ail 0.2.6` is named by anyone. Between the two versions of AIL nothing
  changed that this repository repeats: not `tools/lib/dent.aiw`, not `cli/`, not
  `docs/cli.md`; only the row of `box2` and its section of the reference.

- **0.1.3 is released** (user, 2026-11-30: "merge and publish v0.1.3"): the tag `v0.1.3` is
  on the merge of the pull request 8 into `main`, a tag and no release of GitHub, as the
  three before it. Its manifest asks for `ail 0.2.7`.

## Gotchas
- The version of the line `ail` must be a tag `v<version>` of the published repository, or
  the fetch of `make check` fails; a checkout can always be named.
- An extension installed by a link to `editors/vscode` of the main repository was left
  pointing at nothing by the move; the link must name this repository.
