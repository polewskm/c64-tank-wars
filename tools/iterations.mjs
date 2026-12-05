// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The game's iterations: one folder per major version under iterations/, such as iterations/v1, each holding that
// version's basic/tankwars.bas and asm/tankwars.asm (ADR-1005). An optional minor folder, such as iterations/v1.4,
// takes over from that minor version: iterations/v1 then holds v1.0 to v1.3. Patch releases never get a folder.
//
// Usage:
//   node tools/iterations.mjs              prints the folders as JSON, oldest first
//   node tools/iterations.mjs <version>    prints the folder that holds a release version, such as 1.0.1 or v2.3.0

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FOLDER = /^v(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?$/;
const VERSION = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;

export const ITERATIONS = 'iterations';

// Parses a folder name: { name, major, minor }, where a major folder's minor is 0; null for any other name.
export function parseFolder(name) {
  const match = FOLDER.exec(name);
  return match ? { name, major: Number(match[1]), minor: Number(match[2] ?? 0) } : null;
}

// Sorts folder names oldest first; throws on a name that isn't vN or vN.M, and on two names for one version.
export function sortFolders(names) {
  const folders = names.map((name) => {
    const folder = parseFolder(name);
    if (!folder) {
      throw new Error(`${ITERATIONS}/${name} isn't a version folder: name it vN or vN.M, such as v1 or v1.4`);
    }
    return folder;
  });
  folders.sort((a, b) => a.major - b.major || a.minor - b.minor);
  folders.forEach((folder, i) => {
    const previous = folders[i - 1];
    if (previous && previous.major === folder.major && previous.minor === folder.minor) {
      throw new Error(`${ITERATIONS}/${previous.name} and ${ITERATIONS}/${folder.name} are the same version`);
    }
  });
  folders.forEach((folder) => {
    if (folder.minor > 0 && !folders.some((f) => f.major === folder.major && f.minor === 0)) {
      throw new Error(`${ITERATIONS}/${folder.name} has no ${ITERATIONS}/v${folder.major} before it`);
    }
  });
  return folders;
}

// The folder that holds a release version: its major's newest folder at or below its minor.
export function folderFor(version, folders) {
  const match = VERSION.exec(version);
  if (!match) {
    throw new Error(`"${version}" isn't a version such as 1.0.0 or v1.0.0`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const folder = folders.filter((f) => f.major === major && f.minor <= minor).at(-1);
  if (!folder) {
    throw new Error(`no folder in ${ITERATIONS}/ holds ${version}: add ${ITERATIONS}/v${major}`);
  }
  return folder;
}

// The version folders under root/iterations, oldest first.
export function listIterations(root) {
  const dir = join(root, ITERATIONS);
  if (!existsSync(dir)) {
    return [];
  }
  const names = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  return sortFolders(names);
}

function main(argv) {
  const root = join(import.meta.dirname, '..');
  const folders = listIterations(root);
  if (argv.length === 0) {
    console.log(JSON.stringify(folders.map((f) => f.name)));
  } else {
    console.log(folderFor(argv[0], folders).name);
  }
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
