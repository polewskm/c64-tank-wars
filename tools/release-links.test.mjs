// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { pinLinks, pinRelease } from './release-links.mjs';

const web = 'https://github.com/o/r';
const tag = 'v1.2.0';
const pin = (markdown) => pinLinks(markdown, web, tag);

test('a relative link points at its file at the tag', () => {
  assert.equal(pin('[v1](src/v1/README.md)'), '[v1](https://github.com/o/r/blob/v1.2.0/src/v1/README.md)');
});

test('a leading ./ is dropped and a title is kept', () => {
  assert.equal(pin('[x](./tools/x.mjs "t")'), '[x](https://github.com/o/r/blob/v1.2.0/tools/x.mjs "t")');
});

test('a fragment stays on the end of the path', () => {
  assert.equal(pin('[d](docs/d.md#part)'), '[d](https://github.com/o/r/blob/v1.2.0/docs/d.md#part)');
});

test('an image points at the raw file', () => {
  assert.equal(pin('![i](docs/a.png)'), '![i](https://github.com/o/r/raw/v1.2.0/docs/a.png)');
});

test('anchors, absolute links and paths outside the repository stay as they are', () => {
  for (const link of [
    '[a](#x)',
    '[b](https://e.com/p)',
    '[c](/abs)',
    '[h](//host/p)',
    '[m](mailto:a@b.c)',
    '[u](../up.md)',
  ]) {
    assert.equal(pin(link), link);
  }
});

test('a reference definition is pinned, its title kept', () => {
  assert.equal(pin('[ref]: src/v1/README.md "T"'), '[ref]: https://github.com/o/r/blob/v1.2.0/src/v1/README.md "T"');
});

test('a footnote definition stays as it is', () => {
  assert.equal(pin('[^1]: A note about src/v1/README.md\n'), '[^1]: A note about src/v1/README.md\n');
});

test('link text in backticks is pinned', () => {
  assert.equal(pin('[`x.mjs`](tools/x.mjs)'), '[`x.mjs`](https://github.com/o/r/blob/v1.2.0/tools/x.mjs)');
});

test('an angle-bracket destination is pinned inside its brackets', () => {
  assert.equal(pin('[f](<my file.md>)'), '[f](<https://github.com/o/r/blob/v1.2.0/my file.md>)');
});

test('a link inside a code span stays as it is', () => {
  assert.equal(pin('`[no](src/x)`'), '`[no](src/x)`');
});

test('a link inside a fenced code block stays as it is', () => {
  const block = '```markdown\n[no](a.md)\n```\n[yes](a.md)\n';
  assert.equal(pin(block), '```markdown\n[no](a.md)\n```\n[yes](https://github.com/o/r/blob/v1.2.0/a.md)\n');
});

test('CRLF line endings are kept', () => {
  assert.equal(pin('[a](a.md)\r\n[b](b.md)\r\n'), `[a](${web}/blob/${tag}/a.md)\r\n[b](${web}/blob/${tag}/b.md)\r\n`);
});

test('pinning twice changes nothing more', () => {
  const sample = [
    '### Added',
    '',
    '- [v1](src/v1/README.md), [x](./tools/x.mjs "t"), [d](docs/d.md#part), ![i](docs/a.png)',
    '- [a](#x), [b](https://e.com/p), [c](/abs), [m](mailto:a@b.c), [u](../up.md), `[no](src/x)`',
    '- [`x.mjs`](tools/x.mjs), [f](<my file.md>)',
    '```',
    '[no](a.md)',
    '```',
    '[ref]: src/v1/README.md "T"',
    '',
  ].join('\n');
  const once = pin(sample);
  assert.notEqual(once, sample);
  assert.equal(pin(once), once);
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

test('pinRelease edits notes that have a relative link', () => {
  const body = '- [v1](src/v1/README.md) – the duel\n';
  const { gh, calls, edited } = fakeGh(body);
  assert.equal(pinRelease('o/r', 'v1.2.0', gh), true);
  assert.deepEqual(calls.map((args) => args[1]), ['view', 'edit']);
  assert.deepEqual(edited, [pinLinks(body, web, tag)]);
});

test('pinRelease leaves pinned notes alone', () => {
  const { gh, calls } = fakeGh(`- [v1](${web}/blob/${tag}/src/v1/README.md)\n`);
  assert.equal(pinRelease('o/r', 'v1.2.0', gh), false);
  assert.deepEqual(calls.map((args) => args[1]), ['view']);
});

test('pinRelease refuses a bad repository or tag before calling gh', () => {
  const { gh, calls } = fakeGh('');
  assert.throws(() => pinRelease('o/r;x', 'v1.0.0', gh), /isn't a repository/);
  assert.throws(() => pinRelease('o/r', 'v1', gh), /isn't a version tag/);
  assert.deepEqual(calls, []);
});
