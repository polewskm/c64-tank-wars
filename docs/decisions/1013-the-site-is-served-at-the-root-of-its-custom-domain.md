# 1013. The site is served at the root of its custom domain

- **Status:** Accepted
- **Date:** 2026-12-05
- **Deciders:** Marcin Polewski
- **Amends:** 1009

## Context

[ADR-1009](1009-github-pages-serves-every-version-folder-rebuilt-at-each-release.md) decision 4 gives each version
folder the URL `https://polewskm.github.io/c64-tank-wars/<folder>/`. The repository's Pages settings name a custom
domain instead. Read with `gh api repos/polewskm/c64-tank-wars/pages` on 2026-12-05: the domain is `c64.ncode.io`,
the site is built by GitHub Actions (`build_type: workflow`), HTTPS is enforced, its certificate is approved and the
domain is verified; in DNS, `c64.ncode.io` is a CNAME of `polewskm.github.io`. With a custom domain, GitHub Pages
serves the site at the domain's root and redirects the `github.io` address to it, and a site deployed by Actions needs
no `CNAME` file. The domain may change; the site stays at the root of one.

## Decision

1. The site is served at the root of the custom domain the repository's Pages settings name, `c64.ncode.io` as set on
   2026-12-05: each version folder at `/<folder>/`, such as `/v1/`, and the newest folder's page at `/`. This replaces
   the URL of ADR-1009 decision 4; the rest of ADR-1009 stands.
2. The domain is a setting, not part of the build. No file the build, the tests or the page read names it, and every
   address on the site is relative
   ([ADR-1012](1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md)), so another domain
   changes only the Pages settings and the DNS.
3. The Actions deployment carries no `CNAME` file.

## Options considered

- **The project address, `polewskm.github.io/c64-tank-wars/`:** its origin is shared by every Pages site of the
  account, whose pages could frame the emulator
  ([ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md)).
- **The domain written into the build:** a change of domain would need a release.
- **A custom domain set in the settings and named nowhere in the build (chosen).**

## Consequences

- The site has an origin of its own, which no other site shares.
- A release's notes name each folder's address with the domain the settings name when they are written (#25).
- Moving to another domain is a settings and DNS change; links to the old one stop working unless it redirects.

## References

- [ADR-1009](1009-github-pages-serves-every-version-folder-rebuilt-at-each-release.md), which this record amends,
  [ADR-1011](1011-the-sites-vc64web-page-stays-on-the-site-and-the-games-page-takes-the-visitors-roms.md) and
  [ADR-1012](1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md).
- [Managing a custom domain for your GitHub Pages site](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).
- Issues [#23](https://github.com/polewskm/c64-tank-wars/issues/23) and
  [#25](https://github.com/polewskm/c64-tank-wars/issues/25).
