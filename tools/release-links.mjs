// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Pins each relative Markdown link in a release's notes to the release's tag, <web>/blob/<tag>/<path>, so the links
// work on the release page: GitHub doesn't resolve a relative link there. Images get <web>/raw/<tag>/<path>.
//
// Usage: node tools/release-links.mjs <owner/repo> <tag>

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const DEFINITION = /^( {0,3}\[(?!\^)(?:[^\]\\]|\\.)+\]:[ \t]*)(<[^>\r\n]*>|\S+)/;
const INLINE = /(`+).*?\1|(!?)(\[(?:[^[\]\\`]|\\.|`[^`\r\n]*`)*\]\([ \t]*)(<[^>\r\n]*>|[^\s()<>]+)(?=[\s)])/g;
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
export const REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
export const TAG = /^v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

// A link's destination pinned to the tag, or the destination as it is when it isn't a path inside the repository.
function pin(destination, web, tag, image) {
  const angled = destination.startsWith('<') && destination.endsWith('>');
  let path = angled ? destination.slice(1, -1) : destination;
  if (path === '' || SCHEME.test(path) || /^[/#?]/.test(path)) {
    return destination;
  }
  path = path.replace(/^(?:\.\/)+/, '');
  if (path === '' || path === '..' || path.startsWith('../')) {
    return destination;
  }
  const pinned = `${web}/${image ? 'raw' : 'blob'}/${tag}/${path}`;
  return angled ? `<${pinned}>` : pinned;
}

// The Markdown with each relative link and image pinned to the tag; code spans and fenced code blocks stay as they are.
export function pinLinks(markdown, web, tag) {
  let fence = null;
  return markdown
    .split(/(?<=\n)/)
    .map((line) => {
      if (fence) {
        const close = new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}\\s*$`);
        if (close.test(line)) {
          fence = null;
        }
        return line;
      }
      const open = FENCE.exec(line);
      if (open) {
        fence = open[1];
        return line;
      }
      const definition = DEFINITION.exec(line);
      if (definition) {
        return definition[1] + pin(definition[2], web, tag, false) + line.slice(definition[0].length);
      }
      return line.replace(INLINE, (match, code, bang, text, destination) =>
        code ? match : bang + text + pin(destination, web, tag, bang === '!'),
      );
    })
    .join('');
}

// Pins the links in a release's notes through gh(args), which runs gh and returns its output; true when it edited them.
export function pinRelease(repo, tag, gh) {
  if (!REPO.test(repo)) {
    throw new Error(`"${repo}" isn't a repository such as owner/repo`);
  }
  if (!TAG.test(tag)) {
    throw new Error(`"${tag}" isn't a version tag such as v1.0.0`);
  }
  const body = JSON.parse(gh(['release', 'view', tag, '--repo', repo, '--json', 'body'])).body ?? '';
  const pinned = pinLinks(body, `https://github.com/${repo}`, tag);
  if (pinned === body) {
    return false;
  }
  const dir = mkdtempSync(join(tmpdir(), 'release-notes-'));
  try {
    const file = join(dir, 'notes.md');
    writeFileSync(file, pinned, 'utf8');
    gh(['release', 'edit', tag, '--repo', repo, '--notes-file', file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return true;
}

function main(argv) {
  if (argv.length !== 2) {
    throw new Error('Usage: node tools/release-links.mjs <owner/repo> <tag>');
  }
  const [repo, tag] = argv;
  if (pinRelease(repo, tag, (args) => execFileSync('gh', args, { encoding: 'utf8' }))) {
    console.log(`Pinned the relative links in the notes of ${tag} to https://github.com/${repo}/blob/${tag}/.`);
  } else {
    console.log(`The notes of ${tag} have no relative links: nothing to change.`);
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
