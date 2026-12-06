// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Finds out whether the upstreams of the vendored emulator and ROMs have newer commits than the ones tools/vendor.mjs
// pins (ADR-1007, ADR-1008). It also compares the NCode Brand release vendor/brand/brand.lock.json pins with its
// newest release at least three days old (ADR-1012). Dependabot reads no vendored copy, so a weekly workflow runs
// this check.
//
// Usage:
//   node tools/vendor-updates.mjs check   prints each pin and its upstream's newest commit, and files nothing
//   node tools/vendor-updates.mjs issue   also opens, updates or closes the vendor-update issue in GITHUB_REPOSITORY

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO } from './release-links.mjs';
import { SOURCES } from './vendor.mjs';

// The upstream repositories that are watched: the emulator's page and the ROMs.
export const WATCHED = ['vc64web/vc64web.github.io', 'MEGA65/open-roms'];

// The days a commit waits before an update takes it (the template's ADR-0009 cooldown).
export const COOLDOWN_DAYS = 3;

// The folder, repository and pinned commit of each watched repository, in the order of watched.
export function pinnedCommits(sources = SOURCES, watched = WATCHED) {
  return watched.map((repository) => {
    const source = sources.find((candidate) => candidate.repository === repository);
    if (source === undefined) {
      throw new Error(`tools/vendor.mjs pins no ${repository}`);
    }
    return { folder: source.folder, repository, commit: source.commit };
  });
}

// The pins whose upstream's newest commit differs from the pinned one, in pin order. newest maps a repository to the
// { sha, date } of its newest commit.
export function movedUpstreams(pins, newest) {
  const moved = [];
  for (const pin of pins) {
    const latest = newest.get(pin.repository);
    if (latest === undefined) {
      throw new Error(`no newest commit for ${pin.repository}`);
    }
    if (latest.sha !== pin.commit) {
      moved.push({ folder: pin.folder, repository: pin.repository, pinned: pin.commit, newest: latest.sha, date: latest.date });
    }
  }
  return moved;
}

// The SHA and committer date of the newest commit on a repository's default branch, read through gh. It refuses an
// answer that is not a 40-character SHA and a date.
export function newestCommit(repository, gh) {
  const answer = JSON.parse(gh(['api', `repos/${repository}/commits/HEAD`, '--jq', '{sha: .sha, date: .commit.committer.date}']));
  const { sha, date } = answer ?? {};
  if (typeof sha !== 'string' || !/^[0-9a-f]{40}$/.test(sha) || typeof date !== 'string' || Number.isNaN(Date.parse(date))) {
    throw new Error(`GitHub's answer for ${repository} has no commit SHA and date`);
  }
  return { sha, date };
}

// The UTC day, as YYYY-MM-DD, that falls COOLDOWN_DAYS days after the ISO date.
export function readyOn(date) {
  return new Date(Date.parse(date) + COOLDOWN_DAYS * 86_400_000).toISOString().slice(0, 10);
}

// The folder, repository and lock file of the vendored NCode Brand files.
export const BRAND_FOLDER = 'vendor/brand';
export const BRAND_REPOSITORY = 'NCodeGroup/brand';
export const BRAND_LOCK = 'vendor/brand/brand.lock.json';

// The folder, repository and version, such as 1.2.3, that the text of the brand lock file pins.
export function pinnedRelease(lockText) {
  const { version } = JSON.parse(lockText);
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error(`${BRAND_LOCK} pins no version such as 1.2.3`);
  }
  return { folder: BRAND_FOLDER, repository: BRAND_REPOSITORY, version };
}

