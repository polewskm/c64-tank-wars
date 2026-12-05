// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The web version's page. It starts vc64web, vendored in vc64web/, in an <iframe> and hands it the ROMs and the
// program through its postMessage interface (ADR-1007, ADR-1011). Open ROMs start the assembly version; the BASIC
// version and the disk need the visitor's own Commodore ROMs (ADR-1008).

export const EMULATOR_CONFIG = { navbar: false, dialog_on_missing_roms: false };

export const OPEN_ROMS = {
  kernal_rom: 'kernal_generic.rom',
  basic_rom: 'basic_generic.rom',
  charset_rom: 'chargen_openroms.rom',
};

// vc64web keeps each ROM it is given in localStorage, base64-encoded, under these names.
export const STORED_ROMS = {
  kernal_rom: 'kernal_rom.bin',
  basic_rom: 'basic_rom.bin',
  charset_rom: 'char_rom.bin',
  floppy_rom: 'vc1541_rom.bin',
};

export const ROM_FILES = [
  { key: 'kernal_rom', label: 'KERNAL', size: 8192 },
  { key: 'basic_rom', label: 'BASIC', size: 8192 },
  { key: 'charset_rom', label: 'character', size: 4096 },
  { key: 'floppy_rom', label: '1541', size: 16384 },
];

export const DISK_START = 'await wasm_ready_after_reset();await action("500ms");' +
  'await action(`\'load"*",8\'=>Enter`);await disk_loading_finished();await action(`\'run\'=>Enter`);';

export function emulatorUrl(shared, fileName) {
  const config = { ...EMULATOR_CONFIG };
  if (fileName.endsWith('.d64')) {
    config.dialog_on_disk = false;
  }
  return `${shared}vc64web/index.html#` + encodeURIComponent(JSON.stringify(config));
}

export function toBase64(bytes) {
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

export function hasCommodoreRoms(storage, openBasicRom) {
  for (const name of Object.values(STORED_ROMS)) {
    if (storage.getItem(name) === null) {
      return false;
    }
  }
  return storage.getItem('basic_rom.bin') !== toBase64(openBasicRom);
}

export function romProblems(roms) {
  const problems = [];
  for (const { key, label, size } of ROM_FILES) {
    if (!roms[key]) {
      problems.push(`Pick your ${label} ROM.`);
    } else if (roms[key].length !== size) {
      problems.push(`Your ${label} ROM has ${roms[key].length} bytes, not ${size}.`);
    }
  }
  return problems;
}

export function loadMessage(file, fileName, roms) {
  return { cmd: 'load', ...roms, file, file_name: fileName };
}
