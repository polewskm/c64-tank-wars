// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Sends a build to a C64 Ultimate through its firmware's REST API (firmware 3.11 and later) and starts it: a .prg
// runs with POST /v1/runners:run_prg; a .d64 is mounted on drive A with POST /v1/drives/a:mount and its first
// program, the disk's menu, runs with POST /v1/runners:run_prg.
// Usage: node tools/ultimate.mjs <file.prg|file.d64> [host]
// The host, such as 192.168.1.64, comes from the argument or C64_ULTIMATE_HOST; the Ultimate's Network Password
// comes only from C64_ULTIMATE_PASSWORD, is sent as the X-Password header and is never printed.

import { basename, extname } from 'node:path';
import { readD64 } from './d64-write.mjs';

export const HOST_VARIABLE = 'C64_ULTIMATE_HOST';
export const PASSWORD_VARIABLE = 'C64_ULTIMATE_PASSWORD';
export const TIMEOUT_MS = 30_000;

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