// A negative number, zero or a positive number as the version a, such as 1.2.3, is older than, the same as or newer
// than the version b.
export function compareVersions(a, b) {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

// The published releases of a repository, read through gh, newest first as GitHub lists them: the version without its
// v and the publication date. Drafts, prereleases and tags not shaped v1.2.3 are left out.
export function publishedReleases(repository, gh) {
  const answer = JSON.parse(gh(['api', `repos/${repository}/releases?per_page=100`, '--jq',
    '[.[] | {tag: .tag_name, date: .published_at, draft: .draft, prerelease: .prerelease}]']));
  if (!Array.isArray(answer)) {
    throw new Error(`GitHub's answer for ${repository}'s releases is not a list`);
  }
  return answer
    .filter(({ tag, draft, prerelease }) => draft === false && prerelease === false && /^v\d+\.\d+\.\d+$/.test(tag))
    .map(({ tag, date }) => {
      if (typeof date !== 'string' || Number.isNaN(Date.parse(date))) {
        throw new Error(`GitHub's answer for ${repository}'s release ${tag} has no publication date`);
      }
      return { version: tag.slice(1), date };
    });
}

// The pin's folder and repository with its pinned version and the highest release that is newer than it and was
// published at least COOLDOWN_DAYS days before now, or null when there is none.
export function releaseUpdate(pin, releases, now) {
  const ready = releases.filter(({ version, date }) =>
    Date.parse(date) <= now.getTime() - COOLDOWN_DAYS * 86_400_000 && compareVersions(version, pin.version) > 0);
  if (ready.length === 0) {
    return null;
  }
  const { version, date } = ready.reduce((best, release) =>
    (compareVersions(release.version, best.version) > 0 ? release : best));
  return { folder: pin.folder, repository: pin.repository, pinned: pin.version, newest: version, date };
}

// The title and label of the one issue that reports moved upstreams.
export const ISSUE_TITLE = 'Update the vendored files';
export const ISSUE_LABEL = 'vendor-update';

// The comment left on each open issue when every vendored folder is current.
export const CLOSE_COMMENT = `Every vendored folder is current: the emulator and the ROMs are on their upstreams' newest commits, and NCode Brand is on its newest release at least ${COOLDOWN_DAYS} days old, so this issue is done. The vendor-updates workflow opens a new one when a folder falls behind again.`;

// The issue's body for the array movedUpstreams returns and the releaseUpdate result (or null). It holds only
// validated SHAs, versions, dates and links, and no text an upstream wrote.
export function issueBody(moved, release = null) {
  const bullets = moved.map(({ folder, repository, pinned, newest, date }) =>
    `- \`${folder}\`: ${repository} is at \`${newest.slice(0, 7)}\`, committed ${date.slice(0, 10)}, and the pin is ` +
    `\`${pinned.slice(0, 7)}\`: <https://github.com/${repository}/compare/${pinned}...${newest}>. ` +
    `It can be taken from ${readyOn(date)}, ${COOLDOWN_DAYS} days after its commit.`);
  const lines = [
    'A vendored folder is behind its upstream. Dependabot reads no vendored copy, so every Monday the vendor-updates ' +
      'workflow compares each commit `tools/vendor.mjs` pins with its upstream\'s newest commit (ADR-1007, ' +
      `ADR-1008), and the NCode Brand release \`${BRAND_LOCK}\` pins with its newest release at least ` +
      `${COOLDOWN_DAYS} days old (ADR-1012).`,
    '',
    ...bullets,
  ];
  if (release !== null) {
    lines.push(
      `- \`${release.folder}\`: ${release.repository} has release \`${release.newest}\`, published ` +
        `${release.date.slice(0, 10)}, and \`${BRAND_LOCK}\` pins \`${release.pinned}\`: ` +
        `<https://github.com/${release.repository}/releases/tag/v${release.newest}>. ` +
        `It is at least ${COOLDOWN_DAYS} days old, so it can be taken now.`,
    );
  }
  if (moved.length > 0) {
    lines.push(
      '',
      `To update \`vendor/vc64web\` or \`vendor/open-roms\`, once its new commit is ${COOLDOWN_DAYS} days old ` +
        '(the template\'s ADR-0009):',
      '',
      '1. Set the source\'s `commit` in `SOURCES` in `tools/vendor.mjs` to the new commit; for `vendor/vc64web`, also ' +
        'set the `vc64web/virtualc64web` commit its build came from.',
      '2. Run `node tools/vendor.mjs fetch`, and name the new commits and their dates in the folder\'s `README.md`.',
      '3. Run `./build/build.ps1` and `./build/test.ps1`, and play both versions in a browser before the update lands.',
    );
  }
  if (release !== null) {
    lines.push(
      '',
      `To update \`${release.folder}\`:`,
      '',
      `1. Run \`node vendor/brand/vendoring/vendor-brand.mjs --update ${release.newest} --lock ${BRAND_LOCK}\`, which ` +
        'needs the GitHub CLI, signed in, and name the new release in `vendor/brand/README.md`.',
      '2. Run `./build/build.ps1` and `./build/test.ps1`, and look at the web version\'s page in a browser before the ' +
        'update lands.',
    );
  }
  lines.push(
    '',
    'The vendor-updates workflow rewrites this issue each week while a folder is behind, and closes it once every ' +
      'folder is current.',
  );
  return `${lines.join('\n')}\n`;
}

// Opens the one vendor-update issue, or edits the oldest open one, while an upstream has moved or a brand release is
// ready, and closes every open one once none has. It returns the action taken and the issue's number. gh(args)
// returns gh's stdout.
export function syncIssue(repository, moved, gh, release = null) {
  if (!REPO.test(repository)) {
    throw new Error(`"${repository}" isn't a repository such as owner/repo`);
  }
  const R = ['--repo', repository];
  const open = JSON.parse(gh(['issue', 'list', ...R, '--label', ISSUE_LABEL, '--state', 'open', '--json', 'number,title,body', '--limit', '100']))
    .sort((a, b) => a.number - b.number);
  const issue = open[0];
  if (moved.length === 0 && release === null) {
    if (issue === undefined) {
      return { action: 'none', number: null };
    }
    for (const { number } of open) {
      gh(['issue', 'close', String(number), ...R, '--comment', CLOSE_COMMENT]);
    }
    return { action: 'closed', number: issue.number };
  }
  const body = issueBody(moved, release);
  if (issue !== undefined && issue.title === ISSUE_TITLE && (issue.body ?? '').replace(/\r\n/g, '\n').trimEnd() === body.trimEnd()) {
    return { action: 'unchanged', number: issue.number };
  }
  const folder = mkdtempSync(join(tmpdir(), 'vendor-updates-'));
  try {
    const file = join(folder, 'issue.md');
    writeFileSync(file, body);
    if (issue !== undefined) {
      gh(['issue', 'edit', String(issue.number), ...R, '--title', ISSUE_TITLE, '--body-file', file]);
      return { action: 'updated', number: issue.number };
    }
    const labels = JSON.parse(gh(['label', 'list', ...R, '--search', ISSUE_LABEL, '--json', 'name', '--limit', '100']));
    if (!labels.some((label) => label.name === ISSUE_LABEL)) {
      gh(['label', 'create', ISSUE_LABEL, ...R, '--description', 'A vendored folder is behind its upstream', '--color', '1D76DB']);
    }
    const created = gh(['issue', 'create', ...R, '--title', ISSUE_TITLE, '--label', ISSUE_LABEL, '--body-file', file]);
    const url = created.split('\n').map((line) => line.trim()).filter((line) => line !== '').at(-1);
    const number = Number(url.slice(url.lastIndexOf('/') + 1));
    try {
      gh(['api', '-X', 'PATCH', `repos/${repository}/issues/${number}`, '-f', 'type=Task']);
    } catch (error) {
      console.warn(`Couldn't give #${number} the type Task (${error.message}); it is filed without a type.`);
    }
    return { action: 'opened', number };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8' });

// Runs a command: it prints each pin against its upstream's newest commit, and for issue it also syncs the issue. It
// returns the exit code.
export function main(argv, env = process.env, gh = runGh, now = new Date()) {
  if (argv.length !== 1 || (argv[0] !== 'check' && argv[0] !== 'issue')) {
    console.error('Usage: node tools/vendor-updates.mjs check | issue');
    return 1;
  }
  const [command] = argv;
  if (command === 'issue' && !REPO.test(env.GITHUB_REPOSITORY ?? '')) {
    throw new Error('GITHUB_REPOSITORY must name the repository to file the issue in, such as owner/repo');
  }
  const pins = pinnedCommits();
  const newest = new Map(pins.map((pin) => [pin.repository, newestCommit(pin.repository, gh)]));
  const moved = movedUpstreams(pins, newest);
  const brand = pinnedRelease(readFileSync(join(import.meta.dirname, '..', BRAND_LOCK), 'utf8'));
  const release = releaseUpdate(brand, publishedReleases(brand.repository, gh), now);
  for (const { folder, repository, commit } of pins) {
    const latest = newest.get(repository);
    if (latest.sha === commit) {
      console.log(`${folder}: ${repository} is on the pinned commit ${commit.slice(0, 7)}`);
    } else {
      console.log(`${folder}: ${repository} is at ${latest.sha.slice(0, 7)} from ${latest.date.slice(0, 10)}; the pin is ${commit.slice(0, 7)}`);
    }
  }
  if (release === null) {
    console.log(`${brand.folder}: ${brand.repository} has no release at least ${COOLDOWN_DAYS} days old newer than the pinned ${brand.version}`);
  } else {
    console.log(`${brand.folder}: ${brand.repository} has release ${release.newest} from ${release.date.slice(0, 10)}; the lock pins ${brand.version}`);
  }
  if (command === 'check') {
    return 0;
  }
  const { action, number } = syncIssue(env.GITHUB_REPOSITORY, moved, gh, release);
  switch (action) {
    case 'opened':
      console.log(`Opened #${number}: ${ISSUE_TITLE}.`);
      break;
    case 'updated':
      console.log(`Updated #${number}: ${ISSUE_TITLE}.`);
      break;
    case 'unchanged':
      console.log(`#${number} already says this.`);
      break;
    case 'closed':
      console.log(`Closed #${number}: every pin is current.`);
      break;
    default:
      console.log('Every pin is current, and no issue is open.');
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
