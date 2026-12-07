// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks the files ./build/build.ps1 wrote to artifacts/site/, the web version of each version folder under src/.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { test } from 'node:test';
import { listIterations } from './iterations.mjs';
import {
  BRAND_NOTICES, PAGE_BUILD, PROGRAM_FILES, ROM_FILES, ROM_NOTICES, ROMS_FOLDER, SITE, adaptEmulatorPage, renderPage,
} from './site-build.mjs';
import { DOWNLOADS, listFiles } from './vendor.mjs';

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
const template = () => readFileSync(join(root, PAGE_BUILD, 'index.html'), 'utf8');
const programsOf = (folder) => PROGRAM_FILES.filter((file) => existsSync(join(root, 'artifacts', folder, file)));
// The bundle names these addresses only in XML namespaces and in error messages that point at documentation, and
// never loads them.
const NOT_LOADED = ['http://www.w3.org/', 'https://react.dev/', 'https://mui.com/'];

test('the site holds exactly the files the build puts there', () => {
  const expected = ['index.html', 'LICENSE.txt', 'imagery/README.md', ...BRAND_NOTICES.map((file) => `brand/${file}`)];
  for (const file of listFiles(join(root, PAGE_BUILD, 'assets'))) expected.push(`assets/${file}`);
  for (const folder of folders) {
    expected.push(`${folder}/index.html`, ...programsOf(folder).map((file) => `${folder}/${file}`));
  }
  for (const file of listFiles(join(root, 'vendor', 'vc64web'))) expected.push(`vc64web/${file}`);
  for (const file of listFiles(join(root, 'vendor', 'open-roms'))) expected.push(`open-roms/${file}`);
  for (const file of listFiles(join(root, 'vendor', ROMS_FOLDER))) expected.push(`${ROMS_FOLDER}/${file}`);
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
    const values = [...html.matchAll(/\b(?:src|href)="([^"]*)"/g)].map((match) => match[1]);
    const programs = html.match(/\bdata-programs="([^"]*)"/)?.[1] ?? '';
    values.push(...programs.split(' ').filter((path) => path !== ''));
    assert.ok(values.length > 0, `${page} has links`);
    for (const value of values) {
      const target = posix.join(posix.dirname(page), value);
      assert.ok(present.has(target), `${SITE}/${page} links to ${value}, which is not a file on the site`);
    }
  }
});

test("the game's pages name no outside URL, and its bundle loads none", () => {
  const outside = /[a-z][a-z0-9+.-]*:\/\/|(?:src|href|data-programs)\s*=\s*["']?\/\/|url\(\s*["']?(?:[a-z]+:)?\/\//i;
  for (const file of ['index.html', ...folders.map((folder) => `${folder}/index.html`)]) {
    assert.doesNotMatch(siteText(file), outside, `${SITE}/${file} names an outside URL`);
  }
  const bundle = listFiles(join(site, 'assets')).filter((file) => /\.(?:js|css|svg)$/.test(file));
  assert.ok(bundle.some((file) => file.endsWith('.js')), `${SITE}/assets holds the page's script`);
  for (const file of bundle) {
    const text = siteText(`assets/${file}`);
    for (const [url] of text.matchAll(/[a-z][a-z0-9+.-]*:\/\/[^\s"'`)\\]*/gi)) {
      assert.ok(NOT_LOADED.some((prefix) => url.startsWith(prefix)), `${SITE}/assets/${file} names ${url}`);
    }
    assert.doesNotMatch(text, /(?:src|href)\s*=\s*["']?\/\/|url\(\s*["']?(?:[a-z]+:)?\/\//i, `${SITE}/assets/${file}`);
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

test('the Tank Wars ROMs, their licence and their notices are on the site', () => {
  const sizes = { 'kernal.rom': 8192, 'basic.rom': 8192, 'chargen.rom': 4096, 'dos1541.rom': 16384 };
  assert.deepEqual(Object.keys(sizes), ROM_FILES);
  for (const [file, size] of Object.entries(sizes)) {
    const served = siteFile(`${ROMS_FOLDER}/${file}`);
    assert.ok(served.equals(readFileSync(join(root, 'vendor', ROMS_FOLDER, file))), `${file} equals the vendored one`);
    assert.equal(served.length, size, `${file} is ${size} bytes`);
  }
  assert.deepEqual(ROM_NOTICES, ['LICENSE.txt', 'roms/NOTICE.md']);
  for (const file of ROM_NOTICES) {
    const vendored = readFileSync(join(root, 'vendor', ROMS_FOLDER, ...file.split('/')));
    assert.ok(siteFile(`${ROMS_FOLDER}/${file}`).equals(vendored), `${file} equals the vendored one`);
  }
  assert.ok(siteText(`${ROMS_FOLDER}/LICENSE.txt`).includes('Copyright (c) NCode Group'));
  assert.ok(siteText(`${ROMS_FOLDER}/roms/NOTICE.md`).includes('(../LICENSE.txt)'), 'the notices link the licence');
});

test("NCode Brand's notices and the photos' credits are on the site", () => {
  for (const file of BRAND_NOTICES) {
    const vendored = readFileSync(join(root, 'vendor', 'brand', ...file.split('/')));
    assert.ok(siteFile(`brand/${file}`).equals(vendored), `brand/${file} equals vendor/brand/${file}`);
  }
  assert.equal(siteText('imagery/README.md'), vendorText('imagery/README.md'));
});

test("every built-in ROM profile's ROMs are vendored with their licence, and no other ROM is on the site", () => {
  const { profiles } = JSON.parse(readFileSync(join(root, 'web', 'src', 'rom-profiles.json'), 'utf8'));
  const named = new Set();
  for (const profile of profiles) {
    for (const path of Object.values(profile.roms)) {
      named.add(path);
      const folder = path.slice(0, path.indexOf('/'));
      const name = path.slice(folder.length + 1);
      // A folder of pinned downloads has no vendored.json: DOWNLOADS in tools/vendor.mjs lists its files.
      const pinned = DOWNLOADS.filter((download) => download.folder === `vendor/${folder}`).map(({ name: n }) => n);
      let licence = 'LICENSE';
      if (pinned.length > 0) {
        licence = 'LICENSE.txt';
        assert.ok(pinned.includes(name), `${path} is a pinned download of vendor/${folder}`);
        assert.ok(pinned.includes(licence), `vendor/${folder} pins a ${licence}`);
      } else {
        const { files } = JSON.parse(vendorText(`${folder}/vendored.json`));
        assert.ok(name in files, `${path} is in vendor/${folder}/vendored.json`);
        assert.ok(licence in files, `vendor/${folder}/vendored.json lists a LICENSE`);
      }
      const vendored = readFileSync(join(root, 'vendor', ...path.split('/')));
      assert.ok(siteFile(path).equals(vendored), `${path} equals the vendored one`);
      siteFile(`${folder}/${licence}`);
      siteFile(`${folder}/README.md`);
    }
  }
  const roms = listFiles(site).filter((file) => /\.(?:rom|bin)$/i.test(file));
  assert.deepEqual(roms, [...named].sort());
});
