// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { sortFolders } from './iterations.mjs';
import { addWebLink, folderUrl, linkRelease } from './release-web-link.mjs';

const site = 'https://c64.example/';
const url = 'https://c64.example/v1/';
const folders = sortFolders(['v1', 'v1.4']);

test('folderUrl adds a slash only when the site lacks one', () => {
  assert.equal(folderUrl('https://c64.example/', 'v1'), 'https://c64.example/v1/');
  assert.equal(folderUrl('https://c64.example', 'v1.4'), 'https://c64.example/v1.4/');
  assert.equal(folderUrl('https://o.example/r/', 'v1'), 'https://o.example/r/v1/');
});

test('folderUrl refuses an address that is not https', () => {
  for (const bad of ['http://c64.example/', '', 'https://c64.example/a b']) {
    assert.throws(() => folderUrl(bad, 'v1'), /isn't an https:\/\/ address/);
  }
});

test('addWebLink puts the link line at the top of the notes', () => {
  assert.equal(addWebLink('### Added\n\n- x\n', url), `Play it in a browser: <${url}>\n\n### Added\n\n- x\n`);
});

test('addWebLink gives just the line for empty notes', () => {
  assert.equal(addWebLink('', url), `Play it in a browser: <${url}>\n`);
});

test('addWebLink replaces a line that links another address', () => {
  assert.equal(
    addWebLink('Play it in a browser: <https://old.example/v1/>\n\n- x\n', url),
    `Play it in a browser: <${url}>\n\n- x\n`,
  );
});

test('adding the link twice changes nothing more', () => {
  const once = addWebLink('### Added\n\n- x\n', url);
  assert.equal(addWebLink(once, url), once);
});

// A fake gh that answers release view with the body and records what release edit writes.
function fakeGh(body) {
  const calls = [];
  const edited = [];
  const gh = (args) => {
    calls.push(args);
    if (args[1] === 'view') {
      return JSON.stringify({ body });
    }
    edited.push(readFileSync(args[args.indexOf('--notes-file') + 1], 'utf8'));
    return '';
  };
  return { gh, calls, edited };
}

test('linkRelease edits notes that lack the link', () => {
  const body = '### Added\n\n- x\n';
  const { gh, calls, edited } = fakeGh(body);
  assert.deepEqual(linkRelease('o/r', 'v1.2.0', site, gh, folders), { url, edited: true });
  assert.deepEqual(calls.map((args) => args[1]), ['view', 'edit']);
  assert.deepEqual(edited, [addWebLink(body, url)]);
});

test('linkRelease links the newest folder that holds the release', () => {
  const { gh } = fakeGh('- x\n');
  assert.deepEqual(linkRelease('o/r', 'v1.4.2', site, gh, folders), {
    url: 'https://c64.example/v1.4/',
    edited: true,
  });
});

test('linkRelease leaves notes that already link the page alone', () => {
  const { gh, calls } = fakeGh(`Play it in a browser: <${url}>\n\n- x\n`);
  assert.deepEqual(linkRelease('o/r', 'v1.2.0', site, gh, folders), { url, edited: false });
  assert.deepEqual(calls.map((args) => args[1]), ['view']);
});

test('linkRelease refuses a bad repository, tag or site before calling gh', () => {
  const { gh, calls } = fakeGh('');
  assert.throws(() => linkRelease('o/r;x', 'v1.2.0', site, gh, folders), /isn't a repository/);
  assert.throws(() => linkRelease('o/r', 'v1', site, gh, folders), /isn't a version tag/);
  assert.throws(() => linkRelease('o/r', 'v1.2.0', 'http://c64.example/', gh, folders), /isn't an https:\/\/ address/);
  assert.deepEqual(calls, []);
});
