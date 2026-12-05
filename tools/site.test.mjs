// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks the files ./build/build.ps1 wrote to artifacts/site/, the web version of each version folder under src/.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { listIterations } from './iterations.mjs';
import { PROGRAMS, SITE, adaptEmulatorPage, renderPage } from './site-build.mjs';
import { listFiles } from './vendor.mjs';

const root = join(import.meta.dirname, '..');
const site = join(root, SITE);
const folders = listIterations(root).map(({ name }) => name);
const newest = folders.at(-1);

const siteFile = (path) => {
  const file = join(site, ...path.split('/'));
  assert.ok(existsSync(file), `${SITE}/${path} is missing: run ./build/build.ps1 first`);
  return readFileSync(file);
};
const siteText = (path) => siteFile(path).toString('utf8');
const vendorText = (path) => readFileSync(join(root, 'vendor', ...path.split('/')), 'utf8');
const template = () => readFileSync(join(root, 'web', 'index.html'), 'utf8');
const programsOf = (folder) =>
  PROGRAMS.map((p) => p.file).filter((file) => existsSync(join(root, 'artifacts', folder, file)));

test('the site holds exactly the files the build puts there', () => {
  const expected = ['index.html', 'play.js', 'play.css', 'LICENSE.txt'];
  for (const folder of folders) {
    expected.push(`${folder}/index.html`, ...programsOf(folder).map((file) => `${folder}/${file}`));
  }
  for (const file of listFiles(join(root, 'vendor', 'vc64web'))) expected.push(`vc64web/${file}`);
  for (const file of listFiles(join(root, 'vendor', 'open-roms'))) expected.push(`open-roms/${file}`);
  assert.ok(existsSync(site), `${SITE} is missing: run ./build/build.ps1 first`);
  assert.deepEqual(listFiles(site), expected.sort());
});

for (const folder of folders) {
  test(`${folder}: the page and each program are on the site`, () => {
    const files = programsOf(folder);
    for (const file of files) {
      const built = readFileSync(join(root, 'artifacts', folder, file));
      const message = `${SITE}/${folder}/${file} equals artifacts/${folder}/${file}`;
      assert.ok(siteFile(`${folder}/${file}`).equals(built), message);
    }
    const page = renderPage(template(), { version: folder, shared: '../', programs: '', files });
    assert.equal(siteText(`${folder}/index.html`), page);
  });
}

test('the root page plays the newest version', () => {
  const page = renderPage(template(), {
    version: newest,
    shared: '',
    programs: `${newest}/`,
    files: programsOf(newest),
  });
  assert.equal(siteText('index.html'), page);
});

test("every page's links resolve to files on the site", () => {
  const pages = ['index.html', ...folders.map((folder) => `${folder}/index.html`)];
  const present = new Set(listFiles(site));
  for (const page of pages) {
    const html = siteText(page);
    const values = [...html.matchAll(/\b(?:src|href|data-file)="([^"]*)"/g)].map((match) => match[1]);
    assert.ok(values.length > 0, `${page} has links`);
    for (const value of values) {
      const target = posix.join(posix.dirname(page), value);
      assert.ok(present.has(target), `${SITE}/${page} links to ${value}, which is not a file on the site`);
    }
  }
});

test("the game's pages name no outside URL", () => {
  const outside = /[a-z][a-z0-9+.-]*:\/\/|(?:src|href|data-file)\s*=\s*["']?\/\/|url\(\s*["']?(?:[a-z]+:)?\/\//i;
  const files = ['index.html', ...folders.map((folder) => `${folder}/index.html`), 'play.js', 'play.css'];
  for (const file of files) {
    assert.doesNotMatch(siteText(file), outside, `${SITE}/${file} names an outside URL`);
  }
});

test('the emulator and its licence are on the site, and its page loads nothing from another site', () => {
  siteFile('vc64web/vc64.js');
  siteFile('vc64web/vc64.wasm');
  const licence = siteText('vc64web/LICENSE');
  assert.ok(licence.includes('GNU GENERAL PUBLIC LICENSE'));
  assert.ok(licence.includes('Version 3'));
  const page = siteText('vc64web/index.html');
  assert.equal(page, adaptEmulatorPage(vendorText('vc64web/index.html')));
  assert.ok(!page.includes('cloud.umami.is'), 'the page loads no analytics script');
  assert.ok(!page.includes('vc64web.github.io/legacy'), 'the page has no redirect to the legacy build');
  assert.doesNotMatch(page, /\ssrc=["']?(?:[a-z][a-z0-9+.-]*:|\/\/)/i);
  assert.doesNotMatch(page, /<link\b[^>]*?\shref=["']?(?:[a-z][a-z0-9+.-]*:|\/\/)/i);
  assert.doesNotMatch(page, /location(?:\.href)?\s*=\s*["'\x60](?:[a-z][a-z0-9+.-]*:|\/\/)/i);
});

test('the Open ROMs and their licences are on the site', () => {
  const sizes = { 'kernal_generic.rom': 8192, 'basic_generic.rom': 8192, 'chargen_openroms.rom': 4096 };
  for (const [file, size] of Object.entries(sizes)) {
    const built = siteFile(`open-roms/${file}`);
    assert.ok(built.equals(readFileSync(join(root, 'vendor', 'open-roms', file))), `${file} equals the vendored one`);
    assert.equal(built.length, size, `${file} is ${size} bytes`);
  }
  for (const file of ['LICENSE', 'COPYING', 'COPYING.LESSER']) {
    siteFile(`open-roms/${file}`);
  }
});
