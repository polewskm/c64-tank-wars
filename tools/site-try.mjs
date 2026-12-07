// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// Plays the built site in a real browser on its default ROM profile, Free: Tank Wars ROMs (ADR-1016):
// node tools/site-try.mjs [roms] [asm] [basic] [disk]. Each name is one check, run in that order, all four when none
// is named: roms (vc64web takes the four ROMs the page hands it, and takes them again after a reload), asm and basic
// (the program starts, seen in the emulator's sprite register), disk (the menu shows and starts the assembly version).
// It needs Chrome, Chromium or Edge, and artifacts/site, which ./build/build.ps1 writes.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser, openBrowser } from './browser.mjs';
import { listIterations } from './iterations.mjs';
import { createSiteServer } from './serve.mjs';

export const NAMES = ['roms', 'asm', 'basic', 'disk'];

// The ROM types vc64web logs and stores, and the file of the site each one is built from.
export const ROM_FILES = {
  basic_rom: 'basic.rom',
  kernal_rom: 'kernal.rom',
  char_rom: 'chargen.rom',
  vc1541_rom: 'dos1541.rom',
};

const POLL_MS = 500;

// The names to run, in the order above; all of them when argv names none.
export function parseArgs(argv) {
  for (const name of argv) {
    if (!NAMES.includes(name)) {
      throw new Error(`Usage: node tools/site-try.mjs [${NAMES.join('] [')}], not "${name}"`);
    }
  }
  return argv.length === 0 ? [...NAMES] : NAMES.filter((name) => argv.includes(name));
}

// The screen's 25 lines from its 1000 screen codes, as Machine.screenText maps them.
export function screenLines(codes) {
  const lines = [];
  for (let row = 0; row < 25; row += 1) {
    let line = '';
    for (let column = 0; column < 40; column += 1) {
      const code = codes[row * 40 + column];
      if (code === 0) line += '@';
      else if (code <= 26) line += String.fromCharCode(0x40 + code);
      else if (code >= 32 && code <= 63) line += String.fromCharCode(code);
      else line += '.';
    }
    lines.push(line.replace(/ +$/, ''));
  }
  return lines;
}

// For each ROM type, how many console lines say vc64web detected it and how many say it loaded its stored copy.
export function romLines(lines) {
  const counts = {};
  for (const type of Object.keys(ROM_FILES)) {
    counts[type] = {
      detected: lines.filter((line) => line.includes(`detected rom_type=${type}`)).length,
      stored: lines.filter((line) => line.includes(`file=${type}.bin`)).length,
    };
  }
  return counts;
}

// Whether vc64web has said that the C64's CPU or the drive's ran into an instruction that stops it.
export function jammed(lines) {
  return lines.some((line) => line.includes('CPU_JAMMED'));
}

// A check that failed: what to print first, and the screen or the console lines to print under it.
class Failed extends Error {
  constructor(message, detail) {
    super(message);
    this.detail = detail;
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Polls check() every 500 ms until it returns a truthy value, which it returns; an error counts as not there yet.
async function waitFor(page, name, waitedFor, seconds, check, detail) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    if (jammed(page.console)) {
      throw new Failed(`${name}: a CPU of the emulator jammed (vc64web logged CPU_JAMMED) `
        + `while waiting for ${waitedFor}`, await detail());
    }
    try {
      const value = await check();
      if (value) {
        return value;
      }
    } catch {
      // The page or the emulator isn't there yet.
    }
    if (Date.now() >= end) {
      throw new Failed(`${name}: timed out after ${seconds} s waiting for ${waitedFor}`, await detail());
    }
    await sleep(POLL_MS);
  }
}

const FRAME = "document.querySelector('iframe')?.contentWindow";

const peek = (page, address) => page.evaluate(
  `(() => { const w = ${FRAME}; return typeof w?.wasm_peek === 'function' ? w.wasm_peek(${address}) : -1; })()`,
);

// Waits until the page says the program plays: its status line begins with the program's label and ': playing'.
const playing = (page, name, label) => waitFor(page, name, `the page's status to begin "${label}: playing"`, 60,
  () => page.evaluate(`(document.querySelector('[role="status"]')?.textContent ?? '')`
    + `.startsWith(${JSON.stringify(`${label}: playing`)})`), () => screenDetail(page));

// Whether sprites 0 and 1, the two tanks, are on in a value read from $D015; -1, no emulator yet, is not.
export const tanksOn = (value) => value >= 0 && (value & 3) === 3;

const readScreen = async (page) => screenLines(await page.evaluate(
  `(() => { const w = ${FRAME}; const codes = []; for (let a = 0x400; a < 0x7e8; a++) { codes.push(w.wasm_peek(a)); }`
  + ' return codes; })()',
));

async function screenDetail(page) {
  try {
    return (await readScreen(page)).join('\n');
  } catch {
    return 'the screen could not be read';
  }
}

