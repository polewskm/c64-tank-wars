// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The files the web version takes from other projects, kept under vendor/ byte for byte as their pinned commits
// have them (ADR-1007, ADR-1008): vc64web's published page and its licence in vendor/vc64web, and the Open ROMs and
// their licences in vendor/open-roms. Each folder's vendored.json lists the pinned commits and the git blob hash of
// every file, so a check needs no network.
//
// Usage:
//   node tools/vendor.mjs fetch    downloads the pinned files, checks each against its commit's blob hash, writes
//                                  the folders and their vendored.json, then runs the check
//   node tools/vendor.mjs check    compares the folders with their vendored.json and prints every difference

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Each source: the folder it fills, the repository and commit it comes from, which of the commit's paths to take,
// and where under the folder to put each one.
export const SOURCES = [
  {
    folder: 'vendor/vc64web',
    repository: 'vc64web/vc64web.github.io',
    commit: '3fd3ee2055d5a97dc6055817d09a24ccf9200e8e',
    take: (path) => !/^(doc|roms|\.well-known)\//.test(path)
      && !path.endsWith('.map')
      && !['README.md', 'start.sh', 'run.html', 'sw.js', 'js/vc64web_player.js'].includes(path),
    rename: (path) => path,
  },
  {
    folder: 'vendor/vc64web',
    repository: 'vc64web/virtualc64web',
    commit: '1d168a567410f6aac7dd91e5e784066b4ba53095',
    take: (path) => path === 'LICENSE',
    rename: (path) => path,
  },
  {
    folder: 'vendor/open-roms',
    repository: 'MEGA65/open-roms',
    commit: 'ad178dbe4d48cd6a317737a8e0e7e662f7e33d32',
    take: (path) => [
      'bin/kernal_generic.rom',
      'bin/basic_generic.rom',
      'bin/chargen_openroms.rom',
      'LICENSE',
      'COPYING',
      'COPYING.LESSER',
    ].includes(path),
    rename: (path) => path.replace(/^bin\//, ''),
  },
];

export const MANIFEST = 'vendored.json';

const KEPT = ['README.md', MANIFEST];
const VENDOR = 'vendor';
const VENDOR_ENTRIES = ['.gitattributes', 'vc64web', 'open-roms'];

// The git blob hash of some bytes, which is what GitHub's tree API lists for a file.
export function gitBlobSha(bytes) {
  return createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
}

// Every file under dir, recursively, as sorted paths relative to it with /; [] when dir doesn't exist.
export function listFiles(dir) {
  if (!existsSync(dir)) {
    return [];
  }
  const files = [];
  const walk = (path, prefix) => {
    for (const entry of readdirSync(path, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        walk(join(path, entry.name), `${prefix}${entry.name}/`);
      } else {
        files.push(`${prefix}${entry.name}`);
      }
    }
  };
  walk(dir, '');
  return files.sort();
}

function folders() {
  return [...new Set(SOURCES.map((source) => source.folder))];
}

// Where a downloaded file goes: root/<folder>/<name>. The name comes from GitHub's answer, so one that is empty,
// holds a backslash or a colon, has an empty, "." or ".." segment, or would land outside root/<folder> is refused.
export function vendoredFile(root, folder, name) {
  const segments = name.split('/');
  if (name === '' || /[\\:]/.test(name) || segments.some((segment) => ['', '.', '..'].includes(segment))) {
    throw new Error(`refusing the vendored path "${name}"`);
  }
  const dir = resolve(root, folder);
  const file = resolve(dir, ...segments);
  if (!file.startsWith(dir + sep)) {
    throw new Error(`refusing the vendored path "${name}": it leaves ${folder}`);
  }
  return file;
}

function sourcesOf(folder) {
  return SOURCES.filter((source) => source.folder === folder);
}

async function get(url, headers) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`GET ${url} answered ${response.status} ${response.statusText}`);
  }
  return response;
}

