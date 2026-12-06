// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Checks .github/workflows/ci.yml, read as text: the artifacts its build-and-test job uploads, and how it pins actions.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const text = readFileSync(join(import.meta.dirname, '..', '.github', 'workflows', 'ci.yml'), 'utf8');
const lines = text.split(/\r?\n/);

// Splits the build-and-test job's steps into one list of lines each, without comments and blank lines.
const buildSteps = () => {
  const start = lines.indexOf('  build-and-test:');
  assert.notEqual(start, -1, 'ci.yml has no build-and-test job');
  const steps = [];
  for (const line of lines.slice(start + 1)) {
    if (/^ {0,2}\S/.test(line)) break;
    if (/^ {6}- /.test(line)) steps.push([]);
    if (steps.length > 0 && line.trim() !== '' && !line.trim().startsWith('#')) steps[steps.length - 1].push(line);
  }
  return steps;
};

// Returns the trimmed lines of the build-and-test step with the given name.
const stepNamed = (name) => {
  const step = buildSteps().find((candidate) => candidate[0] === `      - name: ${name}`);
  assert.ok(step, `ci.yml's build-and-test job has no "${name}" step`);
  return step.map((line) => line.trim());
};

// Returns the text after `key: ` on the step's line that starts with it, or undefined.
const valueOf = (step, key) => {
  const line = step.find((candidate) => candidate.startsWith(`${key}: `));
  return line === undefined ? undefined : line.slice(`${key}: `.length);
};

test('it uploads every version folder\'s programs and disk as the c64-tank-wars artifact', () => {
  const step = stepNamed('Upload the programs');
  assert.ok(valueOf(step, 'uses')?.startsWith('actions/upload-artifact@'));
  assert.equal(valueOf(step, 'name'), 'c64-tank-wars');
  assert.ok(step.includes('artifacts/*/*.prg'));
  assert.ok(step.includes('artifacts/*/*.d64'));
});

test('it uploads the web version, artifacts/site/, as the c64-tank-wars-site artifact', () => {
  const programs = stepNamed('Upload the programs');
  const site = stepNamed('Upload the web version');
  assert.equal(valueOf(site, 'name'), 'c64-tank-wars-site');
  assert.equal(valueOf(site, 'path'), 'artifacts/site/');
  assert.equal(valueOf(site, 'uses'), valueOf(programs, 'uses'));
  assert.equal(valueOf(site, 'retention-days'), valueOf(programs, 'retention-days'));
  assert.equal(valueOf(site, 'if-no-files-found'), valueOf(programs, 'if-no-files-found'));
});

test('both uploads run after the build and its tests', () => {
  const steps = buildSteps();
  const testing = steps.findIndex((step) => step[0] === '      - name: Test');
  const programs = steps.findIndex((step) => step[0] === '      - name: Upload the programs');
  const site = steps.findIndex((step) => step[0] === '      - name: Upload the web version');
  assert.notEqual(testing, -1, 'no Test step');
  assert.notEqual(programs, -1, 'no Upload the programs step');
  assert.notEqual(site, -1, 'no Upload the web version step');
  assert.ok(testing < programs);
  assert.ok(programs < site);
});

test('every action is pinned by commit with its version', () => {
  const uses = lines.map((line) => /^\s*(?:- )?uses: (.*)$/.exec(line)).filter(Boolean);
  for (const [line, action] of uses) {
    assert.match(action, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `not pinned: ${line.trim()}`);
  }
});
