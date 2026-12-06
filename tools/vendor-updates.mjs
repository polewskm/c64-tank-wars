// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Finds out whether the upstreams of the vendored emulator and ROMs have newer commits than the ones tools/vendor.mjs
// pins (ADR-1007, ADR-1008). Dependabot reads no vendored copy, so a weekly workflow runs this check.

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

// The title and label of the one issue that reports moved upstreams.
export const ISSUE_TITLE = 'Update the vendored emulator and ROMs';
export const ISSUE_LABEL = 'vendor-update';

// The issue's body for the array movedUpstreams returns. It holds only validated SHAs, dates and links, and no text an
// upstream wrote.
export function issueBody(moved) {
  const bullets = moved.map(({ folder, repository, pinned, newest, date }) =>
    `- \`${folder}\`: ${repository} is at \`${newest.slice(0, 7)}\`, committed ${date.slice(0, 10)}, and the pin is ` +
    `\`${pinned.slice(0, 7)}\`: <https://github.com/${repository}/compare/${pinned}...${newest}>. ` +
    `It can be taken from ${readyOn(date)}, ${COOLDOWN_DAYS} days after its commit.`);
  const lines = [
    'An upstream of a vendored folder has a newer commit than the one `tools/vendor.mjs` pins. Dependabot reads no ' +
      'vendored copy, so the vendor-updates workflow compares each pin with its upstream\'s newest commit every Monday ' +
      '(ADR-1007, ADR-1008).',
    '',
    ...bullets,
    '',
    `To update a folder, once its new commit is ${COOLDOWN_DAYS} days old (the template's ADR-0009):`,
    '',
    '1. Set the source\'s `commit` in `SOURCES` in `tools/vendor.mjs` to the new commit; for `vendor/vc64web`, also set ' +
      'the `vc64web/virtualc64web` commit its build came from.',
    '2. Run `node tools/vendor.mjs fetch`, and name the new commits and their dates in the folder\'s `README.md`.',
    '3. Run `./build/build.ps1` and `./build/test.ps1`, and play both versions in a browser before the update lands.',
    '',
    'The vendor-updates workflow rewrites this issue each week while a pin is behind, and closes it once every pin is ' +
      'current.',
  ];
  return `${lines.join('\n')}\n`;
}