// Downloads every source's files into root/<folder>, each checked against its commit's blob hash, and writes each
// folder's vendored.json. Everything in a folder but its README.md goes first.
export async function fetchVendored(root) {
  const hashes = new Map();
  for (const folder of folders()) {
    const dir = join(root, folder);
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(dir)) {
      if (name !== 'README.md') {
        rmSync(join(dir, name), { recursive: true, force: true });
      }
    }
    if (!existsSync(join(dir, 'README.md'))) {
      writeFileSync(join(dir, 'README.md'), '');
    }
    hashes.set(folder, {});
  }
  const headers = { 'user-agent': 'c64-tank-wars-vendor', accept: 'application/vnd.github+json' };
  for (const source of SOURCES) {
    const { folder, repository, commit } = source;
    const tree = await (await get(
      `https://api.github.com/repos/${repository}/git/trees/${commit}?recursive=1`, headers)).json();
    if (tree.truncated) {
      throw new Error(`the tree of ${repository} at ${commit} is truncated`);
    }
    let taken = 0;
    for (const entry of tree.tree) {
      if (entry.type !== 'blob' || !source.take(entry.path)) {
        continue;
      }
      const response = await get(`https://raw.githubusercontent.com/${repository}/${commit}/${entry.path}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (gitBlobSha(bytes) !== entry.sha) {
        throw new Error(`${repository}/${entry.path} at ${commit} doesn't match its blob hash ${entry.sha}`);
      }
      const name = source.rename(entry.path);
      const file = vendoredFile(root, folder, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, bytes);
      hashes.get(folder)[name] = entry.sha;
      taken += 1;
    }
    if (taken === 0) {
      throw new Error(`no file of ${repository} at ${commit} is taken`);
    }
  }
  for (const folder of folders()) {
    const names = Object.keys(hashes.get(folder)).sort();
    const files = Object.fromEntries(names.map((name) => [name, hashes.get(folder)[name]]));
    const manifest = {
      sources: sourcesOf(folder).map(({ repository, commit }) => ({ repository, commit })),
      files,
    };
    writeFileSync(join(root, folder, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  }
}

// The problems found comparing root/vendor with each folder's vendored.json; [] when all is well.
export function checkVendored(root) {
  const problems = [];
  for (const folder of folders()) {
    const dir = join(root, folder);
    const manifestFile = join(dir, MANIFEST);
    if (!existsSync(manifestFile)) {
      problems.push(`${folder}/${MANIFEST} is missing: run node tools/vendor.mjs fetch`);
      continue;
    }
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    const expected = sourcesOf(folder).map(({ repository, commit }) => ({ repository, commit }));
    if (JSON.stringify(manifest.sources) !== JSON.stringify(expected)) {
      problems.push(`${folder}/${MANIFEST} lists other sources than tools/vendor.mjs: run node tools/vendor.mjs fetch`);
    }
    const listed = manifest.files ?? {};
    for (const [name, sha] of Object.entries(listed)) {
      const file = join(dir, ...name.split('/'));
      if (!existsSync(file) || gitBlobSha(readFileSync(file)) !== sha) {
        problems.push(`${folder}/${name} differs from its pinned commit`);
      }
    }
    for (const name of listFiles(dir)) {
      if (!(name in listed) && !KEPT.includes(name)) {
        problems.push(`${folder}/${name} isn't from a pinned commit`);
      }
    }
  }
  const vendor = join(root, VENDOR);
  if (existsSync(vendor)) {
    for (const name of readdirSync(vendor)) {
      if (!VENDOR_ENTRIES.includes(name)) {
        problems.push(`${VENDOR}/${name} isn't from a pinned commit`);
      }
    }
  }
  return problems;
}

function report(root) {
  const problems = checkVendored(root);
  if (problems.length > 0) {
    for (const problem of problems) {
      console.error(problem);
    }
    return 1;
  }
  console.log('vendor: every file matches its pinned commit');
  return 0;
}

async function main(argv) {
  const root = join(import.meta.dirname, '..');
  if (argv.length === 1 && argv[0] === 'fetch') {
    await fetchVendored(root);
    return report(root);
  }
  if (argv.length === 1 && argv[0] === 'check') {
    return report(root);
  }
  console.error('Usage: node tools/vendor.mjs fetch | check');
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
