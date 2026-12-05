// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Builds the web version into artifacts/site/ (ADR-1007 to ADR-1009, ADR-1011): each built folder at <folder>/ with
// its page and programs, the newest folder's page at the root, and the emulator (vendor/vc64web/) and the Open ROMs
// (vendor/open-roms/) once. The vendored files stay as upstream wrote them, except the emulator's index.html, which
// gets the changes in EMULATOR_PAGE_CHANGES.
//
// Usage:
//   node tools/site-build.mjs <folder>...    builds the site for these folders under artifacts/, the newest last

import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = 'artifacts/site';

export const PROGRAMS = [
  { file: 'tankwars.prg', label: 'Assembly version', roms: 'any' },
  { file: 'tankwars-basic.prg', label: 'BASIC version', roms: 'commodore' },
  { file: 'tankwars.d64', label: 'Disk', roms: 'commodore' },
];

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

// The game's page: the template with its placeholders filled; one button for each program in files.
export function renderPage(template, { version, shared, programs, files }) {
  const buttons = PROGRAMS.filter((p) => files.includes(p.file))
    .map((p) => `      <button type="button" data-file="${programs}${p.file}" data-roms="${p.roms}">` +
      `${p.label}</button>`)
    .join('\n');
  const page = template.split('{{version}}').join(version).split('{{shared}}').join(shared)
    .split('{{programs}}').join(buttons);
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
  const site = join(root, SITE);
  rmSync(site, { recursive: true, force: true });
  mkdirSync(site, { recursive: true });
  for (const [from, to] of [['web/play.js', 'play.js'], ['web/play.css', 'play.css'], ['LICENSE.txt', 'LICENSE.txt']]) {
    copyFileSync(join(root, from), join(site, to));
  }
  cpSync(join(root, 'vendor', 'vc64web'), join(site, 'vc64web'), { recursive: true });
  cpSync(join(root, 'vendor', 'open-roms'), join(site, 'open-roms'), { recursive: true });
  const emulatorPage = readFileSync(join(root, 'vendor', 'vc64web', 'index.html'), 'utf8');
  writeFileSync(join(site, 'vc64web', 'index.html'), adaptEmulatorPage(emulatorPage));

  const template = readFileSync(join(root, 'web', 'index.html'), 'utf8');
  let lastFiles = [];
  for (const folder of folders) {
    const files = PROGRAMS.map((p) => p.file).filter((file) => existsSync(join(root, 'artifacts', folder, file)));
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
