// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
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

function fake(origin, parent, opener = null) {
  const w = {
    opener,
    stopped: false,
    replaced: null,
    stop() { this.stopped = true; },
    location: {
      get origin() {
        if (origin === 'https://site.example') return origin;
        throw new Error('SecurityError');
      },
      replace(url) { w.replaced = url; },
    },
  };
  w.parent = parent ?? w;
  return w;
}

test('the frame guard blanks the page unless every ancestor and the opener are on the site', () => {
  const site = 'https://site.example';
  const other = 'https://other.example';
  const run = (w) => {
    runInNewContext(FRAME_GUARD, { window: w });
    return w;
  };
  for (const w of [
    fake(site, fake(other)),
    fake(site, fake(site, fake(other))),
    fake(site, undefined, fake(other)),
  ]) {
    run(w);
    assert.equal(w.replaced, 'about:blank');
    assert.ok(w.stopped);
  }
  for (const w of [
    fake(site),
    fake(site, fake(site)),
    fake(site, undefined, fake(site)),
  ]) {
    run(w);
    assert.equal(w.replaced, null);
    assert.ok(!w.stopped);
  }
});

test('adaptEmulatorPage throws when a change finds nothing', () => {
  assert.throws(() => adaptEmulatorPage('<!doctypehtml><p>'), /EMULATOR_PAGE_CHANGES/);
});

test('adaptEmulatorPage throws when a change finds its text twice', () => {
  assert.throws(() => adaptEmulatorPage(`${vendored}<!doctypehtml>`), /EMULATOR_PAGE_CHANGES/);
});

test('renderPage points the page at the shared assets, fills the placeholders and lists the programs in order', () => {
  const template = '<script src="./assets/a.js"></script>{{version}}|{{shared}}|{{programs}}';
  const page = renderPage(template,
    { version: 'v1', shared: '../', programs: 'v1/', files: ['tankwars.d64', 'tankwars.prg'] });
  assert.equal(page, '<script src="../assets/a.js"></script>v1|../|v1/tankwars.prg v1/tankwars.d64');
  const rootPage = renderPage(template, { version: 'v1', shared: '', programs: 'v1/', files: ['tankwars.prg'] });
  assert.ok(rootPage.startsWith('<script src="assets/a.js">'));
});

test('renderPage throws on a placeholder it does not fill, or a template that loads nothing from ./assets/', () => {
  assert.throws(() => renderPage('"./assets/{{other}}',
    { version: 'v1', shared: '../', programs: 'v1/', files: [] }), /placeholder/);
  assert.throws(() => renderPage('{{version}}',
    { version: 'v1', shared: '../', programs: 'v1/', files: [] }), /assets/);
});
