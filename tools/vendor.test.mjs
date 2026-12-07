// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  DOWNLOADS, ROMS_RELEASE, SOURCES, checkVendored, downloadFolders, gitBlobSha, sha256, vendoredFile,
} from './vendor.mjs';

const root = join(import.meta.dirname, '..');

test('gitBlobSha hashes as git hash-object does', () => {
  assert.equal(gitBlobSha(new TextEncoder().encode('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a');
});

test('vendoredFile keeps a downloaded path inside its folder', () => {
  const expected = join(root, 'vendor', 'vc64web', 'js', 'vc64_ui.js');
  assert.equal(vendoredFile(root, 'vendor/vc64web', 'js/vc64_ui.js'), expected);
  for (const name of ['', '../x', 'js/../../x', '/etc/passwd', 'js//x', './x', 'js\\x', 'C:/x']) {
    assert.throws(() => vendoredFile(root, 'vendor/vc64web', name), /refusing/, `"${name}" is refused`);
  }
});

test('every vendored file matches its pinned commit, and nothing else is in vendor/', () => {
  assert.deepEqual(checkVendored(root), []);
});

test("each vendored folder's README.md names the commit of each of its sources", () => {
  for (const source of SOURCES) {
    const readme = readFileSync(join(root, source.folder, 'README.md'), 'utf8');
    assert.ok(readme.includes(source.commit), `${source.folder}/README.md names ${source.commit}`);
  }
});

test("each download's README.md names its source and its SHA-256", () => {
  for (const download of DOWNLOADS) {
    const readme = readFileSync(join(root, download.folder, 'README.md'), 'utf8');
    assert.ok(readme.includes(download.url), `${download.folder}/README.md names ${download.url}`);
    assert.ok(readme.includes(download.sha256), `${download.folder}/README.md names ${download.sha256}`);
  }
  assert.equal(sha256(new TextEncoder().encode('hello\n')),
    '5891b5b522d5df086d0ff0b110fbd9d21bb4fc7163af34d08286a2e846f6be03');
});

test('the Tank Wars ROMs, their licence and their notices come from the one c64-roms release ROMS_RELEASE names', () => {
  const roms = DOWNLOADS.filter((download) => download.folder === 'vendor/tank-wars-roms');
  assert.deepEqual(roms.map(({ name }) => name),
    ['kernal.rom', 'basic.rom', 'chargen.rom', 'dos1541.rom', 'LICENSE.txt', 'roms/NOTICE.md']);
  assert.equal(ROMS_RELEASE.repository, 'NCodeGroup/c64-roms');
  assert.match(ROMS_RELEASE.tag, /^v\d+\.\d+\.\d+$/);
  const base = `https://github.com/${ROMS_RELEASE.repository}/releases/download/${ROMS_RELEASE.tag}/`;
  for (const { name, url } of roms) {
    assert.equal(url, base + name.slice(name.lastIndexOf('/') + 1), `${name} comes from ${ROMS_RELEASE.tag}`);
  }
  const readme = readFileSync(join(root, 'vendor', 'tank-wars-roms', 'README.md'), 'utf8');
  assert.ok(readme.includes(`/releases/tag/${ROMS_RELEASE.tag}`), 'README.md names the release');
  assert.ok(downloadFolders().includes('vendor/tank-wars-roms'), 'node tools/vendor.mjs fetch takes the folder');
});

test("NCode Brand's files match the release its lock pins", () => {
  const result = spawnSync(process.execPath,
    ['vendor/brand/vendoring/vendor-brand.mjs', '--check', '--lock', 'vendor/brand/brand.lock.json'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});
