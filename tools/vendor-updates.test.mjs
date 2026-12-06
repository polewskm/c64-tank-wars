// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { SOURCES } from './vendor.mjs';
import {
  CLOSE_COMMENT, ISSUE_TITLE, WATCHED, compareVersions, issueBody, main, movedUpstreams, newestCommit, pinnedCommits,
  pinnedRelease, publishedReleases, readyOn, releaseUpdate, syncIssue,
} from './vendor-updates.mjs';

// A fake gh: answers each call from answers, keyed by its first two arguments, such as 'issue list' (a string, or a
// function of the args), records every call's args, and reads the file each --body-file names into bodies.
function fakeGh(answers) {
  const calls = [];
  const bodies = [];
  const gh = (args) => {
    calls.push(args);
    const at = args.indexOf('--body-file');
    if (at !== -1) bodies.push(readFileSync(args[at + 1], 'utf8'));
    const answer = answers[`${args[0]} ${args[1]}`];
    return typeof answer === 'function' ? answer(args) : (answer ?? '');
  };
  return { gh, calls, bodies };
}

const pins = [
  { folder: 'vendor/a', repository: 'o/a', commit: 'a1' },
  { folder: 'vendor/b', repository: 'o/b', commit: 'b1' },
];

test('pinnedCommits reads the commits tools/vendor.mjs pins for the emulator and the ROMs', () => {
  const expected = WATCHED.map((repository) => {
    const { folder, commit } = SOURCES.find((source) => source.repository === repository);
    return { folder, repository, commit };
  });
  assert.equal(expected.length, 2);
  assert.deepEqual(pinnedCommits(), expected);
});

test('pinnedCommits refuses a repository tools/vendor.mjs does not pin', () => {
  assert.throws(() => pinnedCommits(SOURCES, ['o/r']), /pins no o\/r/);
});

test('movedUpstreams lists only the upstreams whose newest commit differs from the pin', () => {
  const newest = new Map([
    ['o/a', { sha: 'a1', date: '2026-01-01T00:00:00Z' }],
    ['o/b', { sha: 'b2', date: '2026-02-03T04:05:06Z' }],
  ]);
  assert.deepEqual(movedUpstreams(pins, newest), [
    { folder: 'vendor/b', repository: 'o/b', pinned: 'b1', newest: 'b2', date: '2026-02-03T04:05:06Z' },
  ]);
  assert.deepEqual(movedUpstreams(pins, new Map([
    ['o/a', { sha: 'a1', date: '2026-01-01T00:00:00Z' }],
    ['o/b', { sha: 'b1', date: '2026-01-01T00:00:00Z' }],
  ])), []);
});

test('movedUpstreams refuses a pin with no newest commit', () => {
  const newest = new Map([['o/a', { sha: 'a1', date: '2026-01-01T00:00:00Z' }]]);
  assert.throws(() => movedUpstreams(pins, newest), /no newest commit for o\/b/);
});

test('newestCommit asks gh for the default branch\'s newest commit', () => {
  const sha = 'abcdef0' + '1'.repeat(33);
  const { gh, calls } = fakeGh({ 'api repos/o/a/commits/HEAD': JSON.stringify({ sha, date: '2026-12-01T10:00:00Z' }) });
  assert.deepEqual(newestCommit('o/a', gh), { sha, date: '2026-12-01T10:00:00Z' });
  assert.deepEqual(calls, [['api', 'repos/o/a/commits/HEAD', '--jq', '{sha: .sha, date: .commit.committer.date}']]);
});

test('newestCommit refuses an answer without a commit SHA and date', () => {
  const { gh } = fakeGh({ 'api repos/o/a/commits/HEAD': '{"sha":"x","date":null}' });
  assert.throws(() => newestCommit('o/a', gh), /no commit SHA and date/);
});

test('readyOn is the day three days after the commit, in UTC', () => {
  assert.equal(readyOn('2026-12-01T23:30:00Z'), '2026-12-04');
});

test('pinnedRelease reads the version vendor/brand/brand.lock.json pins', () => {
  const lockText = readFileSync(join(import.meta.dirname, '..', 'vendor', 'brand', 'brand.lock.json'), 'utf8');
  assert.deepEqual(pinnedRelease(lockText), {
    folder: 'vendor/brand',
    repository: 'NCodeGroup/brand',
    version: JSON.parse(lockText).version,
  });
});

