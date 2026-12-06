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

// The UTC day, as YYYY-MM-DD, that falls COOLDOWN_DAYS days after the ISO date.
export function readyOn(date) {
  return new Date(Date.parse(date) + COOLDOWN_DAYS * 86_400_000).toISOString().slice(0, 10);
}
