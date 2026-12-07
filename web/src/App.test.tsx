// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { App, type AppProps } from './App';
import type { PadState } from './controls';
import { readPageConfig, toBase64 } from './play';
import type { RomStorage } from './roms';

const scrollIntoView = vi.fn();
// jsdom lays nothing out and has no scrollIntoView, so the tests record each call.
Element.prototype.scrollIntoView = scrollIntoView;

afterEach(() => {
  cleanup();
  scrollIntoView.mockClear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const config = readPageConfig({
  version: 'v1',
  shared: '../',
  programs: 'tankwars.prg tankwars-basic.prg tankwars.d64',
});
const openBasic = new Uint8Array(8192).fill(1);

// Answers each URL the page fetches with bytes, and records the URLs.
function fakeFetch() {
  const urls: string[] = [];
  const fetchBytes = async (url: string) => {
    urls.push(url);
    return url.endsWith('basic_generic.rom') || url.endsWith('/basic.rom') ? openBasic : new Uint8Array([url.length]);
  };
  return { urls, fetchBytes };
}

function memoryStorage(entries: Record<string, string> = {}) {
  const map = new Map(Object.entries(entries));
  const storage: RomStorage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
  return { map, storage };
}

// The storage of a visitor who chose Free: MEGA65 Open ROMs after meeting the current default.
function openRomsChoice(entries: Record<string, string> = {}) {
  return memoryStorage({ 'tankwars.rom-profile': 'open-roms', 'tankwars.rom-default': 'tank-wars', ...entries });
}

// A matchMedia that records each query and its `change` listeners, which a test calls to turn the phone.
function fakeMatchMedia() {
  const queries: string[] = [];
  const listeners: (() => void)[] = [];
  const matchMedia = (query: string) => {
    queries.push(query);
    return {
      matches: false,
      media: query,
      addEventListener: (_type: string, listener: () => void) => {
        listeners.push(listener);
      },
      removeEventListener: () => {},
    };
  };
  return { queries, listeners, matchMedia };
}

function button(name: string): HTMLButtonElement {
  return screen.getByRole('button', { name }) as HTMLButtonElement;
}

async function emulatorFrame(): Promise<HTMLIFrameElement> {
  return (await screen.findByTitle('C64 emulator')) as HTMLIFrameElement;
}

// Picks a file in a slot's file field, as the visitor does.
function pickFile(label: string, bytes: Uint8Array<ArrayBuffer>, name: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { files: [new File([bytes], name)] } });
}

async function playing(props: Partial<AppProps> = {}) {
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} {...props} />);
  const frame = await emulatorFrame();
  const emulator = frame.contentWindow as Window;
  const post = vi.spyOn(emulator, 'postMessage').mockImplementation(() => {});
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: { msg: 'render_run_state' }, source: emulator }));
  });
  return post;
}

test('the page starts the assembly version on the default profile, Free: Tank Wars ROMs', async () => {
  const { urls, fetchBytes } = fakeFetch();
  render(<App config={config} storage={null} fetchBytes={fetchBytes} />);
  const frame = await emulatorFrame();
  expect(frame.getAttribute('src')).toBe(
    `../vc64web/index.html#${encodeURIComponent('{"navbar":false,"dialog_on_missing_roms":false}')}`,
  );
  expect(urls).toEqual([
    '../tank-wars-roms/kernal.rom',
    '../tank-wars-roms/basic.rom',
    '../tank-wars-roms/chargen.rom',
    '../tank-wars-roms/dos1541.rom',
    'tankwars.prg',
  ]);
  expect(screen.getByRole('status').textContent).toBe('Assembly version: starting…');
  expect(button('Assembly version').disabled).toBe(false);
  expect(button('BASIC version').disabled).toBe(false);
  expect(button('Disk').disabled).toBe(false);
  expect((screen.getByRole('radio', { name: 'Free: Tank Wars ROMs' }) as HTMLInputElement).checked).toBe(true);
  await waitFor(() => expect(screen.getByText('Plays: Assembly version, BASIC version, Disk.')).toBeTruthy());
  expect(screen.getByRole('link', { name: 'MIT licence' }).getAttribute('href')).toBe('../LICENSE.txt');
  expect(screen.getByRole('link', { name: 'terms' }).getAttribute('href')).toBe('../brand/TRADEMARKS.md');
  expect(screen.getByRole('link', { name: 'their licence' }).getAttribute('href')).toBe(
    '../tank-wars-roms/LICENSE.txt',
  );
  expect(screen.getByRole('link', { name: 'their notices' }).getAttribute('href')).toBe(
    '../tank-wars-roms/roms/NOTICE.md',
  );
  expect(screen.getByRole('link', { name: 'their sources' }).getAttribute('href')).toBe('../imagery/README.md');
  expect(screen.getByRole('img', { name: 'A Commodore 64 home computer' })).toBeTruthy();
  expect(screen.getByText(/Commodore 64 is a trademark of its owner/)).toBeTruthy();
});

