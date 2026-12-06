// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks .github/workflows/vendor-updates.yml, read as text: when it runs, what its job may do, and how it pins actions.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const text = readFileSync(join(import.meta.dirname, '..', '.github', 'workflows', 'vendor-updates.yml'), 'utf8');
const lines = text.split(/\r?\n/);

// Splits the lines under `jobs:` into one list of lines per job id.
const jobBlocks = (allLines) => {
  const blocks = {};
  const start = allLines.indexOf('jobs:');
  assert.notEqual(start, -1, 'vendor-updates.yml has no jobs: line');
  let current = null;
  for (const line of allLines.slice(start + 1)) {
    if (/^\S/.test(line)) break;
    const id = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (id) {
      current = [];
      blocks[id[1]] = current;
    }
    if (current) current.push(line);
  }
  return blocks;
};

// Returns the scopes of the permissions: block at the given indent, or null when there is none.
const permissionsOf = (blockLines, indent) => {
  const at = blockLines.indexOf(`${' '.repeat(indent)}permissions:`);
  if (at === -1) return null;
  const scope = new RegExp(`^ {${indent + 2}}([a-z-]+): (read|write|none)\\s*$`);
  const permissions = {};
  for (const line of blockLines.slice(at + 1)) {
    const match = scope.exec(line);
    if (!match) break;
    permissions[match[1]] = match[2];
  }
  return permissions;
};

test('it runs every Monday and by hand, one run at a time', () => {
  assert.ok(text.includes("cron: '30 7 * * 1'"));
  assert.ok(text.includes('workflow_dispatch:'));
  assert.ok(text.includes('cancel-in-progress: false'));
  assert.doesNotMatch(text, /^ {2}(push|pull_request\w*):/m);
});

test('only the notice job may write, and only to issues', () => {
  const jobs = jobBlocks(lines);
  assert.deepEqual(permissionsOf(lines, 0), { contents: 'read' });
  assert.deepEqual(Object.keys(jobs), ['notice']);
  assert.deepEqual(permissionsOf(jobs.notice, 4), { contents: 'read', issues: 'write' });
});

test('the job has a timeout and checks out without credentials', () => {
  assert.ok(text.includes('timeout-minutes: 10'));
  assert.ok(text.includes('persist-credentials: false'));
});

test('every action is pinned by commit with its version', () => {
  const uses = lines.map((line) => /^\s*(?:- )?uses: (.*)$/.exec(line)).filter(Boolean);
  for (const [line, action] of uses) {
    assert.match(action, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `not pinned: ${line.trim()}`);
  }
  assert.ok(uses.some(([, action]) => action.startsWith('actions/checkout@')));
  assert.ok(uses.some(([, action]) => action.startsWith('actions/setup-node@')));
});

test('it runs node tools/vendor-updates.mjs issue with the workflow token', () => {
  assert.ok(text.includes('run: node tools/vendor-updates.mjs issue'));
  assert.ok(text.includes('GH_TOKEN: ${{ github.token }}'));
  assert.doesNotMatch(text, /github\.event/);
});
