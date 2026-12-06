// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the local preview server, tools/serve.mjs.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { contentType, createSiteServer } from './serve.mjs';

const root = join(import.meta.dirname, '..');

async function withServer(run, folder = 'web') {
  const server = createSiteServer(join(root, folder));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('contentType gives the type of each extension', () => {
  assert.equal(contentType('x.wasm'), 'application/wasm');
  assert.equal(contentType('x.js'), 'text/javascript');
  assert.equal(contentType('x.html'), 'text/html; charset=utf-8');
  assert.equal(contentType('x.prg'), 'application/octet-stream');
});

test('GET / serves the template as HTML, uncached', async () => {
  await withServer(async (url) => {
    const response = await fetch(`${url}/`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(await response.text(), readFileSync(join(root, 'web/index.html'), 'utf8'));
  });
});

test('GET /serve.mjs is JavaScript', async () => {
  await withServer(async (url) => {
    const response = await fetch(`${url}/serve.mjs`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/javascript');
  }, 'tools');
});

test('a path outside the folder and a missing path are 404', async () => {
  await withServer(async (url) => {
    assert.equal((await fetch(`${url}/..%2fREADME.md`)).status, 404);
    assert.equal((await fetch(`${url}/missing`)).status, 404);
  });
});