test('a visitor who chose Free: MEGA65 Open ROMs starts the assembly version on them', async () => {
  const { urls, fetchBytes } = fakeFetch();
  render(<App config={config} storage={openRomsChoice().storage} fetchBytes={fetchBytes} />);
  await emulatorFrame();
  expect(urls).toEqual([
    '../open-roms/kernal_generic.rom',
    '../open-roms/basic_generic.rom',
    '../open-roms/chargen_openroms.rom',
    'tankwars.prg',
  ]);
  expect((screen.getByRole('radio', { name: 'Free: MEGA65 Open ROMs' }) as HTMLInputElement).checked).toBe(true);
  expect(button('Assembly version').disabled).toBe(false);
  expect(button('BASIC version').disabled).toBe(true);
  expect(button('Disk').disabled).toBe(true);
});

test('the page hands the emulator the ROMs and the program once it answers', async () => {
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} />);
  const frame = await emulatorFrame();
  const emulator = frame.contentWindow as Window;
  const post = vi.spyOn(emulator, 'postMessage').mockImplementation(() => {});
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: { msg: 'render_run_state' }, source: emulator }));
  });
  expect(post).toHaveBeenCalledTimes(1);
  const [message, origin] = post.mock.calls[0] ?? [];
  expect(origin).toBe(window.location.origin);
  expect(message).toMatchObject({ cmd: 'load', file_name: 'tankwars.prg', basic_rom: openBasic });
  expect(screen.getByRole('status').textContent).toBe(
    "Assembly version: playing. Click the screen if your keys don't reach it.",
  );
});

test("choosing Your own ROMs offers nothing until the visitor's files fill the slots", async () => {
  const { map, storage } = memoryStorage();
  render(<App config={config} storage={storage} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  fireEvent.click(screen.getByRole('radio', { name: 'Your own ROMs' }));
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe('Your own ROMs: pick a ROM file for each slot below to play.'),
  );
  expect(screen.queryByTitle('C64 emulator')).toBeNull();
  expect(button('Assembly version').disabled).toBe(true);
  expect(map.get('tankwars.rom-profile')).toBe('own');
});

test('a replaced slot is kept for its profile on the next visit', async () => {
  const basic = new Uint8Array(8192).fill(6);
  const { storage } = memoryStorage({
    'tankwars.rom-profile': 'open-roms',
    'tankwars.rom.open-roms.basic_rom': JSON.stringify({ name: 'basic.bin', base64: toBase64(basic) }),
  });
  const post = await playing({ storage });
  expect(post.mock.calls[0]?.[0]).toMatchObject({
    basic_rom: basic,
    kernal_rom: new Uint8Array(['../open-roms/kernal_generic.rom'.length]),
  });
  expect(button('BASIC version').disabled).toBe(false);
  expect(screen.getByRole('group', { name: 'BASIC slot' }).textContent).toContain('basic.bin, your file');
});

