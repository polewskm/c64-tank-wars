// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Adds a line to a release's notes that links the release's version-folder page on the site, <site>/<folder>/, where
// <site> is the address the Pages deployment answers with, so no file names the domain (ADR-1009, ADR-1013).
//
// Usage: node tools/release-web-link.mjs <owner/repo> <tag> <site url>

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { folderFor, listIterations } from './iterations.mjs';
import { REPO, TAG } from './release-links.mjs';

export const WEB_LINK = 'Play it in a browser: ';
const SITE_URL = /^https:\/\/[A-Za-z0-9.-]+(?::\d+)?(?:\/[^\s<>]*)?$/;

// The address of a version folder's page on the site: the site's address, a slash when it lacks one, then the folder.
export function folderUrl(site, folder) {
  if (!SITE_URL.test(site)) {
    throw new Error(`"${site}" isn't an https:// address such as https://example.com/`);
  }
  return `${site.endsWith('/') ? site : `${site}/`}${folder}/`;
}

// The notes with one link line at the top, replacing any earlier one, so a new site address fixes an old link.
export function addWebLink(notes, url) {
  const line = `${WEB_LINK}<${url}>`;
  const rest = notes
    .split(/(?<=\n)/)
    .filter((piece) => !piece.startsWith(WEB_LINK))
    .join('')
    .replace(/^(?:[ \t]*\r?\n)+/, '');
  return rest === '' ? `${line}\n` : `${line}\n\n${rest}`;
}

// Links a release's notes to its page on the site through gh(args), which runs gh and returns its output.
export function linkRelease(repo, tag, site, gh, folders) {
  if (!REPO.test(repo)) {
    throw new Error(`"${repo}" isn't a repository such as owner/repo`);
  }
  if (!TAG.test(tag)) {
    throw new Error(`"${tag}" isn't a version tag such as v1.0.0`);
  }
  const url = folderUrl(site, folderFor(tag, folders).name);
  const body = JSON.parse(gh(['release', 'view', tag, '--repo', repo, '--json', 'body'])).body ?? '';
  const linked = addWebLink(body, url);
  if (linked === body) {
    return { url, edited: false };
  }
  const dir = mkdtempSync(join(tmpdir(), 'release-notes-'));
  try {
    const file = join(dir, 'notes.md');
    writeFileSync(file, linked, 'utf8');
    gh(['release', 'edit', tag, '--repo', repo, '--notes-file', file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return { url, edited: true };
}

function main(argv) {
  if (argv.length !== 3) {
    throw new Error('Usage: node tools/release-web-link.mjs <owner/repo> <tag> <site url>');
  }
  const [repo, tag, site] = argv;
  const { url, edited } = linkRelease(
    repo,
    tag,
    site,
    (args) => execFileSync('gh', args, { encoding: 'utf8' }),
    listIterations(join(import.meta.dirname, '..')),
  );
  if (edited) {
    console.log(`Linked the notes of ${tag} to ${url}.`);
  } else {
    console.log(`The notes of ${tag} already link ${url}: nothing to change.`);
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
