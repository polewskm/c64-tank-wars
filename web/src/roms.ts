// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

// The web version's ROM profiles (ADR-1015). A profile names a ROM for each of the emulator's slots; the visitor can
// replace any slot with a file of their own, and the programs the page offers follow the slots that are filled.

import { type Program, ROM_FILES, type RomKey } from './play';
import profileData from './rom-profiles.json';

export type RomProfile = { id: string; name: string; roms: Partial<Record<RomKey, string>>; plays: readonly string[] };

export const ROM_PROFILES: readonly RomProfile[] = profileData.profiles;
export const DEFAULT_PROFILE_ID = 'open-roms';
export const OWN_PROFILE_ID = 'own';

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
