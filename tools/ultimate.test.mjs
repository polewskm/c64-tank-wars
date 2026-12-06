// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Tests the C64 Ultimate sender, tools/ultimate.mjs, against a fake of its REST API on 127.0.0.1.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeD64 } from './d64-write.mjs';
import { buildKind, firstProgram, sendBuild, ultimateUrl } from './ultimate.mjs';

const PRG = Uint8Array.of(1, 8, 0, 0, 0);
const MENU = Uint8Array.of(1, 8, 9, 9, 9);
const DISK = writeD64({
  name: 'TANK WARS V1',
  id: 'TW',
  files: [
    { name: 'MENU', data: MENU },
    { name: 'TANK WARS', data: PRG },
  ],
});

// What GET /v1/drives answers: drive A with the given state, and a drive B that is off.
function drives(enabled, busId) {
  const drive = { type: '1541', rom: '1541.rom', image_file: '', image_path: '' };
  return {
    drives: [
      { a: { enabled, bus_id: busId, ...drive } },
      { b: { enabled: false, bus_id: 9, ...drive } },
    ],
    errors: [],
  };
}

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

test('sendBuild follows no redirect, so the password stays with the Ultimate', async () => {
  const reached = [];
  const elsewhere = createServer((req, res) => {
    reached.push(req.url);
    res.writeHead(200, { 'content-type': 'application/json', connection: 'close' });
    res.end('{}');
  });
  const redirecting = createServer((req, res) => {
    res.writeHead(307, {
      location: `http://127.0.0.1:${elsewhere.address().port}/v1/runners:run_prg`,
      connection: 'close',
    });
    res.end();
  });
  await new Promise((resolve) => elsewhere.listen(0, '127.0.0.1', resolve));
  await new Promise((resolve) => redirecting.listen(0, '127.0.0.1', resolve));
  try {
    const host = `http://127.0.0.1:${redirecting.address().port}`;
    await assert.rejects(sendBuild({ host, name: 'game.prg', data: PRG, password: 'secret-word' }), (error) => {
      assert.match(error.message, /reached no C64 Ultimate/);
      assert.ok(!error.message.includes('secret-word'));
      return true;
    });
    assert.deepEqual(reached, []);
  } finally {
    await new Promise((resolve) => redirecting.close(resolve));
    await new Promise((resolve) => elsewhere.close(resolve));
  }
});

test('sendBuild mounts a .d64 on drive A and runs its first program', async () => {
  const answers = { 'GET /v1/drives': [200, drives(true, 8)] };
  await withUltimate(answers, async (base, requests) => {
    const result = await sendBuild({ host: base, name: 'tankwars.d64', data: DISK, password: 'secret-word' });
    assert.deepEqual(
      requests.map((request) => `${request.method} ${request.url}`),
      ['GET /v1/drives', 'POST /v1/drives/a:mount?type=d64', 'POST /v1/runners:run_prg']);
    for (const request of requests) {
      assert.equal(request.headers['x-password'], 'secret-word');
    }
    const mount = requests[1];
    assert.ok(mount.headers['content-type'].startsWith('multipart/form-data; boundary='));
    assert.ok(mount.body.toString('latin1').includes('name="file"; filename="tankwars.d64"'));
    assert.ok(mount.body.includes(Buffer.from(DISK)));
    assert.deepEqual(requests[2].body, Buffer.from(MENU));
    assert.match(result, /started its first program, MENU/);
  });
});

test('sendBuild stops before the mount when drive A is off or not device 8', async () => {
  for (const [state, message] of [[drives(false, 8), /is off/], [drives(true, 9), /is device 9/]]) {
    await withUltimate({ 'GET /v1/drives': [200, state] }, async (base, requests) => {
      await assert.rejects(sendBuild({ host: base, name: 'tankwars.d64', data: DISK }), message);
      assert.deepEqual(requests.map((request) => `${request.method} ${request.url}`), ['GET /v1/drives']);
    });
  }
});

test('sendBuild stops before any request when the disk holds no program', async () => {
  const answers = { 'GET /v1/drives': [200, drives(true, 8)] };
  await withUltimate(answers, async (base, requests) => {
    const empty = writeD64({ name: 'EMPTY', id: 'TW', files: [] });
    await assert.rejects(sendBuild({ host: base, name: 'empty.d64', data: empty }), /first file isn't a program/);
    assert.equal(requests.length, 0);
  });
});

// Runs tools/ultimate.mjs as a child process, asynchronously so the fake server in this process can answer, with
// only the given C64_ULTIMATE_* variables: { code, stdout, stderr }.
function runCli(args, env) {
  const clean = { ...process.env };
  delete clean.C64_ULTIMATE_HOST;
  delete clean.C64_ULTIMATE_PASSWORD;
  return new Promise((resolve) => {
    execFile(process.execPath, [join(import.meta.dirname, 'ultimate.mjs'), ...args], { env: { ...clean, ...env } },
      (error, stdout, stderr) => resolve({ code: error ? error.code : 0, stdout, stderr }));
  });
}

// Writes PRG to game.prg in a temporary folder, runs with that file's path, and removes the folder.
async function withProgram(run) {
  const dir = mkdtempSync(join(tmpdir(), 'ultimate-test-'));
  try {
    const file = join(dir, 'game.prg');
    writeFileSync(file, PRG);
    await run(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('the command line reads the host and password from the environment and never prints the password', async () => {
  await withProgram((file) => withUltimate({}, async (base, requests) => {
    const result = await runCli([file], { C64_ULTIMATE_HOST: base, C64_ULTIMATE_PASSWORD: 'secret-word' });
    assert.equal(result.code, 0, result.stderr);
    assert.deepEqual(requests.map((request) => `${request.method} ${request.url}`), ['POST /v1/runners:run_prg']);
    assert.equal(requests[0].headers['x-password'], 'secret-word');
    assert.match(result.stdout, /Started game\.prg/);
    assert.ok(!result.stdout.includes('secret-word'));
    assert.ok(!result.stderr.includes('secret-word'));
  }));
});

test('a host argument wins over C64_ULTIMATE_HOST', async () => {
  await withProgram((file) => withUltimate({}, async (base, requests) => {
    const result = await runCli([file, base], { C64_ULTIMATE_HOST: 'http://127.0.0.1:1' });
    assert.equal(result.code, 0, result.stderr);
    assert.equal(requests.length, 1);
  }));
});

test('the command line takes no password argument', async () => {
  await withProgram((file) => withUltimate({}, async (base, requests) => {
    const none = await runCli([], {});
    assert.equal(none.code, 2);
    assert.match(none.stderr, /^Usage: /);
    assert.match(none.stderr, /C64_ULTIMATE_PASSWORD/);
    const extra = await runCli([file, base, 'secret-word'], {});
    assert.equal(extra.code, 2);
    assert.match(extra.stderr, /^Usage: /);
    assert.match(extra.stderr, /C64_ULTIMATE_PASSWORD/);
    assert.ok(!extra.stderr.includes('secret-word'));
    assert.equal(requests.length, 0);
  }));
});

test('the command line names C64_ULTIMATE_HOST when it has no host', async () => {
  await withProgram(async (file) => {
    const result = await runCli([file], {});
    assert.equal(result.code, 1);
    assert.match(result.stderr, /C64_ULTIMATE_HOST/);
  });
});
