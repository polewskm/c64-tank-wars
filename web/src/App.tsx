// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import {
  Box,
  Button,
  Container,
  GlobalStyles,
  Link,
  Paper,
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
  hasCommodoreRoms,
  type LoadMessage,
  loadMessage,
  OPEN_ROMS,
  type PageConfig,
  type Program,
  ROM_FILES,
  type RomKey,
  type Roms,
  romProblems,
} from './play';
import { C64_FONT } from './theme';
import { TouchControls } from './TouchControls';

export type AppProps = {
  config: PageConfig;
  // The browser's localStorage, or null where the browser refuses it.
  storage: Pick<Storage, 'getItem'> | null;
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

// The web version's page: the programs to pick, the emulator, the visitor's ROMs, the controls and the licences.
export function App({ config, storage, fetchBytes, touch = false, gamepads = noGamepads }: AppProps) {
  const [openRoms, setOpenRoms] = useState<Roms | null>(null);
  const [commodore, setCommodore] = useState(false);
  const [running, setRunning] = useState<Running | null>(null);
  const [playingId, setPlayingId] = useState<number | null>(null);
  const [screenTop, setScreenTop] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState<Partial<Record<RomKey, File>>>({});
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

  // Fetches Open ROMs, finds out whether the visitor's own ROMs are stored, and starts the first program.
  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      const roms: Roms = {};
      for (const [key, name] of Object.entries(OPEN_ROMS)) {
        roms[key as RomKey] = await fetchBytes(`${config.shared}open-roms/${name}`);
      }
      let stored = false;
      try {
        stored = storage !== null && roms.basic_rom !== undefined && hasCommodoreRoms(storage, roms.basic_rom);
      } catch {
        stored = false;
      }
      if (cancelled) {
        return;
      }
      setOpenRoms(roms);
      setCommodore(stored);
      const first = config.programs[0];
      if (first) {
        await play(first, stored ? {} : roms);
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
  }, [config, fetchBytes, storage, play]);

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
    if (openRoms) {
      void play(program, commodore ? {} : openRoms);
    }
  };

  const pickRom = (key: RomKey, file: File | undefined) => {
    setPicked((current) => {
      const next = { ...current };
      if (file) {
        next[key] = file;
      } else {
        delete next[key];
      }
      return next;
    });
  };

  // A file on the site, from this page.
  const at = (path: string) => `${config.shared}${path}`;

  const applyRoms = async () => {
    const roms: Roms = {};
    for (const { key } of ROM_FILES) {
      const file = picked[key];
      if (file) {
        roms[key] = new Uint8Array(await file.arrayBuffer());
      }
    }
    const problems = romProblems(roms);
    if (problems.length > 0) {
      setStatus(problems.join(' '));
      return;
    }
    setCommodore(true);
    const program = config.programs.find((p) => p.roms === 'commodore');
    if (program) {
      await play(program, roms);
    }
  };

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
                disabled={!openRoms || (program.roms === 'commodore' && !commodore)}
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
        {!commodore && (
          <Paper component="section" aria-labelledby="roms-title" sx={{ p: 2 }}>
            <Typography id="roms-title" variant="h2" sx={{ mb: 1 }}>
              Your ROMs, for the BASIC version and the disk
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
              The assembly version runs on the MEGA65 project's free Open ROMs. The BASIC version needs Commodore's
              BASIC, and the disk Commodore's 1541 drive, whose ROMs this site may not share. Pick your own four ROM
              files: the emulator keeps them in this browser, and they never leave it.
            </Typography>
            <Stack spacing={2} sx={{ mb: 2 }}>
              {ROM_FILES.map(({ key, field }) => (
                <TextField
                  key={key}
                  type="file"
                  name={key}
                  label={field}
                  slotProps={{ inputLabel: { shrink: true } }}
                  onChange={(event) => pickRom(key, (event.target as HTMLInputElement).files?.[0])}
                />
              ))}
            </Stack>
            <Button variant="contained" onClick={() => void applyRoms()} sx={{ clear: 'both' }}>
              Use these ROMs
            </Button>
          </Paper>
        )}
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
            the MEGA65 project's Open ROMs, under the LGPL-3.0:{' '}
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
