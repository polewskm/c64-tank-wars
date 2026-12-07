// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The web version's logic. The page starts vc64web, vendored in vc64web/, in an <iframe> and hands it the ROMs and the
// program through its postMessage interface (ADR-1007, ADR-1011). The ROMs come from the visitor's ROM profile
// (ADR-1015, roms.ts).

export type RomKey = 'kernal_rom' | 'basic_rom' | 'charset_rom' | 'floppy_rom';
export type Roms = Partial<Record<RomKey, Uint8Array>>;

export type Program = { path: string; file: string; label: string };
export type PageConfig = { version: string; shared: string; programs: Program[] };

export const EMULATOR_CONFIG = { navbar: false, dialog_on_missing_roms: false };

// vc64web keeps each ROM it is given in localStorage, base64-encoded, under these names.
export const STORED_ROMS: Record<RomKey, string> = {
  kernal_rom: 'kernal_rom.bin',
  basic_rom: 'basic_rom.bin',
  charset_rom: 'char_rom.bin',
  floppy_rom: 'vc1541_rom.bin',
};

export const ROM_FILES: readonly { key: RomKey; label: string; field: string; size: number }[] = [
  { key: 'kernal_rom', label: 'KERNAL', field: 'KERNAL (8192 bytes)', size: 8192 },
  { key: 'basic_rom', label: 'BASIC', field: 'BASIC (8192 bytes)', size: 8192 },
  { key: 'charset_rom', label: 'character', field: 'Character (4096 bytes)', size: 4096 },
  { key: 'floppy_rom', label: '1541', field: '1541 drive (16384 bytes)', size: 16384 },
];

// The programs a version folder can have, in the order the page offers them.
export const PROGRAMS: readonly Omit<Program, 'path'>[] = [
  { file: 'tankwars.prg', label: 'Assembly version' },
  { file: 'tankwars-basic.prg', label: 'BASIC version' },
  { file: 'tankwars.d64', label: 'Disk' },
];

// The script types LOAD"*",8, waits until BASIC's end-of-program pointer at $2D/$2E moves, for up to a minute, and
// types RUN. It doesn't use the emulator's disk_loading_finished(), which counts bus activity a DOS need not show.
export const DISK_START =
  'await wasm_ready_after_reset();await action("500ms");' +
  'const top=()=>wasm_peek(45)+256*wasm_peek(46);const empty=top();' +
  'await action(`\'load"*",8\'=>Enter`);' +
  'for(let i=0;i<600&&top()===empty;i++){await sleep(100);}' +
  'if(top()!==empty){await action("500ms");await action(`\'run\'=>Enter`);}';

// The page's settings, which tools/site-build.mjs writes on its root element: data-version, data-shared (the path
// from the page to the site's root) and data-programs (the paths of the folder's programs, separated by spaces).
export function readPageConfig(data: DOMStringMap): PageConfig {
  const programs = (data.programs ?? '')
    .split(' ')
    .filter((path) => path !== '')
    .map((path) => {
      const file = path.slice(path.lastIndexOf('/') + 1);
      const program = PROGRAMS.find((p) => p.file === file);
      if (!program) {
        throw new Error(`The page names ${path}, which isn't one of the game's programs.`);
      }
      return { ...program, path };
    });
  return { version: data.version ?? '', shared: data.shared ?? '', programs };
}

export function emulatorUrl(shared: string, fileName: string): string {
  const config = fileName.endsWith('.d64') ? { ...EMULATOR_CONFIG, dialog_on_disk: false } : EMULATOR_CONFIG;
  return `${shared}vc64web/index.html#${encodeURIComponent(JSON.stringify(config))}`;
}

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export type LoadMessage = Roms & { cmd: 'load'; file: Uint8Array; file_name: string };

export function loadMessage(file: Uint8Array, fileName: string, roms: Roms): LoadMessage {
  return { cmd: 'load', ...roms, file, file_name: fileName };
}

export async function fetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Fetching ${url} failed: ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
