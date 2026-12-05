# 1001. 64tass and Node.js build every program and disk

- **Status:** Accepted (amended by 1005)
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski

## Context

A release needs three files: the assembled program, the tokenized BASIC program and a `.d64` disk image holding both.
The usual tools are 64tass for the assembly, and VICE's `petcat` and `c1541` for the BASIC and the disk. VICE's tools come
only with a full VICE install, which Linux distributions split differently and Windows ships as a zip, and the
template's ADR-0021 puts tooling in Node.js first, then Go, then PowerShell, and never Python.

## Decision

64tass is the only outside tool. Two Node.js ES modules, using only Node's built-in modules, do the rest:

- `tools/basic-tokenize.mjs` turns a BASIC V2 listing in petcat's text style (lower-case keywords, `{codes}` in strings)
  into a `.prg` loading at `$0801`.
- `tools/d64-write.mjs` writes a standard 35-track 1541 image with a BAM, a directory and the files.

`./build/build.ps1`, PowerShell 7, finds 64tass, runs it and the two modules, and writes `artifacts/`. CI installs 64tass
from the runner's package manager. Node.js comes from `.node-version` (the project's `uses_node` answer).

## Options considered

- **petcat and c1541:** proven, but tie every build to a VICE install that differs per platform.
- **Python scripts:** excluded by the template's ADR-0021.
- **The C64's own BASIC to tokenize:** needs an emulator in the build.

## Consequences

- A contributor needs 64tass and Node.js, both available on Windows, Linux and macOS.
- The tokenizer and disk writer are this project's code, so they have tests: known listings tokenize to known bytes, and
  a written disk reads back its directory and files.
- A BASIC listing can use only the keywords and `{codes}` the tokenizer knows; it fails on any other.

## References

- The template's ADR-0021 in [project-template/](project-template/README.md).
- [Game design](../designs/game-design.md), D2.
