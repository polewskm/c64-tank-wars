// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Builds the web version into artifacts/site/ (ADR-1007 to ADR-1009, ADR-1011, ADR-1012): each built folder at
// <folder>/ with its page and programs, the newest folder's page at the root, and once for every page the page's
// script, styles, fonts and images (from artifacts/web/assets/, which pnpm --dir web build writes), the emulator
// (vendor/vc64web/), the Open ROMs (vendor/open-roms/), the Tank Wars ROMs (artifacts/roms/, with the project's licence
// and roms/NOTICE.md), NCode Brand's notices (vendor/brand/) and the photos' credits (vendor/imagery/README.md). The vendored files stay as upstream wrote them, except the emulator's index.html, which
// gets the changes in EMULATOR_PAGE_CHANGES. Every path is relative, so the site works at the root of any domain.
//
// Usage:
//   node tools/site-build.mjs <folder>...    builds the site for these folders under artifacts/, the newest last

import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'artifacts/site';

// Where pnpm --dir web build writes the page: index.html, the template of every page, and assets/ (ADR-1012).
export const PAGE_BUILD = 'artifacts/web';

// The programs a version folder can have, in the order the page offers them.
export const PROGRAM_FILES = ['tankwars.prg', 'tankwars-basic.prg', 'tankwars.d64'];

// The Tank Wars ROMs (roms/NOTICE.md): where tools/roms-build.mjs writes them, their folder on the site and the four
// files the site takes from there.
export const ROMS = 'artifacts/roms';
export const ROMS_SITE = 'tank-wars-roms';
export const ROM_FILES = ['kernal.rom', 'basic.rom', 'chargen.rom', 'dos1541.rom'];

// The notices the page's NCode Brand files need beside them on the site (ADR-1012): the Apache License 2.0, the
// copyright notice, the trademark terms and each typeface's SIL Open Font License.
export const BRAND_NOTICES = ['LICENSE.txt', 'COPYRIGHT.txt', 'TRADEMARKS.md', 'fonts/OFL-Instrument-Sans.txt',
  'fonts/OFL-Martian-Mono.txt'];

export const FRAME_GUARD = '!function(){try{' +
  'for(var w=window;w.parent!==w;w=w.parent)if(w.parent.location.origin!==window.location.origin)throw 0;' +
  'if(window.opener&&window.opener.location.origin!==window.location.origin)throw 0}' +
  'catch(e){window.stop();window.location.replace("about:blank")}}()';

export const CHANGE_NOTICE = "Changed on 2026-12-05 by C64 Tank Wars's tools/site-build.mjs (GPL-3.0 section 5a): " +
  "this copy stops loading when another site's page frames or opens it, and leaves out an analytics script and the " +
  "redirect to " +
  "vc64web's legacy build. README.md, beside this file, names the unchanged file and its source.";

export const EMULATOR_PAGE_CHANGES = [
  { find: '<!doctypehtml>', replace: `<!doctypehtml><!-- ${CHANGE_NOTICE} --><script>${FRAME_GUARD}</script>` },
  {
    find: '<script src=https://cloud.umami.is/script.js defer data-website-id=b85c3739-f3c0-4316-8ed8-f3f1718161ee>' +
      '</script>',
    replace: '',
  },
  { find: ',window.location.href="https://vc64web.github.io/legacy/"+window.location.hash', replace: '' },
];

// vc64web's index.html with EMULATOR_PAGE_CHANGES applied; each change must match exactly once.
export function adaptEmulatorPage(html) {
  for (const { find, replace } of EMULATOR_PAGE_CHANGES) {
    const n = html.split(find).length - 1;
    if (n !== 1) {
      throw new Error(`vc64web's index.html holds "${find.slice(0, 40)}" ${n} times, not once: ` +
        'update EMULATOR_PAGE_CHANGES in tools/site-build.mjs (ADR-1011)');
    }
    html = html.split(find).join(replace);
  }
  return html;
}

