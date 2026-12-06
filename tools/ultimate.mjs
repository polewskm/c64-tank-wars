// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Sends a build to a C64 Ultimate through its firmware's REST API (firmware 3.11 and later) and starts it: a .prg
// runs with POST /v1/runners:run_prg; a .d64 is mounted on drive A with POST /v1/drives/a:mount and its first
// program, the disk's menu, runs with POST /v1/runners:run_prg.
// Usage: node tools/ultimate.mjs <file.prg|file.d64> [host]
// The host, such as 192.168.1.64, comes from the argument or C64_ULTIMATE_HOST; the Ultimate's Network Password
// comes only from C64_ULTIMATE_PASSWORD, is sent as the X-Password header and is never printed.

import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readD64 } from './d64-write.mjs';

export const HOST_VARIABLE = 'C64_ULTIMATE_HOST';
export const PASSWORD_VARIABLE = 'C64_ULTIMATE_PASSWORD';
export const TIMEOUT_MS = 30_000;
const DISK_DEVICE = 8;

// Turns a host, with or without http:// and a port, into the Ultimate's origin; no message repeats the host text.
export function ultimateUrl(host) {
  const text = String(host ?? '').trim();
  if (!text) {
    throw new Error(`No C64 Ultimate to send to: pass its host or set ${HOST_VARIABLE}`);
  }
  let url;
  try {
    url = new URL(text.includes('://') ? text : `http://${text}`);
  } catch {
    throw new Error("The host isn't an address such as 192.168.1.64 or ultimate.local");
  }
  if (url.username || url.password) {
    throw new Error(
      `The host can't hold a user name or password: the Ultimate's Network Password goes in ${PASSWORD_VARIABLE}`);
  }
  if (url.protocol !== 'http:') {
    throw new Error(`The Ultimate answers plain http://, not ${url.protocol}//`);
  }
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error(
      "The host can't have a path, query or fragment: give its name or address, and its port when it isn't 80");
  }
  return url.origin;
}

// Tells a program, 'prg', from a disk image, 'd64'.
export function buildKind(name) {
  switch (extname(name).toLowerCase()) {
    case '.prg':
      return 'prg';
    case '.d64':
      return 'd64';
    default:
      throw new Error(`${basename(name)} isn't a .prg or a .d64`);
  }
}

// The first file of a disk image, which must be a program: { name, data }.
export function firstProgram(image) {
  const first = readD64(image).files[0];
  if (!first || (first.type & 0x07) !== 2) {
    throw new Error("The disk's first file isn't a program, so nothing would start");
  }
  return { name: first.name, data: first.data };
}

// Refuses a password an HTTP header can't carry, without printing it.
function checkPassword(password) {
  if (password !== undefined && password !== '' && !/^[\x20-\x7e]+$/.test(password)) {
    throw new Error(`${PASSWORD_VARIABLE} holds a character an HTTP header can't carry: use printable ASCII`);
  }
}

// One request to the Ultimate: its JSON answer on any 2xx status, an error with the firmware's texts otherwise.
async function call(base, method, route, { password, body, headers = {}, timeoutMs = TIMEOUT_MS } = {}) {
  headers = { ...headers };
  if (typeof password === 'string' && password !== '') {
    headers['X-Password'] = password;
  }
  // No redirect is followed: fetch keeps a custom header such as X-Password on a redirect to another host.
  let response;
  try {
    response = await fetch(`${base}${route}`, {
      method,
      headers,
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new Error(`${method} ${route} reached no C64 Ultimate at ${base}: ${error.cause?.message ?? error.message}`);
  }
  const text = await response.text();
  let answer;
  try {
    answer = JSON.parse(text);
  } catch {
    answer = {};
  }
  if (answer === null || typeof answer !== 'object') {
    answer = {};
  }
  if (response.status === 403) {
    const advice = password
      ? `${PASSWORD_VARIABLE} doesn't match its Network Password`
      : `set ${PASSWORD_VARIABLE} to its Network Password`;
    throw new Error(`The C64 Ultimate at ${base} refused ${method} ${route} (403): ${advice}`);
  }
  if (!response.ok) {
    const errors = (Array.isArray(answer.errors) ? answer.errors : [])
      .filter((entry) => typeof entry === 'string' && entry !== '');
    const detail = errors.length > 0 ? `: ${errors.join('; ')}` : '';
    throw new Error(`The C64 Ultimate at ${base} refused ${method} ${route} (${response.status})${detail}`);
  }
  return answer;
}

// Checks that drive A is on and is the device the disk's menu loads from.
async function checkDriveA(base, options) {
  const answer = await call(base, 'GET', '/v1/drives', options);
  const drive = (Array.isArray(answer.drives) ? answer.drives : []).find((entry) => entry && entry.a)?.a;
  if (!drive) {
    throw new Error(`The C64 Ultimate at ${base} has no drive A`);
  }
  if (drive.enabled !== true) {
    throw new Error(`Drive A of the C64 Ultimate at ${base} is off: turn it on in the Ultimate's Drive A Settings`);
  }
  if (drive.bus_id !== DISK_DEVICE) {
    throw new Error(
      `Drive A of the C64 Ultimate at ${base} is device ${drive.bus_id}, ` +
      `and the disk's menu loads from device ${DISK_DEVICE}: set its Drive Bus ID to ${DISK_DEVICE}`);
  }
}

// The name a disk is uploaded under: its file name with anything but letters, digits, '.', '_' and '-' replaced.
function uploadName(name) {
  return basename(name).replace(/[^A-Za-z0-9._-]/g, '_');
}

// Sends a build to the Ultimate at host and starts it; returns a sentence saying what happened.
export async function sendBuild({ host, name, data, password, timeoutMs = TIMEOUT_MS }) {
  const base = ultimateUrl(host);
  checkPassword(password);
  const kind = buildKind(name);
  if (kind === 'prg') {
    await call(base, 'POST', '/v1/runners:run_prg', {
      password,
      timeoutMs,
      body: data,
      headers: { 'content-type': 'application/octet-stream' },
    });
    return `Started ${basename(name)} on the C64 Ultimate at ${base}`;
  }
  const program = firstProgram(data);
  const options = { password, timeoutMs };
  await checkDriveA(base, options);
  const form = new FormData();
  form.append('file', new Blob([data]), uploadName(name));
  await call(base, 'POST', '/v1/drives/a:mount?type=d64', { ...options, body: form });
  await call(base, 'POST', '/v1/runners:run_prg', {
    ...options,
    body: program.data,
    headers: { 'content-type': 'application/octet-stream' },
  });
  return `Mounted ${basename(name)} on drive A of the C64 Ultimate at ${base} and started its first program, ${
    program.name}`;
}

// Runs the command line: returns the exit code, 2 for a wrong number of arguments.
export async function main(argv, env = process.env) {
  if (argv.length === 0 || argv.length > 2) {
    console.error('Usage: node tools/ultimate.mjs <file.prg|file.d64> [host]');
    console.error(
      `The host can come from ${HOST_VARIABLE} instead. ` +
      `The Ultimate's Network Password comes only from ${PASSWORD_VARIABLE}.`);
    return 2;
  }
  const [file, host = env[HOST_VARIABLE]] = argv;
  console.log(await sendBuild({
    host,
    name: file,
    data: readFileSync(file),
    password: env[PASSWORD_VARIABLE] || undefined,
  }));
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
}
