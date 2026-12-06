// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The web version's logic. The page starts vc64web, vendored in vc64web/, in an <iframe> and hands it the ROMs and the
// program through its postMessage interface (ADR-1007, ADR-1011). Open ROMs start the assembly version; the BASIC
// version and the disk need the visitor's own Commodore ROMs (ADR-1008).

export type RomKey = 'kernal_rom' | 'basic_rom' | 'charset_rom' | 'floppy_rom';
export type Roms = Partial<Record<RomKey, Uint8Array>>;

export type Program = { path: string; file: string; label: string; roms: 'any' | 'commodore' };
export type PageConfig = { version: string; shared: string; programs: Program[] };

export const EMULATOR_CONFIG = { navbar: false, dialog_on_missing_roms: false };

export const OPEN_ROMS: Record<'kernal_rom' | 'basic_rom' | 'charset_rom', string> = {
  kernal_rom: 'kernal_generic.rom',
  basic_rom: 'basic_generic.rom',
  charset_rom: 'chargen_openroms.rom',
};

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
  { file: 'tankwars.prg', label: 'Assembly version', roms: 'any' },
  { file: 'tankwars-basic.prg', label: 'BASIC version', roms: 'commodore' },
  { file: 'tankwars.d64', label: 'Disk', roms: 'commodore' },
];

export const DISK_START =
  'await wasm_ready_after_reset();await action("500ms");' +
  "await action(`'load\"*\",8'=>Enter`);await disk_loading_finished();await action(`'run'=>Enter`);";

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

export function hasCommodoreRoms(storage: Pick<Storage, 'getItem'>, openBasicRom: Uint8Array): boolean {
  for (const name of Object.values(STORED_ROMS)) {
    if (storage.getItem(name) === null) {
      return false;
    }
  }
  return storage.getItem(STORED_ROMS.basic_rom) !== toBase64(openBasicRom);
}

export function romProblems(roms: Roms): string[] {
  const problems: string[] = [];
  for (const { key, label, size } of ROM_FILES) {
    const rom = roms[key];
    if (!rom) {
      problems.push(`Pick your ${label} ROM.`);
    } else if (rom.length !== size) {
      problems.push(`Your ${label} ROM has ${rom.length} bytes, not ${size}.`);
    }
  }
  return problems;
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