test('pinnedRelease refuses a lock without a version such as 1.2.3', () => {
  assert.throws(() => pinnedRelease('{}'), /pins no version such as 1\.2\.3/);
  assert.throws(() => pinnedRelease('{"version":"v1"}'), /pins no version such as 1\.2\.3/);
});

test('compareVersions orders versions by number', () => {
  assert.ok(compareVersions('0.15.0', '0.14.0') > 0);
  assert.ok(compareVersions('0.9.0', '0.10.0') < 0);
  assert.equal(compareVersions('1.2.3', '1.2.3'), 0);
});

test('publishedReleases asks gh for the releases and keeps only published v1.2.3 ones', () => {
  const { gh, calls } = fakeGh({
    'api repos/o/a/releases?per_page=100': JSON.stringify([
      { tag: 'v0.16.0', date: '2026-12-04T10:00:00Z', draft: true, prerelease: false },
      { tag: 'v0.15.0', date: '2026-12-01T10:00:00Z', draft: false, prerelease: false },
      { tag: 'v0.15.0-rc1', date: '2026-11-20T10:00:00Z', draft: false, prerelease: true },
      { tag: 'nightly', date: '2026-11-19T10:00:00Z', draft: false, prerelease: false },
      { tag: '1.0.0', date: '2026-11-18T10:00:00Z', draft: false, prerelease: false },
      { tag: 'v0.14.0', date: '2026-11-01T00:00:00Z', draft: false, prerelease: false },
    ]),
  });
  assert.deepEqual(publishedReleases('o/a', gh), [
    { version: '0.15.0', date: '2026-12-01T10:00:00Z' },
    { version: '0.14.0', date: '2026-11-01T00:00:00Z' },
  ]);
  assert.deepEqual(calls, [[
    'api',
    'repos/o/a/releases?per_page=100',
    '--jq',
    '[.[] | {tag: .tag_name, date: .published_at, draft: .draft, prerelease: .prerelease}]',
  ]]);
});

test('publishedReleases refuses an answer that is not a list or a release without a date', () => {
  const notList = fakeGh({ 'api repos/o/a/releases?per_page=100': '{}' });
  assert.throws(() => publishedReleases('o/a', notList.gh), /releases is not a list/);
  const noDate = fakeGh({
    'api repos/o/a/releases?per_page=100': '[{"tag":"v1.0.0","date":null,"draft":false,"prerelease":false}]',
  });
  assert.throws(() => publishedReleases('o/a', noDate.gh), /release v1\.0\.0 has no publication date/);
});

test('releaseUpdate takes the newest release at least three days old that is newer than the pin', () => {
  const pin = { folder: 'vendor/brand', repository: 'NCodeGroup/brand', version: '0.14.0' };
  const releases = [
    { version: '0.16.0', date: '2026-12-04T10:00:00Z' },
    { version: '0.15.0', date: '2026-12-01T10:00:00Z' },
    { version: '0.13.1', date: '2026-11-01T00:00:00Z' },
  ];
  assert.deepEqual(releaseUpdate(pin, releases, new Date('2026-12-05T00:00:00Z')), {
    folder: 'vendor/brand',
    repository: 'NCodeGroup/brand',
    pinned: '0.14.0',
    newest: '0.15.0',
    date: '2026-12-01T10:00:00Z',
  });
  assert.equal(releaseUpdate(pin, releases, new Date('2026-12-07T10:00:00Z')).newest, '0.16.0');
});

test('releaseUpdate is null when no such release is newer than the pin', () => {
  const pin = { folder: 'vendor/brand', repository: 'NCodeGroup/brand', version: '0.14.0' };
  assert.equal(releaseUpdate(pin, [], new Date('2026-12-05T00:00:00Z')), null);
  assert.equal(releaseUpdate(pin, [
    { version: '0.14.0', date: '2026-11-01T00:00:00Z' },
    { version: '0.13.0', date: '2026-10-01T00:00:00Z' },
    { version: '0.15.0', date: '2026-12-04T10:00:00Z' },
  ], new Date('2026-12-05T00:00:00Z')), null);
});