// Clicks the page's button with this text once it is there and enabled.
const click = (page, name, text) => waitFor(page, name, `an enabled button "${text}" on the page`, 60,
  () => page.evaluate(
    "(() => { const b = [...document.querySelectorAll('button')]"
    + `.find((e) => e.textContent.trim() === ${JSON.stringify(text)} && !e.disabled);`
    + ' if (!b) { return false; } b.click(); return true; })()',
  ), () => screenDetail(page));

async function storedRoms(page) {
  const types = JSON.stringify(Object.keys(ROM_FILES));
  return page.evaluate(`(() => { const w = ${FRAME}; return Object.fromEntries(${types}.map((t) => [t, `
    + 'w.localStorage.getItem(t + \'.bin\')])); })()');
}

// Waits until the frame's localStorage holds each ROM as the site has it; a time-out names the items that differ.
async function checkStored(page, site, when) {
  let differing = Object.keys(ROM_FILES);
  await waitFor(page, 'roms', `the frame's localStorage to hold the four ROMs (${when})`, 60, async () => {
    const items = await storedRoms(page);
    differing = Object.entries(ROM_FILES).filter(([type, file]) => items[type]
      !== readFileSync(join(site, 'tank-wars-roms', file)).toString('base64')).map(([type]) => type);
    return differing.length === 0;
  }, () => differing.map((type) => `${type}.bin differs from tank-wars-roms/${ROM_FILES[type]}`).join('\n'));
}

const romConsole = (page) => () => page.console.filter((line) => /rom/i.test(line)).join('\n');

async function tryRoms(page, site) {
  const name = 'roms';
  const types = Object.keys(ROM_FILES);
  const detail = romConsole(page);
  await waitFor(page, name, 'a "detected rom_type=" line for each of the four ROMs', 60,
    () => types.every((type) => romLines(page.console)[type].detected >= 1), detail);
  await checkStored(page, site, 'before the reload');
  const before = page.console.length;
  await page.reload();
  await waitFor(page, name, 'the four ROMs loaded from storage and detected again after a reload', 60, () => {
    const counts = romLines(page.console.slice(before));
    return types.every((type) => counts[type].stored >= 1 && counts[type].detected >= 2);
  }, detail);
  await checkStored(page, site, 'after the reload');
  return 'ROMs: vc64web took all four, and again after a reload';
}

async function tryAsm(page) {
  const started = Date.now();
  await playing(page, 'asm', 'Assembly version');
  await waitFor(page, 'asm', 'sprites 0 and 1 on ($D015)', 60, async () => tanksOn(await peek(page, 0xd015)),
    () => screenDetail(page));
  return `Assembly version: started after ${((Date.now() - started) / 1000).toFixed(1)} s`;
}

async function tryBasic(page) {
  const started = Date.now();
  await click(page, 'basic', 'BASIC version');
  await playing(page, 'basic', 'BASIC version');
  await waitFor(page, 'basic', 'sprites 0 and 1 on, and no other ($D015 is 3)', 150,
    async () => (await peek(page, 0xd015)) === 3, () => screenDetail(page));
  return `BASIC version: started after ${((Date.now() - started) / 1000).toFixed(1)} s`;
}

async function tryDisk(page) {
  const started = Date.now();
  await click(page, 'disk', 'Disk');
  await playing(page, 'disk', 'Disk');
  await waitFor(page, 'disk', 'the menu (TANK WARS and 6502 ASSEMBLY) on the screen', 120, async () => {
    const text = (await readScreen(page)).join('\n');
    return text.includes('TANK WARS') && text.includes('6502 ASSEMBLY');
  }, () => screenDetail(page));
  await page.evaluate(`(() => { const w = ${FRAME}; w.wasm_poke(631, 13); w.wasm_poke(198, 1); })()`);
  await waitFor(page, 'disk', 'sprites 0 and 1 on after the menu picked the assembly version', 120,
    async () => tanksOn(await peek(page, 0xd015)), () => screenDetail(page));
  return `Disk: the menu started the assembly version after ${((Date.now() - started) / 1000).toFixed(1)} s`;
}

const TRIES = { roms: tryRoms, asm: tryAsm, basic: tryBasic, disk: tryDisk };

async function main(argv) {
  const names = parseArgs(argv);
  const root = join(import.meta.dirname, '..');
  const site = join(root, 'artifacts', 'site');
  const newest = listIterations(root).at(-1);
  if (!newest) {
    throw new Error('src/ holds no version folder');
  }
  const browserPath = findBrowser();
  if (!browserPath) {
    console.error('node tools/site-try.mjs needs Chrome, Chromium or Edge: install one, '
      + 'or set TANKWARS_CHROME to its path.');
    return 1;
  }
  const server = createSiteServer(site);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const browser = await openBrowser(browserPath);
  const url = `http://127.0.0.1:${server.address().port}/${newest.name}/`;
  try {
    for (const name of names) {
      const page = await browser.open(url);
      try {
        console.log(await TRIES[name](page, site));
      } catch (error) {
        if (!(error instanceof Failed)) {
          throw error;
        }
        console.error(error.message);
        console.error(error.detail);
        return 1;
      } finally {
        await page.close().catch(() => {});
      }
    }
    return 0;
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
