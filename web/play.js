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

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Fetching ${url} failed: ${response.status}`);
  }
  return new Uint8Array(await response.arrayBuffer());
}

export async function start(document, window) {
  const shared = document.body.dataset.shared;
  const buttons = [...document.querySelectorAll('button[data-file]')];
  const status = document.getElementById('status');
  const screen = document.getElementById('screen');
  const romsForm = document.getElementById('roms');
  const useRoms = document.getElementById('use-roms');

  const openRoms = {};
  for (const [key, name] of Object.entries(OPEN_ROMS)) {
    openRoms[key] = await fetchBytes(`${shared}open-roms/${name}`);
  }

  let commodore;
  try {
    commodore = hasCommodoreRoms(window.localStorage, openRoms.basic_rom);
  } catch {
    commodore = false;
  }

  function render() {
    for (const button of buttons) {
      button.disabled = button.dataset.roms === 'commodore' && !commodore;
    }
    romsForm.hidden = commodore;
  }

  let pending = null;
  let poll = null;

  window.addEventListener('message', (event) => {
    if (!pending || event.source !== pending.frame.contentWindow || event.data?.msg !== 'render_run_state') {
      return;
    }
    clearInterval(poll);
    const { frame, message, fileName, label } = pending;
    frame.contentWindow.postMessage(message, window.location.origin);
    if (fileName.endsWith('.d64')) {
      frame.contentWindow.postMessage({ cmd: 'script', script: DISK_START }, window.location.origin);
    }
    frame.focus();
    status.textContent = `${label}: playing. Click the screen if your keys don't reach it.`;
    pending = null;
  });

  async function play(button, roms) {
    const fileName = button.dataset.file.split('/').pop();
    const bytes = await fetchBytes(button.dataset.file);
    const message = loadMessage(bytes, fileName, roms ?? (commodore ? {} : openRoms));
    clearInterval(poll);
    const frame = document.createElement('iframe');
    frame.title = 'C64 emulator';
    frame.src = emulatorUrl(shared, fileName);
    screen.replaceChildren(frame);
    const label = button.textContent;
    pending = { frame, message, fileName, label };
    poll = setInterval(() => frame.contentWindow?.postMessage('poll_state', window.location.origin), 300);
    for (const other of buttons) {
      other.setAttribute('aria-pressed', String(other === button));
    }
    status.textContent = `${label}: starting…`;
  }

  for (const button of buttons) {
    button.addEventListener('click', () => play(button));
  }

  useRoms.addEventListener('click', async () => {
    const roms = {};
    for (const { key } of ROM_FILES) {
      const file = romsForm.querySelector(`input[name="${key}"]`)?.files[0];
      if (file) {
        roms[key] = new Uint8Array(await file.arrayBuffer());
      }
    }
    const problems = romProblems(roms);
    if (problems.length > 0) {
      status.textContent = problems.join(' ');
      return;
    }
    commodore = true;
    render();
    await play(buttons.find((button) => button.dataset.roms === 'commodore'), roms);
  });

  render();
  await play(buttons[0]);
}

if (typeof document !== 'undefined') {
  start(document, window).catch((error) => {
    const status = document.getElementById('status');
    if (status) {
      status.textContent = `The web version couldn't start: ${error.message}`;
    }
  });
}
