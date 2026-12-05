// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { folderFor, sortFolders } from './iterations.mjs';

const names = (folders) => folders.map((f) => f.name);

test('folders sort by version, not by name', () => {
  assert.deepEqual(names(sortFolders(['v10', 'v2', 'v1.4', 'v1'])), ['v1', 'v1.4', 'v2', 'v10']);
});

test('a release belongs to its major folder', () => {
  const folders = sortFolders(['v1', 'v2']);
  assert.equal(folderFor('1.0.0', folders).name, 'v1');
  assert.equal(folderFor('v1.3.2', folders).name, 'v1');
  assert.equal(folderFor('2.0.1', folders).name, 'v2');
});

test('a minor folder takes over from its minor version', () => {
  const folders = sortFolders(['v1', 'v1.4', 'v2']);
  assert.equal(folderFor('1.3.9', folders).name, 'v1');
  assert.equal(folderFor('1.4.0', folders).name, 'v1.4');
  assert.equal(folderFor('1.7.1', folders).name, 'v1.4');
});

test('a version with no folder is an error', () => {
  assert.throws(() => folderFor('3.0.0', sortFolders(['v1', 'v2'])), /add iterations\/v3/);
  assert.throws(() => folderFor('1.0', sortFolders(['v1'])), /isn't a version/);
});

test('names other than vN and vN.M are refused', () => {
  for (const bad of ['v1.0.1', 'v01', '1', 'v1-terrain', 'draft']) {
    assert.throws(() => sortFolders([bad]), /isn't a version folder/, bad);
  }
});

test('two folders for one version, or a minor folder without its major, are refused', () => {
  assert.throws(() => sortFolders(['v1', 'v1.0']), /same version/);
  assert.throws(() => sortFolders(['v1.4']), /no iterations\/v1 before it/);
});
