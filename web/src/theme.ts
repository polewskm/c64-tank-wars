// Copyright © Marcin Polewski
// SPDX-License-Identifier: MIT

import { createTheme, type Shadows, type Theme } from '@mui/material/styles';
import instrument from '../../vendor/brand/mui/instrument.json';

export type Mode = 'light' | 'dark';

// The C64's own typeface, for the game's title and the status line only: vc64web ships it, and its licence lets a
// page embed it with @font-face, unchanged and under its own file name (ADR-1012).
export const C64_FONT = '"C64 Pro Mono", monospace';

const VARIANTS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'subtitle1', 'subtitle2', 'body1', 'body2', 'button', 'overline'];

// The page's Material UI theme, built from NCode Brand's Instrument data in vendor/brand/mui/instrument.json, as
// NCode Brand leaves a theme's code to the application (ADR-1012). The mode follows the reader's system setting.
export function createPageTheme(mode: Mode): Theme {
  const p = instrument.palette[mode];
  const variants = Object.fromEntries(
    Object.entries(instrument.typography.variants)
      .filter(([name]) => VARIANTS.includes(name))
      .map(([name, { role: _role, ...style }]) => [name, style]),
  );
  const { duration, easing } = instrument.transitions;
  return createTheme({
    palette: {
      mode,
      primary: p.primary,
      secondary: p.secondary,
      error: p.error,
      warning: p.warning,
      info: p.info,
      success: p.success,
      background: p.background,
      text: p.text,
      divider: p.divider,
    },
    typography: {
      fontFamily: instrument.typography.fontFamily,
      fontSize: instrument.typography.fontSize,
      fontWeightRegular: instrument.typography.fontWeightRegular,
      fontWeightMedium: instrument.typography.fontWeightMedium,
      fontWeightBold: instrument.typography.fontWeightBold,
      ...variants,
    },
    shape: instrument.shape,
    spacing: instrument.spacing,
    shadows: instrument.shadows[mode] as Shadows,
    breakpoints: { values: { xs: 0, sm: 641, md: 1089, lg: 1281, xl: 1536 } },
    transitions: {
      duration: {
        shortest: duration.press,
        shorter: duration.quick,
        short: duration.quick,
        standard: duration.move,
        complex: duration.enter,
        enteringScreen: duration.enter,
        leavingScreen: duration.move,
      },
      easing: { easeOut: easing.out, easeInOut: easing['in-out'] },
    },
  });
}
