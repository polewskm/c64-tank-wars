// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { adaptEmulatorPage, FRAME_GUARD, renderPage } from './site-build.mjs';

const root = join(import.meta.dirname, '..');
const vendored = readFileSync(join(root, 'vendor', 'vc64web', 'index.html'), 'utf8');

test('the emulator page is guarded and loads nothing from another site', () => {
  const html = adaptEmulatorPage(vendored);
  assert.ok(html.startsWith('<!doctypehtml><!-- Changed on'));
  assert.ok(html.includes(FRAME_GUARD));
  assert.ok(!html.includes('cloud.umami.is'));
  assert.ok(!html.includes('vc64web.github.io/legacy'));
});

test('adaptEmulatorPage throws when a change finds nothing', () => {
  assert.throws(() => adaptEmulatorPage('<!doctypehtml><p>'), /EMULATOR_PAGE_CHANGES/);
});

test('adaptEmulatorPage throws when a change finds its text twice', () => {
  assert.throws(() => adaptEmulatorPage(`${vendored}<!doctypehtml>`), /EMULATOR_PAGE_CHANGES/);
});

test('renderPage fills the placeholders and lists the programs in order', () => {
  const page = renderPage('{{version}}|{{shared}}|{{programs}}',
    { version: 'v1', shared: '../', programs: 'v1/', files: ['tankwars.d64', 'tankwars.prg'] });
  assert.ok(page.startsWith('v1|../|'));
  assert.ok(page.indexOf('data-file="v1/tankwars.prg"') > 0);
  assert.ok(page.indexOf('data-file="v1/tankwars.prg"') < page.indexOf('data-file="v1/tankwars.d64"'));
  assert.ok(!page.includes('tankwars-basic.prg'));
});

test('renderPage throws on a placeholder it does not fill', () => {
  assert.throws(() => renderPage('{{other}}',
    { version: 'v1', shared: '../', programs: 'v1/', files: [] }), /placeholder/);
});