test("in Your own ROMs, the programs offered follow the visitor's files, which the page hands only to the emulator", async () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const { map, storage } = memoryStorage();
  render(<App config={config} storage={storage} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  fireEvent.click(screen.getByRole('radio', { name: 'Your own ROMs' }));
  await waitFor(() => expect(screen.queryByTitle('C64 emulator')).toBeNull());
  const kernal = new Uint8Array(8192).fill(2);
  pickFile('KERNAL (8192 bytes)', kernal, 'kernal.bin');
  pickFile('BASIC (8192 bytes)', new Uint8Array(8192).fill(3), 'basic.bin');
  pickFile('Character (4096 bytes)', new Uint8Array(4096).fill(4), 'chargen.bin');
  const frame = await emulatorFrame();
  expect(button('BASIC version').disabled).toBe(false);
  expect(button('Disk').disabled).toBe(true);
  const emulator = frame.contentWindow as Window;
  const post = vi.spyOn(emulator, 'postMessage').mockImplementation(() => {});
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: { msg: 'render_run_state' }, source: emulator }));
  });
  expect(post.mock.calls[0]?.[0]).toMatchObject({ file_name: 'tankwars.prg', kernal_rom: kernal });
  expect(JSON.parse(map.get('tankwars.rom.own.kernal_rom') ?? 'null')).toEqual({
    name: 'kernal.bin',
    base64: toBase64(kernal),
  });
  expect([...map.keys()].some((key) => key.startsWith('tankwars.rom.open-roms.'))).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test("replacing one slot changes only that slot, marks it, and one click puts the profile's ROM back", async () => {
  const { map, storage } = openRomsChoice();
  render(<App config={config} storage={storage} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  const kernalSlot = screen.getByRole('group', { name: 'KERNAL slot' });
  expect(kernalSlot.textContent).toContain('kernal_generic.rom');
  pickFile('KERNAL (8192 bytes)', new Uint8Array(8192).fill(2), 'mine.bin');
  await waitFor(() => expect(kernalSlot.textContent).toContain('mine.bin, your file'));
  expect(kernalSlot.textContent).toContain('Replaced');
  expect(screen.getByRole('group', { name: 'BASIC slot' }).textContent).toContain('basic_generic.rom');
  expect([...map.keys()].filter((key) => key.startsWith('tankwars.rom.'))).toEqual([
    'tankwars.rom.open-roms.kernal_rom',
  ]);
  expect(screen.getByText(/may not work together/)).toBeTruthy();
  expect(screen.getByText(/depends on your ROMs/)).toBeTruthy();
  fireEvent.click(within(kernalSlot).getByRole('button', { name: "Use the profile's ROM" }));
  await waitFor(() => expect(kernalSlot.textContent).not.toContain('Replaced'));
  expect(kernalSlot.textContent).toContain('kernal_generic.rom');
  expect([...map.keys()].filter((key) => key.startsWith('tankwars.rom.'))).toEqual([]);
  expect(screen.queryByText(/may not work together/)).toBeNull();
});

test('a ROM file of the wrong size changes nothing and says what is wrong', async () => {
  const { map, storage } = openRomsChoice();
  render(<App config={config} storage={storage} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  pickFile('KERNAL (8192 bytes)', new Uint8Array(100), 'short.bin');
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Your KERNAL ROM has 100 bytes, not 8192.'));
  expect([...map.keys()].some((key) => key.startsWith('tankwars.rom.'))).toBe(false);
  expect(button('BASIC version').disabled).toBe(true);
});

test("a ROM file the browser can't read changes nothing and says so", async () => {
  const { map, storage } = openRomsChoice();
  render(<App config={config} storage={storage} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  const file = new File([new Uint8Array(8192)], 'gone.bin');
  Object.defineProperty(file, 'arrayBuffer', { value: () => Promise.reject(new Error('the file is gone')) });
  fireEvent.change(screen.getByLabelText('KERNAL (8192 bytes)'), { target: { files: [file] } });
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toBe("Your KERNAL ROM file couldn't be read: the file is gone"),
  );
  expect([...map.keys()].some((key) => key.startsWith('tankwars.rom.'))).toBe(false);
  expect(screen.getByRole('group', { name: 'KERNAL slot' }).textContent).not.toContain('Replaced');
});

test("when the browser won't keep a file, it still plays and the panel says so", async () => {
  const { map, storage } = openRomsChoice();
  storage.setItem = (key, value) => {
    if (key.startsWith('tankwars.rom.')) {
      throw new Error('quota');
    }
    map.set(key, value);
  };
  render(<App config={config} storage={storage} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  pickFile('BASIC (8192 bytes)', new Uint8Array(8192).fill(5), 'basic.bin');
  await waitFor(() => expect(screen.getByText(/didn't keep your file/)).toBeTruthy());
  expect(screen.getByRole('group', { name: 'BASIC slot' }).textContent).toContain('basic.bin, your file');
  expect(button('BASIC version').disabled).toBe(false);
  expect([...map.keys()].some((key) => key.startsWith('tankwars.rom.'))).toBe(false);
});

test('on a touch screen, the joystick and Fire button steer port 2 while held', async () => {
  const post = await playing({ touch: true });
  const script = (text: string) => [{ cmd: 'script', script: text }, window.location.origin];
  fireEvent.pointerDown(button('Left'));
  expect(post.mock.lastCall).toEqual(script('await action("j2left1");'));
  fireEvent.pointerUp(button('Left'));
  expect(post.mock.lastCall).toEqual(script('await action("j2left0");'));
  fireEvent.pointerDown(button('Fire'));
  expect(post.mock.lastCall).toEqual(script('await action("j2fire1");'));
  fireEvent.pointerCancel(button('Fire'));
  expect(post.mock.lastCall).toEqual(script('await action("j2fire0");'));
});

test('without a touch screen, the page shows no joystick', async () => {
  await playing();
  expect(screen.queryByRole('group', { name: 'Joystick' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Fire' })).toBeNull();
  expect(scrollIntoView).not.toHaveBeenCalled();
});

test('on a touch screen, the page scrolls the screen and the touch controls into view once the emulator plays', async () => {
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} touch />);
  const frame = await emulatorFrame();
  expect(scrollIntoView).not.toHaveBeenCalled();
  const emulator = frame.contentWindow as Window;
  vi.spyOn(emulator, 'postMessage').mockImplementation(() => {});
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data: { msg: 'render_run_state' }, source: emulator }));
  });
  expect(scrollIntoView).toHaveBeenCalledTimes(1);
  expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  const area = scrollIntoView.mock.contexts[0] as HTMLElement;
  expect(area.contains(frame)).toBe(true);
  expect(area.contains(screen.getByRole('group', { name: 'Joystick' }))).toBe(true);
  expect(area.contains(button('Fire'))).toBe(true);
});

test('on a touch screen, the page scrolls the play area into view again when the phone turns', async () => {
  const media = fakeMatchMedia();
  vi.stubGlobal('matchMedia', media.matchMedia);
  await playing({ touch: true });
  expect(media.queries).toContain('(orientation: landscape)');
  act(() => {
    for (const listener of media.listeners) {
      listener();
    }
  });
  expect(scrollIntoView).toHaveBeenCalledTimes(2);
});

test('on a touch screen, the header shows the title without the photo', async () => {
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} touch />);
  await emulatorFrame();
  expect(screen.getByRole('heading', { level: 1, name: 'C64 Tank Wars v1' })).toBeTruthy();
  expect(screen.queryByRole('img', { name: 'A Commodore 64 home computer' })).toBeNull();
});