test('issueBody lists each moved upstream with its compare link and the day it can be taken', () => {
  const moved = [{
    folder: 'vendor/vc64web',
    repository: 'vc64web/vc64web.github.io',
    pinned: '3fd3ee2055d5a97dc6055817d09a24ccf9200e8e',
    newest: 'abcdef0' + '1'.repeat(33),
    date: '2026-12-01T10:00:00Z',
  }];
  const expected = [
    'A vendored folder is behind its upstream. Dependabot reads no vendored copy, so every Monday the vendor-updates workflow compares each commit `tools/vendor.mjs` pins with its upstream\'s newest commit (ADR-1007, ADR-1008), and the NCode Brand release `vendor/brand/brand.lock.json` pins with its newest release at least 3 days old (ADR-1012).',
    '',
    '- `vendor/vc64web`: vc64web/vc64web.github.io is at `abcdef0`, committed 2026-12-01, and the pin is `3fd3ee2`: <https://github.com/vc64web/vc64web.github.io/compare/3fd3ee2055d5a97dc6055817d09a24ccf9200e8e...abcdef0111111111111111111111111111111111>. It can be taken from 2026-12-04, 3 days after its commit.',
    '',
    'To update `vendor/vc64web` or `vendor/open-roms`, once its new commit is 3 days old (the template\'s ADR-0009):',
    '',
    '1. Set the source\'s `commit` in `SOURCES` in `tools/vendor.mjs` to the new commit; for `vendor/vc64web`, also set the `vc64web/virtualc64web` commit its build came from.',
    '2. Run `node tools/vendor.mjs fetch`, and name the new commits and their dates in the folder\'s `README.md`.',
    '3. Run `./build/build.ps1` and `./build/test.ps1`, and play both versions in a browser before the update lands.',
    '',
    'The vendor-updates workflow rewrites this issue each week while a folder is behind, and closes it once every folder is current.',
  ].join('\n') + '\n';
  assert.equal(issueBody(moved), expected);
});

const brandRelease = {
  folder: 'vendor/brand',
  repository: 'NCodeGroup/brand',
  pinned: '0.14.0',
  newest: '0.15.0',
  date: '2026-12-01T10:00:00Z',
};

test('issueBody names a brand release with its link and how to take it', () => {
  const expected = [
    'A vendored folder is behind its upstream. Dependabot reads no vendored copy, so every Monday the vendor-updates workflow compares each commit `tools/vendor.mjs` pins with its upstream\'s newest commit (ADR-1007, ADR-1008), and the NCode Brand release `vendor/brand/brand.lock.json` pins with its newest release at least 3 days old (ADR-1012).',
    '',
    '- `vendor/brand`: NCodeGroup/brand has release `0.15.0`, published 2026-12-01, and `vendor/brand/brand.lock.json` pins `0.14.0`: <https://github.com/NCodeGroup/brand/releases/tag/v0.15.0>. It is at least 3 days old, so it can be taken now.',
    '',
    'To update `vendor/brand`:',
    '',
    '1. Run `node vendor/brand/vendoring/vendor-brand.mjs --update 0.15.0 --lock vendor/brand/brand.lock.json`, which needs the GitHub CLI, signed in, and name the new release in `vendor/brand/README.md`.',
    '2. Run `./build/build.ps1` and `./build/test.ps1`, and look at the web version\'s page in a browser before the update lands.',
    '',
    'The vendor-updates workflow rewrites this issue each week while a folder is behind, and closes it once every folder is current.',
  ].join('\n') + '\n';
  assert.equal(issueBody([], brandRelease), expected);
});

test('issueBody lists the moved upstreams before the brand release, each with its own update steps', () => {
  const body = issueBody(romsMoved, brandRelease);
  const bullets = body.split('\n').filter((line) => line.startsWith('- `'));
  assert.equal(bullets.length, 2);
  assert.match(bullets[0], /^- `vendor\/open-roms`/);
  assert.match(bullets[1], /^- `vendor\/brand`/);
  const vc64web = body.indexOf('To update `vendor/vc64web` or `vendor/open-roms`');
  const brand = body.indexOf('To update `vendor/brand`:');
  assert.ok(vc64web !== -1 && brand !== -1);
  assert.ok(vc64web < brand);
});

test('issueBody puts one bullet per moved upstream, in order', () => {
  const moved = [
    { folder: 'vendor/vc64web', repository: 'o/a', pinned: 'a1'.repeat(20), newest: 'a2'.repeat(20), date: '2026-12-01T10:00:00Z' },
    { folder: 'vendor/open-roms', repository: 'o/b', pinned: 'b1'.repeat(20), newest: 'b2'.repeat(20), date: '2026-12-02T10:00:00Z' },
  ];
  const bullets = issueBody(moved).split('\n').filter((line) => line.startsWith('- `'));
  assert.equal(bullets.length, 2);
  assert.match(bullets[0], /^- `vendor\/vc64web`/);
  assert.match(bullets[1], /^- `vendor\/open-roms`/);
});

