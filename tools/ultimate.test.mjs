// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the C64 Ultimate sender, tools/ultimate.mjs, against a fake of its REST API on 127.0.0.1.

import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { writeD64 } from './d64-write.mjs';
import { buildKind, firstProgram, sendBuild, ultimateUrl } from './ultimate.mjs';

const PRG = Uint8Array.of(1, 8, 0, 0, 0);

// Runs against a fake Ultimate on 127.0.0.1: answers maps 'METHOD url' to [status, json], and every request lands in
// requests as { method, url, headers, body }.
async function withUltimate(answers, run) {
  const requests = [];
  const server = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      const [status, json] = answers[`${req.method} ${req.url}`] ?? [200, { errors: [] }];
      res.writeHead(status, { 'content-type': 'application/json', connection: 'close' });
      res.end(JSON.stringify(json));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`, requests);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("ultimateUrl turns a host into the Ultimate's http address", () => {
  assert.equal(ultimateUrl('192.168.1.64'), 'http://192.168.1.64');
  assert.equal(ultimateUrl(' ultimate.local:8080 '), 'http://ultimate.local:8080');
  assert.equal(ultimateUrl('http://192.168.1.64/'), 'http://192.168.1.64');
  assert.equal(ultimateUrl('HTTP://Ultimate.Local'), 'http://ultimate.local');
  assert.equal(ultimateUrl('[::1]:8064'), 'http://[::1]:8064');
});

test("ultimateUrl refuses a host it can't send to, without repeating it", () => {
  assert.throws(() => ultimateUrl(undefined), /C64_ULTIMATE_HOST/);
  assert.throws(() => ultimateUrl('  '), /C64_ULTIMATE_HOST/);
  assert.throws(() => ultimateUrl('bad host name'), /isn't an address/);
  assert.throws(() => ultimateUrl('https://192.168.1.64'), /plain http/);
  assert.throws(() => ultimateUrl('192.168.1.64/v1'), /path/);
  assert.throws(() => ultimateUrl('http://admin:hunter2@192.168.1.64'), (error) => {
    assert.match(error.message, /C64_ULTIMATE_PASSWORD/);
    assert.ok(!error.message.includes('hunter2'));
    return true;
  });
});

test('buildKind tells a .prg from a .d64 and refuses anything else', () => {
  assert.equal(buildKind('artifacts/v1/tankwars.prg'), 'prg');
  assert.equal(buildKind('TANKWARS.D64'), 'd64');
  assert.throws(() => buildKind('game.crt'), /isn't a \.prg or a \.d64/);
  assert.throws(() => buildKind('README'), /isn't a \.prg or a \.d64/);
});

test("firstProgram finds the disk's first program", () => {
  const image = writeD64({
    name: 'TANK WARS V1',
    id: 'TW',
    files: [
      { name: 'MENU', data: Uint8Array.of(1, 8, 1, 2) },
      { name: 'TANK WARS', data: Uint8Array.of(0, 16, 3) },
    ],
  });
  const program = firstProgram(image);
  assert.equal(program.name, 'MENU');
  assert.deepEqual(program.data, Uint8Array.of(1, 8, 1, 2));
  assert.throws(() => firstProgram(writeD64({ name: 'EMPTY', id: 'TW', files: [] })), /first file isn't a program/);
  assert.throws(() => firstProgram(new Uint8Array(100)), /35-track/);
});

test('sendBuild runs a .prg with POST /v1/runners:run_prg', async () => {
  await withUltimate({}, async (base, requests) => {
    const result = await sendBuild({ host: base, name: 'artifacts/game.prg', data: PRG, password: 'secret-word' });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].method, 'POST');
    assert.equal(requests[0].url, '/v1/runners:run_prg');
    assert.equal(requests[0].headers['content-type'], 'application/octet-stream');
    assert.equal(requests[0].headers['x-password'], 'secret-word');
    assert.deepEqual(requests[0].body, Buffer.from(PRG));
    assert.match(result, /Started game\.prg/);
  });
});

test('sendBuild sends no X-Password header without a password', async () => {
  await withUltimate({}, async (base, requests) => {
    await sendBuild({ host: base, name: 'game.prg', data: PRG });
    assert.equal(requests.length, 1);
    assert.equal(requests[0].headers['x-password'], undefined);
  });
});

test('sendBuild names the password variable, never the password, on a 403', async () => {
  const answers = { 'POST /v1/runners:run_prg': [403, { errors: ['Forbidden'] }] };
  await withUltimate(answers, async (base) => {
    await assert.rejects(sendBuild({ host: base, name: 'game.prg', data: PRG, password: 'wrong-word' }), (error) => {
      assert.match(error.message, /C64_ULTIMATE_PASSWORD/);
      assert.ok(!error.message.includes('wrong-word'));
      return true;
    });
  });
});

test("sendBuild passes on the firmware's errors when it refuses", async () => {
  const answers = { 'POST /v1/runners:run_prg': [404, { errors: ['Cannot open file'] }] };
  await withUltimate(answers, async (base) => {
    await assert.rejects(sendBuild({ host: base, name: 'game.prg', data: PRG }), /\(404\): Cannot open file/);
  });
});

test("sendBuild refuses a password a header can't carry before any request", async () => {
  await withUltimate({}, async (base, requests) => {
    await assert.rejects(sendBuild({ host: base, name: 'game.prg', data: PRG, password: 'bad\nword' }), (error) => {
      assert.match(error.message, /C64_ULTIMATE_PASSWORD/);
      assert.ok(!error.message.includes('bad'));
      return true;
    });
    await assert.rejects(sendBuild({ host: base, name: 'game.crt', data: PRG }), /isn't a \.prg or a \.d64/);
    assert.equal(requests.length, 0);
  });
});
