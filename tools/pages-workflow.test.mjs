// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks .github/workflows/pages.yml, read as text: what it follows, what each job may do, and how it pins actions.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const text = readFileSync(join(import.meta.dirname, '..', '.github', 'workflows', 'pages.yml'), 'utf8');
const lines = text.split(/\r?\n/);

// Splits the lines under `jobs:` into one list of lines per job id.
const jobBlocks = (allLines) => {
  const blocks = {};
  const start = allLines.indexOf('jobs:');
  assert.notEqual(start, -1, 'pages.yml has no jobs: line');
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

test('it follows Tag and publish release, reads its Tag and publish job, and runs by hand', () => {
  assert.ok(text.includes('workflows: [Tag and publish release]'));
  assert.ok(text.includes('select(.name == "Tag and publish")'));
  assert.ok(text.includes('workflow_dispatch:'));
  assert.ok(text.includes('cancel-in-progress: false'));
});

test('only the deploy job may deploy to Pages, and only the notes job may write', () => {
  const jobs = jobBlocks(lines);
  assert.deepEqual(permissionsOf(lines, 0), { contents: 'read' });
  assert.deepEqual(Object.keys(jobs), ['find', 'build', 'deploy', 'notes']);
  assert.deepEqual(permissionsOf(jobs.deploy, 4), { pages: 'write', 'id-token': 'write' });
  assert.deepEqual(permissionsOf(jobs.notes, 4), { contents: 'write' });
  assert.equal(permissionsOf(jobs.find, 4), null);
  assert.equal(permissionsOf(jobs.build, 4), null);
});

test('every job has a timeout', () => {
  for (const [id, blockLines] of Object.entries(jobBlocks(lines))) {
    assert.ok(
      blockLines.some((line) => /^ {4}timeout-minutes: \d+\s*$/.test(line)),
      `the ${id} job has no timeout-minutes`,
    );
  }
});

test('every action is pinned by commit with its version', () => {
  const uses = lines.map((line) => /^\s*(?:- )?uses: (.*)$/.exec(line)).filter(Boolean);
  for (const [line, action] of uses) {
    assert.match(action, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `not pinned: ${line.trim()}`);
  }
  assert.ok(uses.some(([, action]) => action.startsWith('actions/upload-pages-artifact@')));
  assert.ok(uses.some(([, action]) => action.startsWith('actions/deploy-pages@')));
});

test('it deploys artifacts/site and names no address or CNAME', () => {
  // The header comment says why the deployment carries no CNAME file, so only the code is checked for the word.
  const code = lines.filter((line) => !line.trim().startsWith('#')).join('\n');
  assert.ok(text.includes('path: artifacts/site'));
  assert.doesNotMatch(text, /:\/\//);
  assert.doesNotMatch(text, /\t/);
  assert.doesNotMatch(code, /\bCNAME\b/);
});

test('no workflow writes a colon right after a PowerShell environment variable', () => {
  const folder = join(import.meta.dirname, '..', '.github', 'workflows');
  const names = readdirSync(folder).filter((name) => name.endsWith('.yml') || name.endsWith('.yaml'));
  assert.ok(names.length > 0, 'no workflow files found');
  for (const name of names) {
    const workflow = readFileSync(join(folder, name), 'utf8');
    assert.doesNotMatch(
      workflow,
      /\$env:\w+:/,
      `${name} writes $env:NAME: , which PowerShell reads as one variable name: write \${env:NAME}:`,
    );
  }
});