test('without a touch screen, the screen fits the window below where it starts', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 321 } as DOMRect);
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} />);
  const area = (await emulatorFrame()).parentElement as HTMLElement;
  await waitFor(() => expect(area.style.getPropertyValue('--screen-top')).toBe('321px'));
});

test('on a touch screen, the screen is sized by the whole window', async () => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 321 } as DOMRect);
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} touch />);
  const area = (await emulatorFrame()).parentElement as HTMLElement;
  await waitFor(() => expect(area.style.getPropertyValue('--screen-top')).toBe('0px'));
});

test('a gamepad steers port 2 once the emulator plays', async () => {
  let pads: PadState[] = [];
  const post = await playing({ gamepads: () => pads });
  pads = [{ axes: [0, -1], buttons: [{ pressed: true }] }];
  await waitFor(() =>
    expect(post).toHaveBeenLastCalledWith(
      { cmd: 'script', script: 'await action("j2up1");await action("j2fire1");' },
      window.location.origin,
    ),
  );
  pads = [];
  await waitFor(() =>
    expect(post).toHaveBeenLastCalledWith(
      { cmd: 'script', script: 'await action("j2up0");await action("j2fire0");' },
      window.location.origin,
    ),
  );
});

test('the controls list names the keys, the gamepad and the touch controls', async () => {
  render(<App config={config} storage={null} fetchBytes={fakeFetch().fetchBytes} />);
  await emulatorFrame();
  expect(screen.getByRole('columnheader', { name: 'Gamepad' })).toBeTruthy();
  expect(screen.getByRole('columnheader', { name: 'Touch screen' })).toBeTruthy();
  expect(screen.getByRole('cell', { name: 'A, B, X, Y, a shoulder button or a trigger' })).toBeTruthy();
  expect(screen.getByRole('cell', { name: 'Left stick or d-pad up / down' })).toBeTruthy();
});