const romsMoved = [{
  folder: 'vendor/open-roms',
  repository: 'MEGA65/open-roms',
  pinned: 'c1'.repeat(20),
  newest: 'd2'.repeat(20),
  date: '2026-12-02T10:00:00Z',
}];

test('syncIssue opens an issue with its label and the type Task when none is open', () => {
  const { gh, calls, bodies } = fakeGh({
    'issue list': '[]',
    'label list': '[]',
    'issue create': 'https://github.com/o/r/issues/7\n',
  });
  assert.deepEqual(syncIssue('o/r', romsMoved, gh), { action: 'opened', number: 7 });
  assert.deepEqual(calls.map((args) => `${args[0]} ${args[1]}`), ['issue list', 'label list', 'label create', 'issue create', 'api -X']);
  assert.equal(bodies[0], issueBody(romsMoved));
});

test('syncIssue opens the issue even when GitHub refuses its type', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  const { gh, calls } = fakeGh({
    'issue list': '[]',
    'label list': '[{"name":"vendor-update"}]',
    'issue create': 'https://github.com/o/r/issues/7\n',
    'api -X': () => { throw new Error('Validation Failed'); },
  });
  assert.deepEqual(syncIssue('o/r', romsMoved, gh), { action: 'opened', number: 7 });
  assert.deepEqual(calls.map((args) => `${args[0]} ${args[1]}`), ['issue list', 'label list', 'issue create', 'api -X']);
  assert.equal(warn.mock.callCount(), 1);
});

test('syncIssue edits the oldest open issue when its text is out of date', () => {
  const { gh, calls, bodies } = fakeGh({
    'issue list': JSON.stringify([
      { number: 9, title: 'Old', body: 'old' },
      { number: 4, title: 'Old', body: 'old' },
    ]),
  });
  assert.deepEqual(syncIssue('o/r', romsMoved, gh), { action: 'updated', number: 4 });
  const edit = calls.find((args) => args[0] === 'issue' && args[1] === 'edit');
  assert.equal(edit[2], '4');
  assert.equal(bodies[0], issueBody(romsMoved));
});

test('syncIssue leaves an issue that already says the same alone', () => {
  const { gh, calls } = fakeGh({
    'issue list': JSON.stringify([{ number: 4, title: ISSUE_TITLE, body: issueBody(romsMoved) }]),
  });
  assert.deepEqual(syncIssue('o/r', romsMoved, gh), { action: 'unchanged', number: 4 });
  assert.deepEqual(calls.map((args) => `${args[0]} ${args[1]}`), ['issue list']);
});

test('syncIssue opens the issue when only the brand release is behind', () => {
  const { gh, bodies } = fakeGh({
    'issue list': '[]',
    'label list': '[{"name":"vendor-update"}]',
    'issue create': 'https://github.com/o/r/issues/7\n',
  });
  assert.deepEqual(syncIssue('o/r', [], gh, brandRelease), { action: 'opened', number: 7 });
  assert.equal(bodies[0], issueBody([], brandRelease));
});

