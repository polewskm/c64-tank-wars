// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Serves artifacts/site/ on 127.0.0.1 to preview the web version: node tools/serve.mjs [port]

import { createServer } from 'node:http';
import { closeSync, existsSync, fstatSync, openSync, readFileSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PORT = 8064;

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.md': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '': 'text/plain; charset=utf-8',
};

export function contentType(path) {
  return TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream';
}

function reply(res, status, headers, body) {
  res.writeHead(status, { 'cache-control': 'no-store', ...headers });
  res.end(body);
}

function replyText(res, status, text) {
  reply(res, status, { 'content-type': 'text/plain; charset=utf-8' }, text);
}

// Opens path once and reads what it is from that handle, so nothing can change between a check and the read:
// { kind: 'file', body }, { kind: 'directory' } or { kind: 'none' }. Windows refuses to open a directory (EISDIR).
function readPath(path) {
  let fd;
  try {
    fd = openSync(path, 'r');
  } catch (error) {
    return { kind: error.code === 'EISDIR' ? 'directory' : 'none' };
  }
  try {
    const stats = fstatSync(fd);
    if (stats.isDirectory()) {
      return { kind: 'directory' };
    }
    return stats.isFile() ? { kind: 'file', body: readFileSync(fd) } : { kind: 'none' };
  } finally {
    closeSync(fd);
  }
}

export function createSiteServer(siteDir) {
  const base = resolve(siteDir);
  return createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('allow', 'GET, HEAD');
      replyText(res, 405, 'Method Not Allowed');
      return;
    }
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (error) {
      if (error instanceof URIError) {
        replyText(res, 400, 'Bad Request');
        return;
      }
      throw error;
    }
    let file = resolve(join(base, pathname));
    if (file !== base && !file.startsWith(base + sep)) {
      replyText(res, 404, 'Not Found');
      return;
    }
    let found = readPath(file);
    if (found.kind === 'directory') {
      if (!pathname.endsWith('/')) {
        reply(res, 301, { location: `${pathname}/` }, '');
        return;
      }
      file = join(file, 'index.html');
      found = readPath(file);
    }
    if (found.kind !== 'file') {
      replyText(res, 404, 'Not Found');
      return;
    }
    const headers = { 'content-type': contentType(file), 'content-length': found.body.length };
    reply(res, 200, headers, req.method === 'HEAD' ? '' : found.body);
  });
}

function main(argv) {
  const root = join(import.meta.dirname, '..');
  const siteDir = join(root, 'artifacts', 'site');
  if (!existsSync(siteDir)) {
    throw new Error('artifacts/site is missing: run ./build/build.ps1 first');
  }
  const port = argv.length > 0 ? Number(argv[0]) : PORT;
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error(`Usage: node tools/serve.mjs [port], not "${argv[0]}"`);
  }
  const server = createSiteServer(siteDir);
  server.listen(port, '127.0.0.1', () => {
    console.log(`Serving artifacts/site at http://127.0.0.1:${server.address().port}/ (Ctrl+C stops it)`);
  });
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
