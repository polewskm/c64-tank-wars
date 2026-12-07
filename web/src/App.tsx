// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  FormControl,
  FormControlLabel,
  FormLabel,
  GlobalStyles,
  Link,
  Paper,
  Radio,
  RadioGroup,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { styled } from '@mui/material/styles';
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import ncodeMark from '../../vendor/brand/logo/ncode/mark/ncode-mark-auto.svg';
import drivePhoto from '../../vendor/imagery/commodore-1541.jpg';
import computerPhoto from '../../vendor/imagery/commodore-64.jpg';
import { combineSticks, createJoystickLink, type PadState, RELEASED, type Stick, stickFromGamepads } from './controls';
import {
  DISK_START,
  emulatorUrl,
  type LoadMessage,
  loadMessage,
  type PageConfig,
  type Program,
  ROM_FILES,
  type RomKey,
  type Roms,
} from './play';
import {
  loadRomChoice,
  type OwnRoms,
  offeredPrograms,
  pairWarning,
  profileById,
  ROM_PROFILES,
  type RomStorage,
  saveProfileId,
  sizeProblem,
  writeOwnRom,
} from './roms';
import { C64_FONT } from './theme';
import { TouchControls } from './TouchControls';

export type AppProps = {
  config: PageConfig;
  // The browser's localStorage, or null where the browser refuses it.
  storage: RomStorage | null;
  fetchBytes: (url: string) => Promise<Uint8Array>;
  // Whether the screen is a touch screen, which gets the on-screen joystick and Fire button.
  touch?: boolean;
  // The browser's gamepads, as navigator.getGamepads() reads them.
  gamepads?: () => readonly (PadState | null)[];
};

const noGamepads = () => [];

type Running = { id: number; program: Program; message: LoadMessage; src: string };

const Screen = styled('iframe')({
  gridArea: 'screen',
  justifySelf: 'center',
  display: 'block',
  width: 'min(100%, max(320px, calc((100dvh - var(--screen-top, 0px) - 16px) * 320 / 212)))',
  aspectRatio: '320 / 212',
  border: 0,
  backgroundColor: '#000',
});

const CONTROLS = [
  ['Barrel left / right', 'Cursor left / right', 'Left stick or d-pad left / right', 'Left / Right'],
  ['More / less power', 'Cursor up / down', 'Left stick or d-pad up / down', 'Up / Down'],
  ['Fire, and play again after a win', 'RETURN or SPACE', 'A, B, X, Y, a shoulder button or a trigger', 'Fire'],
];

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// The bytes of the visitor's files, which replace the profile's ROMs.
function bytesOf(own: OwnRoms): Roms {
  const roms: Roms = {};
  for (const { key } of ROM_FILES) {
    const rom = own[key];
    if (rom) {
      roms[key] = rom.bytes;
    }
  }
  return roms;
}

const NO_OWN_ROMS: OwnRoms = {};

// The part of a site path after its last slash.
function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

