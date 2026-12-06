// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { SOURCES, checkVendored, gitBlobSha, vendoredFile } from './vendor.mjs';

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
