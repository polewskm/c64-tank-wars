// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pinLinks } from './release-links.mjs';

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
  for (const link of ['[a](#x)', '[b](https://e.com/p)', '[c](/abs)', '[h](//host/p)', '[m](mailto:a@b.c)', '[u](../up.md)']) {
    assert.equal(pin(link), link);
  }
});

test('a reference definition is pinned, its title kept', () => {
  assert.equal(pin('[ref]: src/v1/README.md "T"'), '[ref]: https://github.com/o/r/blob/v1.2.0/src/v1/README.md "T"');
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