// The game's page: the built template with its files under shared and its placeholders filled; data-programs lists
// the paths of the programs in files, in PROGRAM_FILES order.
export function renderPage(template, { version, shared, programs, files }) {
  if (!template.includes('"./assets/')) {
    throw new Error('the page template loads nothing from ./assets/: build it with web/vite.config.ts');
  }
  const paths = PROGRAM_FILES.filter((file) => files.includes(file)).map((file) => `${programs}${file}`).join(' ');
  const page = template.split('"./assets/').join(`"${shared}assets/`).split('{{version}}').join(version)
    .split('{{shared}}').join(shared).split('{{programs}}').join(paths);
  if (page.includes('{{')) {
    throw new Error('the page template holds a placeholder that renderPage does not fill: ' +
      `"${page.slice(page.indexOf('{{'), page.indexOf('{{') + 20)}"`);
  }
  return page;
}

// Writes the site for root/artifacts/<folder> of each folder, the newest last; returns the site's folder.
export function buildSite(root, folders) {
  if (folders.length === 0) {
    throw new Error('name at least one version folder, such as v1');
  }
  for (const folder of folders) {
    if (!existsSync(join(root, 'artifacts', folder))) {
      throw new Error(`artifacts/${folder} doesn't exist: build ${folder} first`);
    }
  }
  if (!existsSync(join(root, PAGE_BUILD, 'index.html'))) {
    throw new Error(`${PAGE_BUILD}/index.html doesn't exist: build the page first with pnpm --dir web build`);
  }
  for (const file of ROM_FILES) {
    if (!existsSync(join(root, ROMS, file))) {
      throw new Error(`${ROMS}/${file} doesn't exist: build the ROMs first with node tools/roms-build.mjs`);
    }
  }
  const site = join(root, SITE);
  rmSync(site, { recursive: true, force: true });
  mkdirSync(site, { recursive: true });
  copyFileSync(join(root, 'LICENSE.txt'), join(site, 'LICENSE.txt'));
  for (const file of BRAND_NOTICES) {
    mkdirSync(dirname(join(site, 'brand', file)), { recursive: true });
    copyFileSync(join(root, 'vendor', 'brand', file), join(site, 'brand', file));
  }
  mkdirSync(join(site, 'imagery'), { recursive: true });
  copyFileSync(join(root, 'vendor', 'imagery', 'README.md'), join(site, 'imagery', 'README.md'));
  cpSync(join(root, PAGE_BUILD, 'assets'), join(site, 'assets'), { recursive: true });
  cpSync(join(root, 'vendor', 'vc64web'), join(site, 'vc64web'), { recursive: true });
  cpSync(join(root, 'vendor', 'open-roms'), join(site, 'open-roms'), { recursive: true });
  mkdirSync(join(site, ROMS_SITE), { recursive: true });
  for (const file of ROM_FILES) {
    copyFileSync(join(root, ROMS, file), join(site, ROMS_SITE, file));
  }
  copyFileSync(join(root, 'LICENSE.txt'), join(site, ROMS_SITE, 'LICENSE.txt'));
  copyFileSync(join(root, 'roms', 'NOTICE.md'), join(site, ROMS_SITE, 'NOTICE.md'));
  const emulatorPage = readFileSync(join(root, 'vendor', 'vc64web', 'index.html'), 'utf8');
  writeFileSync(join(site, 'vc64web', 'index.html'), adaptEmulatorPage(emulatorPage));

  const template = readFileSync(join(root, PAGE_BUILD, 'index.html'), 'utf8');
  let lastFiles = [];
  for (const folder of folders) {
    const files = PROGRAM_FILES.filter((file) => existsSync(join(root, 'artifacts', folder, file)));
    mkdirSync(join(site, folder), { recursive: true });
    for (const file of files) {
      copyFileSync(join(root, 'artifacts', folder, file), join(site, folder, file));
    }
    const page = renderPage(template, { version: folder, shared: '../', programs: '', files });
    writeFileSync(join(site, folder, 'index.html'), page);
    lastFiles = files;
  }
  const newest = folders.at(-1);
  const rootPage = renderPage(template, { version: newest, shared: '', programs: `${newest}/`, files: lastFiles });
  writeFileSync(join(site, 'index.html'), rootPage);
  return site;
}

function main(argv) {
  const root = join(import.meta.dirname, '..');
  const site = buildSite(root, argv);
  console.log(`${SITE}: the web version of ${argv.join(', ')}`);
  return site ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