test('syncIssue refuses a repository that is not owner/repo', () => {
  const { gh, calls } = fakeGh({});
  assert.throws(() => syncIssue('not a repo', romsMoved, gh), /isn't a repository such as owner\/repo/);
  assert.deepEqual(calls, []);
});

test('syncIssue closes every open issue once every pin is current', () => {
  const { gh, calls } = fakeGh({
    'issue list': JSON.stringify([
      { number: 5, title: 'Update the vendored emulator and ROMs', body: 'x' },
      { number: 3, title: 'Update the vendored emulator and ROMs', body: 'x' },
    ]),
  });
  assert.deepEqual(syncIssue('o/r', [], gh), { action: 'closed', number: 3 });
  const closes = calls.filter((args) => args[0] === 'issue' && args[1] === 'close');
  assert.deepEqual(closes.map((args) => args[2]), ['3', '5']);
  assert.deepEqual(closes[0], ['issue', 'close', '3', '--repo', 'o/r', '--comment', CLOSE_COMMENT]);
});

test('syncIssue does nothing when every pin is current and no issue is open', () => {
  const { gh, calls } = fakeGh({ 'issue list': '[]' });
  assert.deepEqual(syncIssue('o/r', [], gh), { action: 'none', number: null });
  assert.deepEqual(calls.map((args) => `${args[0]} ${args[1]}`), ['issue list']);
});

// The real lock's pinned version.
const pinnedVersion = pinnedRelease(readFileSync(join(import.meta.dirname, '..', 'vendor', 'brand', 'brand.lock.json'), 'utf8')).version;

// A fake gh for main: each watched repository's newest commit is its pin, except that the first one's is another
// commit unless moveFirst is false, and brand's releases are the given ones and the release the lock pins.
function upstreamAnswers({ moveFirst = true, releases = [] } = {}) {
  const answers = {};
  pinnedCommits().forEach(({ repository, commit }, index) => {
    const sha = index === 0 && moveFirst ? 'e'.repeat(40) : commit;
    answers[`api repos/${repository}/commits/HEAD`] = JSON.stringify({ sha, date: '2026-12-01T10:00:00Z' });
  });
  answers['api repos/NCodeGroup/brand/releases?per_page=100'] = JSON.stringify([
    ...releases,
    { tag: `v${pinnedVersion}`, date: '2026-11-01T00:00:00Z', draft: false, prerelease: false },
  ]);
  return answers;
}

test('main prints the usage and fails without a command', (t) => {
  const error = t.mock.method(console, 'error', () => {});
  const { gh, calls } = fakeGh({});
  assert.equal(main([], {}, gh), 1);
  assert.equal(error.mock.callCount(), 1);
  assert.deepEqual(calls, []);
});

test('main check prints each pin and files nothing', (t) => {
  const log = t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  const { gh, calls } = fakeGh(upstreamAnswers());
  assert.equal(main(['check'], {}, gh), 0);
  assert.ok(calls.every((args) => args[0] === 'api'));
  const lines = log.mock.calls.map((call) => call.arguments[0]);
  assert.ok(lines.some((line) => line.startsWith('vendor/open-roms: MEGA65/open-roms is on the pinned commit')));
  assert.ok(lines.some((line) => line.startsWith('vendor/vc64web: vc64web/vc64web.github.io is at eeeeeee from 2026-12-01; the pin is ')));
  assert.ok(lines.some((line) => line.includes('has no release at least 3 days old newer than the pinned')));
});

test('main check names the brand release a pin is behind', (t) => {
  const log = t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  const release = { tag: 'v99.0.0', date: '2026-12-01T10:00:00Z', draft: false, prerelease: false };
  const { gh, calls } = fakeGh(upstreamAnswers({ releases: [release] }));
  assert.equal(main(['check'], {}, gh, new Date('2026-12-10T00:00:00Z')), 0);
  assert.ok(calls.every((args) => args[0] === 'api'));
  const lines = log.mock.calls.map((call) => call.arguments[0]);
  assert.ok(lines.includes(`vendor/brand: NCodeGroup/brand has release 99.0.0 from 2026-12-01; the lock pins ${pinnedVersion}`));
});

test('main issue refuses to run without GITHUB_REPOSITORY', (t) => {
  t.mock.method(console, 'log', () => {});
  const { gh, calls } = fakeGh(upstreamAnswers());
  assert.throws(() => main(['issue'], {}, gh), /GITHUB_REPOSITORY/);
  assert.deepEqual(calls, []);
});

test('main issue files the issue in GITHUB_REPOSITORY', (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const { gh, calls } = fakeGh({
    ...upstreamAnswers(),
    'issue list': '[]',
    'label list': '[{"name":"vendor-update"}]',
    'issue create': 'https://github.com/o/r/issues/7\n',
  });
  assert.equal(main(['issue'], { GITHUB_REPOSITORY: 'o/r' }, gh), 0);
  const create = calls.find((args) => args[0] === 'issue' && args[1] === 'create');
  assert.ok(create);
  assert.deepEqual(create.slice(2, 4), ['--repo', 'o/r']);
});

test('main issue files the issue when only the brand release is behind', (t) => {
  t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'warn', () => {});
  const release = { tag: 'v99.0.0', date: '2026-12-01T10:00:00Z', draft: false, prerelease: false };
  const { gh, calls, bodies } = fakeGh({
    ...upstreamAnswers({ moveFirst: false, releases: [release] }),
    'issue list': '[]',
    'label list': '[{"name":"vendor-update"}]',
    'issue create': 'https://github.com/o/r/issues/7\n',
  });
  assert.equal(main(['issue'], { GITHUB_REPOSITORY: 'o/r' }, gh, new Date('2026-12-10T00:00:00Z')), 0);
  assert.equal(calls.filter((args) => args[0] === 'issue' && args[1] === 'create').length, 1);
  assert.equal(bodies.length, 1);
  assert.ok(bodies[0].includes('`vendor/brand`'));
  assert.ok(!bodies[0].includes('vendor/vc64web'));
});