// The web version's page: the programs to pick, the emulator, the ROM profiles, the controls and the licences.
export function App({ config, storage, fetchBytes, touch = false, gamepads = noGamepads }: AppProps) {
  const [choice] = useState(() => loadRomChoice(storage));
  const [profileId, setProfileId] = useState(choice.profileId);
  const [own, setOwn] = useState<Record<string, OwnRoms>>(choice.own);
  // Whether the browser refused to keep the visitor's last file.
  const [notKept, setNotKept] = useState(false);
  const [builtIn, setBuiltIn] = useState<{ id: string; roms: Roms } | null>(null);
  const [running, setRunning] = useState<Running | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [screenTop, setScreenTop] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  // The path of the program the visitor picked last.
  const wanted = useRef<string | null>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const playArea = useRef<HTMLDivElement>(null);
  const runs = useRef(0);
  const link = useRef<((stick: Stick) => void) | null>(null);
  const touchStick = useRef<Stick>(RELEASED);

  // Sends the joystick the gamepads and the touch controls make together to the emulator, once it plays.
  const steer = useCallback(() => {
    link.current?.(combineSticks(stickFromGamepads(gamepads()), touchStick.current));
  }, [gamepads]);

  // Reads the gamepads once a frame.
  useEffect(() => {
    let id = 0;
    const tick = () => {
      steer();
      id = window.requestAnimationFrame(tick);
    };
    id = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(id);
  }, [steer]);

  // Puts a new emulator on the page for the program; the effect below hands it the program once it answers.
  const play = useCallback(
    async (program: Program, roms: Roms) => {
      try {
        const bytes = await fetchBytes(program.path);
        runs.current += 1;
        const message = loadMessage(bytes, program.file, roms);
        setRunning({ id: runs.current, program, message, src: emulatorUrl(config.shared, program.file) });
        setStatus(`${program.label}: starting…`);
      } catch (error) {
        setStatus(`The web version couldn't start: ${messageOf(error)}`);
      }
    },
    [config.shared, fetchBytes],
  );

  const profile = profileById(profileId);
  const ownRoms = own[profileId] ?? NO_OWN_ROMS;
  const ownSlots = ROM_FILES.map(({ key }) => key).filter((key) => ownRoms[key] !== undefined);
  const offered = builtIn?.id === profileId ? offeredPrograms(profile, ownSlots, config.programs) : [];

  // Fetches the profile's own ROMs.
  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      const roms: Roms = {};
      for (const { key } of ROM_FILES) {
        const path = profile.roms[key];
        if (path !== undefined) {
          roms[key] = await fetchBytes(`${config.shared}${path}`);
        }
      }
      if (!cancelled) {
        setBuiltIn({ id: profile.id, roms });
      }
    };
    start().catch((error: unknown) => {
      if (!cancelled) {
        setStatus(`The web version couldn't start: ${messageOf(error)}`);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile, config.shared, fetchBytes]);

  // Starts the program the visitor picked last, or else the first one offered, whenever the profile, its ROMs or the
  // visitor's files change; with none offered, removes the emulator.
  useEffect(() => {
    if (builtIn?.id !== profileId) {
      return;
    }
    const current = profileById(profileId);
    const mine = own[profileId] ?? NO_OWN_ROMS;
    const slots = ROM_FILES.map(({ key }) => key).filter((key) => mine[key] !== undefined);
    const programs = offeredPrograms(current, slots, config.programs);
    const program = programs.find((p) => p.path === wanted.current) ?? programs[0];
    if (program) {
      void play(program, { ...builtIn.roms, ...bytesOf(mine) });
    } else {
      setRunning(null);
      setStatus(`${current.name}: pick a ROM file for each slot below to play.`);
    }
  }, [builtIn, profileId, own, config.programs, play]);

  // vc64web's start sequence: poll the frame until it answers render_run_state, then hand it the ROMs and the program,
  // and for the disk a script that types LOAD"*",8 and RUN.
  useEffect(() => {
    if (!running) {
      return;
    }
    const origin = window.location.origin;
    const target = () => frame.current?.contentWindow ?? null;
    const poll = window.setInterval(() => target()?.postMessage('poll_state', origin), 300);
    const onMessage = (event: MessageEvent) => {
      const emulator = target();
      if (!emulator || event.source !== emulator || event.data?.msg !== 'render_run_state') {
        return;
      }
      window.clearInterval(poll);
      window.removeEventListener('message', onMessage);
      emulator.postMessage(running.message, origin);
      if (running.program.file.endsWith('.d64')) {
        emulator.postMessage({ cmd: 'script', script: DISK_START }, origin);
      }
      link.current = createJoystickLink((script) => emulator.postMessage({ cmd: 'script', script }, origin));
      frame.current?.focus();
      setStatus(`${running.program.label}: playing. Click the screen if your keys don't reach it.`);
      setPlayingId(running.id);
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('message', onMessage);
      link.current = null;
    };
  }, [running]);

  // On a touch screen, scrolls the screen and the touch controls into view once the emulator plays, and again when the
  // phone turns, as little as shows them all.
  useEffect(() => {
    if (!touch || playingId === null) {
      return;
    }
    const fit = () => playArea.current?.scrollIntoView({ block: 'nearest' });
    fit();
    if (typeof window.matchMedia !== 'function') {
      return;
    }
    const turned = window.matchMedia('(orientation: landscape)');
    turned.addEventListener('change', fit);
    return () => turned.removeEventListener('change', fit);
  }, [touch, playingId]);

  // Without a touch screen, notes where the play area starts on the page, so the screen's width keeps all of it in the
  // window below the header, and notes it again whenever the page changes size.
  useLayoutEffect(() => {
    const area = playArea.current;
    if (touch || !running || !area) {
      return;
    }
    const measure = () => setScreenTop(Math.round(area.getBoundingClientRect().top + window.scrollY));
    measure();
    if (typeof ResizeObserver !== 'function') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [touch, running]);

  const pick = (program: Program) => {
    if (builtIn?.id === profileId) {
      wanted.current = program.path;
      void play(program, { ...builtIn.roms, ...bytesOf(ownRoms) });
    }
  };

  const chooseProfile = (id: string) => {
    setProfileId(id);
    saveProfileId(storage, id);
  };

  // Replaces a slot with the visitor's file, unless its size is wrong for the slot.
  const replaceSlot = async (key: RomKey, file: File) => {
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch (error) {
      const label = ROM_FILES.find((rom) => rom.key === key)?.label ?? key;
      setStatus(`Your ${label} ROM file couldn't be read: ${messageOf(error)}`);
      return;
    }
    const problem = sizeProblem(key, bytes);
    if (problem !== null) {
      setStatus(problem);
      return;
    }
    const rom = { name: file.name, bytes };
    setNotKept(!writeOwnRom(storage, profileId, key, rom));
    setOwn((current) => ({ ...current, [profileId]: { ...current[profileId], [key]: rom } }));
  };

  // Drops the visitor's file for a slot, which goes back to the profile's ROM.
  const putBack = (key: RomKey) => {
    writeOwnRom(storage, profileId, key, null);
    setOwn((current) => {
      const { [key]: _dropped, ...rest } = current[profileId] ?? NO_OWN_ROMS;
      return { ...current, [profileId]: rest };
    });
  };

  // A file on the site, from this page.
  const at = (path: string) => `${config.shared}${path}`;

  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <GlobalStyles
        styles={{
          '@font-face': {
            fontFamily: 'C64 Pro Mono',
            src: `url("${config.shared}vc64web/css/C64_Pro_Mono-STYLE.ttf") format("truetype")`,
            fontDisplay: 'swap',
          },
        }}
      />
      <Paper component="header" sx={{ p: 2, mb: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
          <Box sx={{ flex: 1 }}>
            <Typography variant="h1" sx={{ fontFamily: C64_FONT, fontSize: touch ? '1.125rem' : '1.75rem', mb: 1 }}>
              C64 Tank Wars {config.version}
            </Typography>
            <Typography>
              An artillery duel for the Commodore 64, running in vc64web, a C64 emulator in your browser.
            </Typography>
          </Box>
          {!touch && (
            <Box
              component="img"
              src={computerPhoto}
              alt="A Commodore 64 home computer"
              width={960}
              height={543}
              sx={{ width: { xs: '100%', sm: 280 }, height: 'auto' }}
            />
          )}
        </Stack>
      </Paper>
      <Stack component="main" spacing={2}>
        <Box component="nav" aria-label="Programs">
          <ToggleButtonGroup exclusive color="primary" value={running?.program.path ?? null} sx={{ flexWrap: 'wrap' }}>
            {config.programs.map((program) => (
              <ToggleButton
                key={program.path}
                value={program.path}
                disabled={!offered.some((p) => p.path === program.path)}
                onClick={() => pick(program)}
              >
                {program.label}
              </ToggleButton>
            ))}
          </ToggleButtonGroup>
        </Box>
        <Typography role="status" sx={{ fontFamily: C64_FONT, minHeight: '1.5em' }}>
          {status}
        </Typography>
        {running && (
          <Box
            ref={playArea}
            style={{ '--screen-top': touch || screenTop === null ? '0px' : `${screenTop}px` } as CSSProperties}
            sx={{
              display: 'grid',
              gap: 2,
              alignItems: 'center',
              gridTemplateAreas: touch ? '"screen screen" "stick fire"' : '"screen"',
              gridTemplateColumns: touch ? '1fr 1fr' : 'minmax(0, 1fr)',
              '@media (orientation: landscape)': touch
                ? { gridTemplateAreas: '"stick screen fire"', gridTemplateColumns: 'auto minmax(0, 1fr) auto' }
                : {},
            }}
          >
            <Screen key={running.id} ref={frame} title="C64 emulator" src={running.src} />
            {touch && (
              <TouchControls
                onChange={(stick) => {
                  touchStick.current = stick;
                  steer();
                }}
              />
            )}
          </Box>
        )}
        <Paper component="section" aria-labelledby="roms-title" sx={{ p: 2 }}>
          <Typography id="roms-title" variant="h2" sx={{ mb: 1 }}>
            ROMs
          </Typography>
          <Box
            component="img"
            src={drivePhoto}
            alt="A Commodore 1541 floppy disk drive"
            width={960}
            height={700}
            loading="lazy"
            sx={{ float: { sm: 'right' }, width: { xs: '100%', sm: 200 }, height: 'auto', ml: { sm: 2 }, mb: 1 }}
          />
          <Typography sx={{ mb: 2 }}>
            A ROM profile names a ROM for each of the emulator's four slots: KERNAL, BASIC, character set and 1541
            drive. Replace any slot with a file of your own: this browser keeps it for that profile, and the page hands
            it only to the emulator.
          </Typography>
          <FormControl sx={{ mb: 2 }}>
            <FormLabel id="profile-label">ROM profile</FormLabel>
            <RadioGroup aria-labelledby="profile-label" value={profileId} onChange={(_, id) => chooseProfile(id)}>
              {ROM_PROFILES.map((p) => (
                <FormControlLabel key={p.id} value={p.id} control={<Radio />} label={p.name} />
              ))}
            </RadioGroup>
          </FormControl>
          <Typography>
            {offered.length > 0
              ? `Plays: ${offered.map((p) => p.label).join(', ')}.`
              : 'Plays nothing until its slots are filled.'}
          </Typography>
          <Stack spacing={2} sx={{ mt: 2, clear: 'both' }}>
            {ROM_FILES.map(({ key, label, field }) => {
              const mine = ownRoms[key];
              const path = profile.roms[key];
              return (
                <Box key={key} role="group" aria-label={`${label} slot`}>
                  <Typography component="div" sx={{ mb: 1 }}>
                    {field}: {mine ? `${mine.name}, your file` : path !== undefined ? fileName(path) : 'empty'}
                    {mine && <Chip label="Replaced" size="small" color="primary" sx={{ ml: 1 }} />}
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <TextField
                      type="file"
                      name={key}
                      label={field}
                      size="small"
                      slotProps={{ inputLabel: { shrink: true } }}
                      onChange={(event) => {
                        const input = event.target as HTMLInputElement;
                        const file = input.files?.[0];
                        input.value = '';
                        if (file) {
                          void replaceSlot(key, file);
                        }
                      }}
                    />
                    {mine && (
                      <Button variant="outlined" size="small" onClick={() => putBack(key)}>
                        {path !== undefined ? "Use the profile's ROM" : 'Remove your file'}
                      </Button>
                    )}
                  </Stack>
                </Box>
              );
            })}
            {pairWarning(profile, ownSlots) && (
              <Alert severity="warning">
                Each set's BASIC calls into its own KERNAL, so with only one of the two replaced they may not work
                together.
              </Alert>
            )}
            {ownSlots.length > 0 && (
              <Alert severity="info">
                With a ROM of your own, the page offers each program whose slots are all filled, and how it runs depends
                on your ROMs.
              </Alert>
            )}
            {notKept && (
              <Alert severity="warning">This browser didn't keep your file, so it plays only until you leave.</Alert>
            )}
          </Stack>
        </Paper>
        <Paper component="section" aria-labelledby="controls-title" sx={{ p: 2 }}>
          <Typography id="controls-title" variant="h2" sx={{ mb: 1 }}>
            Controls
          </Typography>
          <Typography sx={{ mb: 1 }}>
            Play with the keyboard once you have clicked the C64's screen, with a gamepad, or on a touch screen with the
            joystick and Fire button by the screen. A gamepad counts once you press one of its buttons. The players take
            turns at the same controls.
          </Typography>
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small" sx={{ '& .MuiTableCell-root': { px: 1 } }}>
              <TableHead>
                <TableRow>
                  <TableCell>Action</TableCell>
                  <TableCell>Keys</TableCell>
                  <TableCell>Gamepad</TableCell>
                  <TableCell>Touch screen</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {CONTROLS.map(([action, keys, gamepad, touchScreen]) => (
                  <TableRow key={action}>
                    <TableCell>{action}</TableCell>
                    <TableCell>{keys}</TableCell>
                    <TableCell>{gamepad}</TableCell>
                    <TableCell>{touchScreen}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        </Paper>
      </Stack>
      <Box component="footer" aria-labelledby="about-title" sx={{ mt: 3 }}>
        <Typography id="about-title" variant="h2" sx={{ mb: 1 }}>
          About
        </Typography>
        <Stack spacing={1}>
          <Typography variant="body2">
            C64 Tank Wars is under the <Link href={at('LICENSE.txt')}>MIT licence</Link>. The emulator is vc64web, under
            the GPL-3.0: <Link href={at('vc64web/README.md')}>its licence and source</Link>. The ROMs it starts with are
            the Tank Wars ROMs, NCode Group's C64 ROMs, under the MIT licence; their BASIC is ported from Microsoft's
            BASIC for the 6502: <Link href={at('tank-wars-roms/LICENSE.txt')}>their licence</Link> and{' '}
            <Link href={at('tank-wars-roms/roms/NOTICE.md')}>their notices</Link>. The MEGA65 project's Open ROMs, under
            the LGPL-3.0, are a choice in the ROM panel:{' '}
            <Link href={at('open-roms/README.md')}>their licence and source</Link>.
          </Typography>
          <Typography variant="body2">
            The photos of the Commodore 64 and the 1541 drive are by Evan-Amos, in the public domain:{' '}
            <Link href={at('imagery/README.md')}>their sources</Link>. The title is set in Style's C64 Pro Mono, which
            vc64web ships, and the rest in Instrument Sans and Martian Mono, under the{' '}
            <Link href={at('brand/fonts/OFL-Instrument-Sans.txt')}>SIL Open Font License</Link>.
          </Typography>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Box component="img" src={ncodeMark} alt="NCode" width={32} height={32} sx={{ flexShrink: 0 }} />
            <Typography variant="body2">
              The page is styled with NCode Brand's Instrument, under the{' '}
              <Link href={at('brand/COPYRIGHT.txt')}>Apache License 2.0</Link>. NCode and the {'{N}'} mark are
              trademarks of NCode Group, used as its <Link href={at('brand/TRADEMARKS.md')}>terms</Link> allow.
            </Typography>
          </Stack>
          <Typography variant="body2">
            Commodore 64 is a trademark of its owner. C64 Tank Wars is not affiliated with or endorsed by it.
          </Typography>
        </Stack>
      </Box>
    </Container>
  );
}
