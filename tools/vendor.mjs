// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The files the web version takes from other projects, kept under vendor/ byte for byte as their pinned commits
// have them (ADR-1007, ADR-1008): vc64web's published page and its licence in vendor/vc64web, and the Open ROMs and
// their licences in vendor/open-roms. The photos in vendor/imagery and the Tank Wars ROMs in vendor/tank-wars-roms
// (ADR-1016) come from web addresses, each pinned by its SHA-256 in DOWNLOADS. vendor/brand is NCode Brand's, which
// its own vendor/brand/vendoring/vendor-brand.mjs checks.
// Each folder's vendored.json lists the pinned commits and the git blob hash of every file, so a check needs no
// network.
//
// Usage:
//   node tools/vendor.mjs fetch    downloads the pinned files, checks each against its commit's blob hash, writes
//                                  the folders and their vendored.json, then runs the check
//   node tools/vendor.mjs fetch <download folder>
//                                  downloads only that folder's pinned files, such as vendor/tank-wars-roms, then
//                                  runs the check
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

// The release of NCodeGroup/c64-roms whose files vendor/tank-wars-roms holds (ADR-1016). Every file of that folder
// comes from this one release, so its pin moves by changing the tag here and each SHA-256 below.
export const ROMS_RELEASE = { repository: 'NCodeGroup/c64-roms', tag: 'v0.1.0' };
const ROMS_FOLDER = 'vendor/tank-wars-roms';
const romsAsset = (asset) =>
  `https://github.com/${ROMS_RELEASE.repository}/releases/download/${ROMS_RELEASE.tag}/${asset}`;

// Files taken from a web address, each pinned by its SHA-256: the public-domain photos in vendor/imagery, whose
// README.md names each one's source page, author and licence (ADR-1012), and the Tank Wars ROMs with their licence
// and notices in vendor/tank-wars-roms (ADR-1016). NOTICE.md goes in roms/, its place in its own repository, so its
// link to ../LICENSE.txt reaches the licence beside the ROMs.
export const DOWNLOADS = [
  {
    folder: 'vendor/imagery',
    name: 'commodore-64.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Commodore-64-Computer-FL.jpg/' +
      '960px-Commodore-64-Computer-FL.jpg',
    sha256: '38daa96cdbc2493d199c9f466f2788cd248d63ffe0db66793e49337d36008f1b',
  },
  {
    folder: 'vendor/imagery',
    name: 'commodore-1541.jpg',
    url: 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/dd/Commodore-64-1541-Floppy-Drive-01.jpg/' +
      '960px-Commodore-64-1541-Floppy-Drive-01.jpg',
    sha256: 'fe359eb5094163549a9b8815390e2ca6444f6aea73275b19c7cb6aef322907c2',
  },
  {
    folder: ROMS_FOLDER,
    name: 'kernal.rom',
    url: romsAsset('kernal.rom'),
    sha256: '2f86ea186ea910f3c70e5984e5d599a2f8071741ef945cfe8141f174b95df554',
  },
  {
    folder: ROMS_FOLDER,
    name: 'basic.rom',
    url: romsAsset('basic.rom'),
    sha256: 'beee230f8791edd41e0fed274c6725eb6ea7253f69f9ec60276b6cafa9394f5f',
  },
  {
    folder: ROMS_FOLDER,
    name: 'chargen.rom',
    url: romsAsset('chargen.rom'),
    sha256: '7cb88c114a77572084a509c040335e7a1dd1ec99cb4833b43563ab1c552c0c71',
  },
  {
    folder: ROMS_FOLDER,
    name: 'dos1541.rom',
    url: romsAsset('dos1541.rom'),
    sha256: 'a6aafa928d81072cbd05b3872dbfd5d03ad0eec2e5ed2d2c3de0956e48d5fc61',
  },
  {
    folder: ROMS_FOLDER,
    name: 'LICENSE.txt',
    url: romsAsset('LICENSE.txt'),
    sha256: '2ae8f05b277feca4d92a42d8602a302b2ee8c082884e78290cf0811db1ff478e',
  },
  {
    folder: ROMS_FOLDER,
    name: 'roms/NOTICE.md',
    url: romsAsset('NOTICE.md'),
    sha256: 'dd0a1b4c9b6c0d3a4246201ce421608c60bd24167bca306f391b6f08cde8d97e',
  },
];

