# Architecture

[//]: # "Maintainers: describe the components, as a diagram and a table (Component, Role), and the rules the design
keeps."

How C64 Tank Wars is built. [assurance-case.md](assurance-case.md) explains why the design meets its security
requirements.

## Components

Not described yet.

## Design Rules

- Decisions the design rests on are recorded in [decisions/](decisions/README.md).

## Build and Release

CI runs the project's commands on every pull request
(`.github/workflows/ci.yml`). Releases are tagged when `AGENTS.md`'s Landing section sets `release: tag`, and published too with
`tag+release`, as
[ADR-0016](decisions/project-template/0016-releases-are-tagged-and-published-when-their-pull-request-merges.md)
records.
After each release, `.github/workflows/release-files.yml` attaches the programs and the disk to it, and
`.github/workflows/pages.yml`, Publish the web version, builds the site from the newest release, deploys it to GitHub
Pages at the root of the domain the repository's Pages settings name and links the release's notes to its version's
page ([ADR-1009](decisions/1009-github-pages-serves-every-version-folder-rebuilt-at-each-release.md),
[ADR-1013](decisions/1013-the-site-is-served-at-the-root-of-its-custom-domain.md)).
