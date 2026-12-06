// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOURCES } from './vendor.mjs';
import { WATCHED, movedUpstreams, pinnedCommits, readyOn } from './vendor-updates.mjs';

const pins = [
  { folder: 'vendor/a', repository: 'o/a', commit: 'a1' },
  { folder: 'vendor/b', repository: 'o/b', commit: 'b1' },
];

test('pinnedCommits reads the commits tools/vendor.mjs pins for the emulator and the ROMs', () => {
  const expected = WATCHED.map((repository) => {
    const { folder, commit } = SOURCES.find((source) => source.repository === repository);
    return { folder, repository, commit };
  });
  assert.equal(expected.length, 2);
  assert.deepEqual(pinnedCommits(), expected);
});

test('pinnedCommits refuses a repository tools/vendor.mjs does not pin', () => {
  assert.throws(() => pinnedCommits(SOURCES, ['o/r']), /pins no o\/r/);
});

test('movedUpstreams lists only the upstreams whose newest commit differs from the pin', () => {
  const newest = new Map([
    ['o/a', { sha: 'a1', date: '2026-01-01T00:00:00Z' }],
    ['o/b', { sha: 'b2', date: '2026-02-03T04:05:06Z' }],
  ]);
  assert.deepEqual(movedUpstreams(pins, newest), [
    { folder: 'vendor/b', repository: 'o/b', pinned: 'b1', newest: 'b2', date: '2026-02-03T04:05:06Z' },
  ]);
  assert.deepEqual(movedUpstreams(pins, new Map([
    ['o/a', { sha: 'a1', date: '2026-01-01T00:00:00Z' }],
    ['o/b', { sha: 'b1', date: '2026-01-01T00:00:00Z' }],
  ])), []);
});

test('movedUpstreams refuses a pin with no newest commit', () => {
  const newest = new Map([['o/a', { sha: 'a1', date: '2026-01-01T00:00:00Z' }]]);
  assert.throws(() => movedUpstreams(pins, newest), /no newest commit for o\/b/);
});

test('readyOn is the day three days after the commit, in UTC', () => {
  assert.equal(readyOn('2026-12-01T23:30:00Z'), '2026-12-04');
});