export const MANIFEST = 'vendored.json';

const KEPT = ['README.md', MANIFEST];
const VENDOR = 'vendor';
// vendor/brand is NCode Brand's: its own vendor/brand/vendoring/vendor-brand.mjs --check covers it (ADR-1012).
const VENDOR_ENTRIES = ['.gitattributes', 'vc64web', 'open-roms', 'imagery', 'tank-wars-roms', 'brand'];
const USER_AGENT = 'c64-tank-wars-vendor (https://github.com/polewskm/c64-tank-wars)';

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

export function downloadFolders() {
  return [...new Set(DOWNLOADS.map((download) => download.folder))];
}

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
  await fetchDownloads(root);
}

// Downloads each of DOWNLOADS into root/<folder>/<name>, refusing one whose SHA-256 isn't its pin. Everything in a
// download folder but its README.md goes first. With only, a download folder such as 'vendor/tank-wars-roms', it
// empties and downloads that folder alone.
export async function fetchDownloads(root, only) {
  for (const folder of downloadFolders().filter((candidate) => only === undefined || candidate === only)) {
    const dir = join(root, folder);
    mkdirSync(dir, { recursive: true });
    for (const name of readdirSync(dir)) {
      if (name !== 'README.md') {
        rmSync(join(dir, name), { recursive: true, force: true });
      }
    }
  }
  for (const { folder, name, url, sha256: pinned } of DOWNLOADS) {
    if (only !== undefined && folder !== only) {
      continue;
    }
    const bytes = Buffer.from(await (await get(url, { 'user-agent': USER_AGENT })).arrayBuffer());
    if (sha256(bytes) !== pinned) {
      throw new Error(`${url} doesn't match its pinned SHA-256 ${pinned}: check the file, then pin its new hash in ` +
        'DOWNLOADS in tools/vendor.mjs');
    }
    const file = vendoredFile(root, folder, name);
    mkdirSync(dirname(file), { recursive: true });
    // The bytes are the pinned file: the check above threw unless their SHA-256 is the pin's, and the name is one of
    // DOWNLOADS' constants, so no other data from the network reaches the file system.
    // codeql[js/http-to-file-access]
    writeFileSync(file, bytes);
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
  for (const folder of downloadFolders()) {
    const pinned = DOWNLOADS.filter((download) => download.folder === folder);
    for (const { name, sha256: pin } of pinned) {
      const file = join(root, folder, name);
      if (!existsSync(file) || sha256(readFileSync(file)) !== pin) {
        problems.push(`${folder}/${name} differs from its pinned SHA-256: run node tools/vendor.mjs fetch`);
      }
    }
    for (const name of listFiles(join(root, folder))) {
      if (name !== 'README.md' && !pinned.some((download) => download.name === name)) {
        problems.push(`${folder}/${name} isn't a pinned download`);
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
  console.log('vendor: every file matches its pin');
  return 0;
}

async function main(argv) {
  const root = join(import.meta.dirname, '..');
  if (argv.length === 1 && argv[0] === 'fetch') {
    await fetchVendored(root);
    return report(root);
  }
  if (argv.length === 2 && argv[0] === 'fetch' && downloadFolders().includes(argv[1])) {
    await fetchDownloads(root, argv[1]);
    return report(root);
  }
  if (argv.length === 1 && argv[0] === 'check') {
    return report(root);
  }
  console.error('Usage: node tools/vendor.mjs fetch [<download folder>] | check');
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
