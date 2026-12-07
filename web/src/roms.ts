// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The web version's ROM profiles (ADR-1015). A profile names a ROM for each of the emulator's slots; the visitor can
// replace any slot with a file of their own, and the programs the page offers follow the slots that are filled.

import { type Program, ROM_FILES, type RomKey, STORED_ROMS, toBase64 } from './play';
import profileData from './rom-profiles.json';

export type RomProfile = { id: string; name: string; roms: Partial<Record<RomKey, string>>; plays: readonly string[] };
export type RomStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type OwnRom = { name: string; bytes: Uint8Array };
export type OwnRoms = Partial<Record<RomKey, OwnRom>>;
export type RomChoice = { profileId: string; own: Record<string, OwnRoms> };

export const ROM_PROFILES: readonly RomProfile[] = profileData.profiles;
export const DEFAULT_PROFILE_ID = 'tank-wars';
// The default before Free: Tank Wars ROMs, which a first visit stored as the chosen profile (ADR-1016).
const EARLIER_DEFAULT_ID = 'open-roms';
export const OWN_PROFILE_ID = 'own';
export const PROFILE_KEY = 'tankwars.rom-profile';
// Holds the default profile the page last met, so a change of default is seen once.
export const DEFAULT_KEY = 'tankwars.rom-default';
export const ADOPTED_NAME = 'Kept by the emulator';

// The slots each program needs: the emulator boots no program without KERNAL, BASIC and character ROMs, and a disk
// also needs the 1541's.
export const PROGRAM_NEEDS: Record<string, readonly RomKey[]> = {
  'tankwars.prg': ['kernal_rom', 'basic_rom', 'charset_rom'],
  'tankwars-basic.prg': ['kernal_rom', 'basic_rom', 'charset_rom'],
  'tankwars.d64': ['kernal_rom', 'basic_rom', 'charset_rom', 'floppy_rom'],
};

export function profileById(id: string): RomProfile {
  return ROM_PROFILES.find((profile) => profile.id === id) ?? (ROM_PROFILES[0] as RomProfile);
}

// With no slot replaced the profile offers the programs its own ROMs play; with a slot replaced it offers each program
// whose slots the profile's ROMs and the visitor's files all fill.
export function offeredPrograms(
  profile: RomProfile,
  ownSlots: readonly RomKey[],
  programs: readonly Program[],
): Program[] {
  if (ownSlots.length === 0) {
    return programs.filter((p) => profile.plays.includes(p.file));
  }
  return programs.filter((p) =>
    (PROGRAM_NEEDS[p.file] ?? []).every((slot) => profile.roms[slot] !== undefined || ownSlots.includes(slot)),
  );
}

// Replacing only one of KERNAL and BASIC pairs the visitor's ROM with the profile's other one, which may not match.
export function pairWarning(profile: RomProfile, ownSlots: readonly RomKey[]): boolean {
  const kernal = ownSlots.includes('kernal_rom');
  const basic = ownSlots.includes('basic_rom');
  return (
    (kernal && !basic && profile.roms.basic_rom !== undefined) ||
    (basic && !kernal && profile.roms.kernal_rom !== undefined)
  );
}

export function sizeProblem(slot: RomKey, bytes: Uint8Array): string | null {
  const rom = ROM_FILES.find((file) => file.key === slot);
  if (!rom || bytes.length === rom.size) {
    return null;
  }
  return `Your ${rom.label} ROM has ${bytes.length} bytes, not ${rom.size}.`;
}

export function ownRomKey(profileId: string, slot: RomKey): string {
  return `tankwars.rom.${profileId}.${slot}`;
}

export function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
}

function read(storage: RomStorage | null, key: string): string | null {
  try {
    return storage ? storage.getItem(key) : null;
  } catch {
    return null;
  }
}

// The visitor's files for a profile; a stored value that doesn't parse or has the wrong size counts as no file.
export function readOwnRoms(storage: RomStorage | null, profileId: string): OwnRoms {
  const roms: OwnRoms = {};
  for (const { key } of ROM_FILES) {
    const text = read(storage, ownRomKey(profileId, key));
    if (text === null) {
      continue;
    }
    try {
      const stored = JSON.parse(text);
      if (typeof stored?.name === 'string' && typeof stored?.base64 === 'string') {
        const bytes = fromBase64(stored.base64);
        if (sizeProblem(key, bytes) === null) {
          roms[key] = { name: stored.name, bytes };
        }
      }
    } catch {
      // A value that doesn't parse counts as no file.
    }
  }
  return roms;
}

// Keeps (or, with null, removes) the visitor's file for a slot; false when the browser refuses.
export function writeOwnRom(storage: RomStorage | null, profileId: string, slot: RomKey, rom: OwnRom | null): boolean {
  if (!storage) {
    return false;
  }
  try {
    const key = ownRomKey(profileId, slot);
    if (rom === null) {
      storage.removeItem(key);
    } else {
      storage.setItem(key, JSON.stringify({ name: rom.name, base64: toBase64(rom.bytes) }));
    }
    return true;
  } catch {
    return false;
  }
}

export function saveProfileId(storage: RomStorage | null, profileId: string): void {
  try {
    storage?.setItem(PROFILE_KEY, profileId);
  } catch {
    // The choice is kept for this visit only.
  }
}

// The chosen profile and each profile's files. A visitor with no chosen profile whose vc64web storage holds all four
// ROMs keeps them as Your own ROMs. On a visit where the default the page last met isn't the current one, a kept
// earlier default with no slot replaced becomes the current default, once; every other kept choice stays.
export function loadRomChoice(storage: RomStorage | null): RomChoice {
  const kept = read(storage, PROFILE_KEY);
  let profileId = kept !== null && ROM_PROFILES.some((profile) => profile.id === kept) ? kept : DEFAULT_PROFILE_ID;
  if (kept === null) {
    const adopted: OwnRoms = {};
    for (const { key } of ROM_FILES) {
      const text = read(storage, STORED_ROMS[key]);
      if (text === null) {
        continue;
      }
      try {
        const bytes = fromBase64(text);
        if (sizeProblem(key, bytes) === null) {
          adopted[key] = { name: ADOPTED_NAME, bytes };
        }
      } catch {
        // A value that doesn't decode counts as no ROM.
      }
    }
    if (ROM_FILES.every(({ key }) => adopted[key] !== undefined)) {
      for (const { key } of ROM_FILES) {
        writeOwnRom(storage, OWN_PROFILE_ID, key, adopted[key] ?? null);
      }
      profileId = OWN_PROFILE_ID;
    }
    saveProfileId(storage, profileId);
  }
  const met = read(storage, DEFAULT_KEY);
  if (met !== DEFAULT_PROFILE_ID) {
    if (kept === EARLIER_DEFAULT_ID && Object.keys(readOwnRoms(storage, EARLIER_DEFAULT_ID)).length === 0) {
      profileId = DEFAULT_PROFILE_ID;
      saveProfileId(storage, profileId);
    }
    try {
      storage?.setItem(DEFAULT_KEY, DEFAULT_PROFILE_ID);
    } catch {
      // The default is met again on the next visit.
    }
  }
  return { profileId, own: Object.fromEntries(ROM_PROFILES.map((p) => [p.id, readOwnRoms(storage, p.id)])) };
}
