// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { Box, Button, SvgIcon } from '@mui/material';
import { type PointerEvent, useRef } from 'react';
import { type Direction, RELEASED, type Stick } from './controls';

export type TouchControlsProps = { onChange: (stick: Stick) => void };

const HOLD = { touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as const;

const ARROWS: Record<Direction, { cell: string; deg: number; label: string }> = {
  up: { cell: '1 / 2', deg: 0, label: 'Up' },
  left: { cell: '2 / 1', deg: 270, label: 'Left' },
  right: { cell: '2 / 3', deg: 90, label: 'Right' },
  down: { cell: '3 / 2', deg: 180, label: 'Down' },
};

// The on-screen joystick and Fire button for touch screens; each part counts as held while a finger is on it.
export function TouchControls({ onChange }: TouchControlsProps) {
  const held = useRef<Stick>(RELEASED);

  const set = (part: keyof Stick, value: boolean) => {
    if (held.current[part] === value) {
      return;
    }
    held.current = { ...held.current, [part]: value };
    onChange(held.current);
  };

  const holdProps = (part: keyof Stick) => ({
    onPointerDown: (event: PointerEvent) => {
      event.preventDefault();
      set(part, true);
    },
    onPointerUp: () => set(part, false),
    onPointerCancel: () => set(part, false),
    onPointerLeave: () => set(part, false),
    onContextMenu: (event: { preventDefault: () => void }) => event.preventDefault(),
  });

  return (
    <>
      <Box
        role="group"
        aria-label="Joystick"
        sx={{
          gridArea: 'stick',
          justifySelf: 'start',
          display: 'grid',
          gridTemplate: 'repeat(3, 56px) / repeat(3, 56px)',
          ...HOLD,
        }}
      >
        {(Object.keys(ARROWS) as Direction[]).map((direction) => {
          const { cell, deg, label } = ARROWS[direction];
          return (
            <Button
              key={direction}
              variant="contained"
              aria-label={label}
              sx={{ gridArea: cell, minWidth: 0, p: 0, ...HOLD }}
              {...holdProps(direction)}
            >
              <SvgIcon sx={{ transform: `rotate(${deg}deg)` }}>
                <path d="M12 6 4 18h16z" />
              </SvgIcon>
            </Button>
          );
        })}
      </Box>
      <Button
        variant="contained"
        color="secondary"
        sx={{ gridArea: 'fire', width: 96, height: 96, borderRadius: '50%', justifySelf: 'end', ...HOLD }}
        {...holdProps('fire')}
      >
        Fire
      </Button>
    </>
  );
}
